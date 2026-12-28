import { redirect } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { IconCalendar, IconChart, IconCheckCircle, IconChevronLeft, IconChevronRight, IconClock } from "@/components/icons";
import { PageHero } from "@/components/page-hero";
import { BTN_GHOST, BTN_ICON, Panel, StatGrid, StatTile, TAB_BASE, TAB_OFF, TAB_ON } from "@/components/panel/ui";
import { AGENDA_COLORS, type AgendaView, agendaRange, colorIndex, daysBetween, occupancyPercent } from "@/lib/agenda-view";
import { toMinutes, weekDays } from "@/lib/agenda-week";
import { formatTimeInTz, todayInTz, zonedTimeToUtc } from "@/lib/dates";
import { formatEUR } from "@/lib/money";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { mediaUrl } from "@/lib/storage";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppointmentStatus } from "@/types/database";
import type { AppointmentCardData } from "./appointment-card";
import { DayAgenda } from "./day-agenda";
import { ManualBooking } from "./manual-booking";
import { WeekGrid, type WeekItem } from "./week-grid";
import { WhatsappReminders } from "./whatsapp-reminders";
import { plural } from "@/lib/plural";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

interface Props {
  searchParams: Promise<{ date?: string; pro?: string; view?: string }>;
}

interface Row {
  id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  service_price_minor: number | null;
  professional_id: string;
  customer: { name: string; phone: string } | null;
  service: { name: string } | null;
  professional: { display_name: string } | null;
}

interface TeamMember {
  id: string;
  display_name: string;
  image_path: string | null;
}

const VIEWS = perLang((tr: Tr): { key: AgendaView; label: string }[] => ([
  { key: "giorno", label: tr("Giorno", "Day") },
  { key: "settimana", label: tr("Settimana", "Week") },
  { key: "mese", label: tr("Mese", "Month") },
]));

/** Sem escolha: um dia pedido abre o dia; no computador, a semana; no celular, o dia. */
async function resolveView(view: string | undefined, hasDate: boolean, tr: Tr): Promise<AgendaView> {
  const chosen = VIEWS(tr).find((v) => v.key === view)?.key;
  if (chosen) return chosen;
  if (hasDate) return "giorno";
  return /Mobi|Android|iPhone/i.test((await headers()).get("user-agent") ?? "") ? "giorno" : "settimana";
}

export default async function AgendaPage({ searchParams }: Props) {
  const tr = await getT();
  const ctx = await getCurrentBusiness();
  if (!ctx) redirect("/app/onboarding");
  const { business } = ctx;
  const tz = business.timezone;

  const sp = await searchParams;
  const todayISO = todayInTz(tz);
  const hasDate = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "");
  const dateISO = hasDate ? sp.date! : todayISO;
  const view = await resolveView(sp.view, hasDate, tr);
  const range = agendaRange(view, dateISO);
  const month = agendaRange("mese", dateISO);
  const days = daysBetween(range.from, range.to);

  const supabase = await createSupabaseServerClient();

  // Funcionário: só a própria agenda (a RLS já garante; o filtro deixa
  // explícito e usa o índice por profissional). Sem vínculo, nada aparece.
  const ownProfessionalId = ctx.isManager
    ? null
    : (ctx.professional?.id ?? "00000000-0000-0000-0000-000000000000");

  // Responsável: vê a equipe toda e pode filtrar por profissional (?pro=).
  const [teamRes, servicesRes] = ctx.isManager
    ? await Promise.all([
        supabase
          .from("professionals")
          .select("id, display_name, image_path")
          .eq("business_id", business.id)
          .is("archived_at", null)
          .order("display_name"),
        supabase
          .from("services")
          .select("id, name, price_minor, duration_minutes")
          .eq("business_id", business.id)
          .eq("active", true)
          .eq("item_type", "service")
          .order("name"),
      ])
    : [{ data: null }, { data: null }];
  const team = (teamRes.data ?? []) as TeamMember[];
  const teamServices = (servicesRes.data ?? []) as {
    id: string; name: string; price_minor: number | null; duration_minutes: number;
  }[];
  const proFilter = ctx.isManager && team.some((t) => t.id === sp.pro) ? sp.pro! : null;
  const filterProfessionalId = ownProfessionalId ?? proFilter;

  const href = (over: { date?: string; pro?: string | null; view?: AgendaView }) => {
    const pro = over.pro === undefined ? proFilter : over.pro;
    return `/app?view=${over.view ?? view}&date=${over.date ?? dateISO}${pro ? `&pro=${pro}` : ""}`;
  };

  const appointmentsPage = (from: number, to: number) => {
    let query = supabase
      .from("appointments")
      .select(
        `id, starts_at, ends_at, status, service_price_minor, professional_id,
         customer:customers(name, phone),
         service:services(name),
         professional:professionals(display_name)`
      )
      .eq("business_id", business.id)
      .gte("starts_at", zonedTimeToUtc(range.from, "00:00", tz).toISOString())
      .lt("starts_at", zonedTimeToUtc(range.to, "00:00", tz).toISOString())
      .order("starts_at")
      .order("id");
    if (filterProfessionalId) query = query.eq("professional_id", filterProfessionalId);
    return query.range(from, to);
  };
  // Calendário do mês: só data e situação.
  const monthPage = (from: number, to: number) => {
    let query = supabase
      .from("appointments")
      .select("id, starts_at")
      .eq("business_id", business.id)
      .in("status", ["confirmed", "completed"])
      .gte("starts_at", zonedTimeToUtc(month.from, "00:00", tz).toISOString())
      .lt("starts_at", zonedTimeToUtc(month.to, "00:00", tz).toISOString())
      .order("starts_at")
      .order("id");
    if (filterProfessionalId) query = query.eq("professional_id", filterProfessionalId);
    return query.range(from, to);
  };
  let shiftsQuery = supabase
    .from("professional_shifts")
    .select("weekday, starts_at, ends_at, professional:professionals!inner(active)")
    .eq("business_id", business.id)
    .eq("professional.active", true);
  if (filterProfessionalId) shiftsQuery = shiftsQuery.eq("professional_id", filterProfessionalId);

  const [rows, monthRows, { data: shifts }, { data: hours }] = await Promise.all([
    fetchAll<Row>(appointmentsPage),
    view === "settimana" ? Promise.resolve([]) : fetchAll<{ starts_at: string }>(monthPage),
    shiftsQuery,
    view === "settimana"
      ? supabase.from("business_hours").select("opens_at, closes_at").eq("business_id", business.id).eq("is_closed", false)
      : Promise.resolve({ data: null }),
  ]);

  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const cards: AppointmentCardData[] = rows.map((r) => ({
    id: r.id,
    timeRange: `${formatTimeInTz(r.starts_at, tz)} – ${formatTimeInTz(r.ends_at, tz)}`,
    dateISO: dayFmt.format(new Date(r.starts_at)),
    professionalId: r.professional_id,
    customerName: r.customer?.name ?? "—",
    customerPhone: r.customer?.phone ?? "",
    serviceName: r.service?.name ?? "—",
    professionalName: r.professional?.display_name ?? "—",
    status: r.status,
    priceLabel: r.service_price_minor != null ? formatEUR(r.service_price_minor) : "",
  }));

  // --- Números do período mostrado ---
  const booked = rows.filter((r) => r.status === "confirmed" || r.status === "completed");
  const bookedMinutes = booked.reduce((sum, r) => sum + (Date.parse(r.ends_at) - Date.parse(r.starts_at)) / 60_000, 0);
  const occupancy = occupancyPercent((shifts ?? []) as { weekday: number; starts_at: string; ends_at: string }[], days, bookedMinutes);
  const count = (status: AppointmentStatus) => rows.filter((r) => r.status === status).length;

  // --- Cores: pela pessoa; com uma só na agenda, pelo serviço. ---
  const byPerson = team.length > 1;
  const colors = byPerson
    ? colorIndex(team.map((t) => t.id))
    : colorIndex([...teamServices.map((s) => s.name), ...cards.map((c) => c.serviceName)]);

  const weekItems: WeekItem[] =
    view !== "settimana"
      ? []
      : cards
          .filter((c) => c.status !== "cancelled")
          .map((card) => {
            const [start, end] = card.timeRange.split(" – ").map(toMinutes);
            return {
              card,
              start,
              end: end > start ? end : 24 * 60, // passou da meia-noite
              color: colors.get(byPerson ? card.professionalId : card.serviceName) ?? 0,
            };
          });

  const dayCounts = new Map<string, number>();
  for (const a of monthRows) {
    const key = dayFmt.format(new Date(a.starts_at));
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }

  const teamOptions = team.map((t) => ({ id: t.id, name: t.display_name }));
  const shareHref = !business.published
    ? null
    : !ctx.isManager && ctx.professional?.slug
      ? `/${business.slug}/${ctx.professional.slug}`
      : `/${business.slug}`;
  const calendar = { month: month.from, days: daysBetween(month.from, month.to), counts: dayCounts, dateISO, todayISO };
  const inPeriod = { giorno: tr("nel giorno", "on the day"), settimana: tr("in settimana", "in the week"), mese: tr("nel mese", "in the month") }[view];
  const containsToday = range.from <= todayISO && todayISO < range.to;

  return (
    <div className="space-y-4">
      <PageHero
        title={ctx.isManager ? tr("Agenda", "Calendar") : tr("La mia agenda", "My calendar")}
        subtitle={ctx.isManager ? tr("Gli appuntamenti del tuo team", "Your team's appointments") : tr("I tuoi appuntamenti", "Your appointments")}
        action={
          ctx.isManager && (
            <ManualBooking
              key={`${dateISO}-${proFilter ?? "all"}`}
              professionals={teamOptions}
              services={teamServices.map((s) => ({
                id: s.id,
                name: s.name,
                priceMinor: s.price_minor,
                durationMinutes: s.duration_minutes,
              }))}
              defaultDate={dateISO}
              defaultProfessionalId={proFilter}
            />
          )
        }
      />

      <StatGrid>
        <StatTile icon={IconCalendar} label={tr(`Confermati ${inPeriod}`, `Confirmed ${inPeriod}`)} value={count("confirmed")} />
        <StatTile icon={IconCheckCircle} tone="ok" label={tr(`Conclusi ${inPeriod}`, `Completed ${inPeriod}`)} value={count("completed")} />
        <StatTile icon={IconChart} tone="info" label={tr(`Previsto ${inPeriod}`, `Expected ${inPeriod}`)} value={formatEUR(booked.reduce((s, r) => s + (r.service_price_minor ?? 0), 0))} />
        <StatTile icon={IconClock} tone="warn" label={tr("Turni occupati", "Shifts filled")} value={occupancy == null ? "—" : `${occupancy}%`} />
      </StatGrid>

      {/* Barra da agenda: período, data e equipe */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
            <Link href={href({ date: range.prev })} aria-label={tr("Periodo precedente", "Previous period")} className={BTN_ICON}><IconChevronLeft size={18} /></Link>
            <h3 className="min-w-0 flex-1 truncate px-1 text-center text-[15px] font-bold first-letter:uppercase sm:min-w-56 sm:text-[16px]">
              {periodLabel(view, range.from, range.to, tr)}
            </h3>
            <Link href={href({ date: range.next })} aria-label={tr("Periodo successivo", "Next period")} className={BTN_ICON}><IconChevronRight size={18} /></Link>
          </div>
          {!containsToday && <Link href={href({ date: todayISO })} className={BTN_GHOST}>{tr("Oggi", "Today")}</Link>}
          <nav aria-label={tr("Vista dell'agenda", "Calendar view")} className="flex w-full gap-1 rounded-full bg-[var(--tint-soft)] p-1 sm:ml-auto sm:w-auto">
            {VIEWS(tr).map((v) => (
              <Link
                key={v.key}
                href={href({ view: v.key })}
                aria-current={v.key === view ? "page" : undefined}
                className={`ui-press flex min-h-10 flex-1 items-center justify-center rounded-full px-6 text-sm font-semibold ${v.key === view ? TAB_ON : "text-[var(--ink-soft)]"}`}
              >
                {v.label}
              </Link>
            ))}
          </nav>
        </div>

        {team.length > 1 && (
          <nav aria-label={tr("Filtra per professionista", "Filter by professional")} className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
            <Link href={href({ pro: null })} aria-current={proFilter ? undefined : "page"} className={`${TAB_BASE} ${proFilter ? TAB_OFF : TAB_ON}`}>{tr("Tutti", "All")}</Link>
            {team.map((t) => (
              <Link key={t.id} href={href({ pro: t.id })} aria-current={proFilter === t.id ? "page" : undefined} className={`${TAB_BASE} ${t.image_path ? "pl-1.5" : ""} ${proFilter === t.id ? TAB_ON : TAB_OFF}`}>
                {t.image_path && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(t.image_path)!} alt="" className="size-8 rounded-full object-cover" />
                )}
                <span aria-hidden className="size-2.5 rounded-full ring-2 ring-[var(--surface)]" style={{ background: AGENDA_COLORS[colors.get(t.id) ?? 0].bar }} />
                {t.display_name}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {view === "settimana" && (
        <>
        <WeekGrid
          days={weekDays(dateISO)}
          items={weekItems}
          open={((hours ?? []) as { opens_at: string; closes_at: string }[]).map((h) => ({ start: toMinutes(h.opens_at), end: toMinutes(h.closes_at) }))}
          todayISO={todayISO}
          dayHref={href({ view: "giorno", date: "GIORNO" })}
          showProfessional={byPerson && !proFilter}
          canManage={ctx.isManager}
          team={teamOptions}
        />
        {containsToday && (
          <WhatsappReminders business={business} viewingISO={todayISO} todayISO={todayISO} professionalId={filterProfessionalId} />
        )}
        </>
      )}

      {view === "mese" && (
        <Panel>
          <MonthCalendar {...calendar} large href={(d) => href({ view: "giorno", date: d })} />
        </Panel>
      )}

      {view === "giorno" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <Panel flush title={tr("Appuntamenti del giorno", "Appointments of the day")} icon={IconClock}>
            <DayAgenda
              key={dateISO}
              canManage={ctx.isManager}
              cards={cards}
              team={teamOptions}
              empty={
                business.published
                  ? tr("Nessun appuntamento in questo giorno. Condividi la tua pagina per iniziare a riceverli.", "No appointments on this day. Share your page to start getting them.")
                  : tr("Nessun appuntamento in questo giorno. Pubblica la tua pagina dalle Impostazioni per iniziare a riceverli.", "No appointments on this day. Publish your page in Settings to start getting them.")
              }
              shareHref={shareHref}
            />
          </Panel>
          <div className="space-y-4">
            <WhatsappReminders business={business} viewingISO={dateISO} todayISO={todayISO} professionalId={filterProfessionalId} />
            <Panel title={<span className="inline-block first-letter:uppercase">{monthLabel(month.from, tr)}</span>} icon={IconCalendar}>
              <MonthCalendar {...calendar} href={(d) => href({ view: "giorno", date: d })} />
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

/** Mês em grade, com a quantidade de horários de cada dia. */
async function MonthCalendar({
  days,
  counts,
  dateISO,
  todayISO,
  href,
  large = false,
}: {
  days: string[];
  counts: Map<string, number>;
  dateISO: string;
  todayISO: string;
  href: (dateISO: string) => string;
  large?: boolean;
}) {
  const tr = await getT();
  const offset = (new Date(`${days[0]}T12:00:00Z`).getUTCDay() + 6) % 7; // semana começa na segunda
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-[12px] font-semibold text-[var(--label-2)]">
        {[tr("Lun", "Mon"), tr("Mar", "Tue"), tr("Mer", "Wed"), tr("Gio", "Thu"), tr("Ven", "Fri"), tr("Sab", "Sat"), tr("Dom", "Sun")].map((d) => <span key={d} className="py-1.5">{d}</span>)}
      </div>
      <div className={`grid grid-cols-7 ${large ? "gap-1 sm:gap-2" : "gap-1"}`}>
        {Array.from({ length: offset }, (_, i) => <span key={i} />)}
        {days.map((d) => {
          const n = counts.get(d) ?? 0;
          const selected = !large && d === dateISO;
          const today = d === todayISO;
          return (
            <Link
              key={d}
              href={href(d)}
              aria-current={selected ? "date" : undefined}
              aria-label={tr(`Giorno ${Number(d.slice(8))}, ${plural(n, tr("appuntamento", "appointment"), tr("appuntamenti", "appointments"))}`, `Day ${Number(d.slice(8))}, ${plural(n, tr("appuntamento", "appointment"), tr("appuntamenti", "appointments"))}`)}
              className={`ui-press flex flex-col tabular-nums ${
                large
                  ? "min-h-16 items-center justify-center gap-1 rounded-[14px] border border-[var(--border)] sm:min-h-24 sm:items-start sm:justify-between sm:p-2.5"
                  : "min-h-11 items-center justify-center rounded-[12px]"
              } ${selected ? "bg-tint text-white" : today ? "bg-[var(--tint-soft)] text-[var(--tint-deep)]" : "hover:bg-[var(--fill)]"}`}
            >
              <span className={`text-[14px] ${n || today || selected ? "font-bold" : "text-[var(--label-2)]"}`}>{Number(d.slice(8))}</span>
              {n > 0 ? (
                large ? (
                  <span className="rounded-full bg-[var(--tint-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--tint-deep)]">
                    {n}<span className="hidden sm:inline"> {n > 1 ? tr("appuntamenti", "appointments") : tr("appuntamento", "appointment")}</span>
                  </span>
                ) : (
                  <span className={`text-[11px] leading-3 font-bold ${selected ? "" : "text-[var(--tint)]"}`}>{n}</span>
                )
              ) : (
                <span className="h-3" aria-hidden />
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

const fmtUTC = (iso: string, options: Intl.DateTimeFormatOptions, tr: Tr) =>
  new Intl.DateTimeFormat(tr.locale, { ...options, timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const monthLabel = (iso: string, tr: Tr) => fmtUTC(iso, { month: "long", year: "numeric" }, tr);

/** "terça, 28 de dezembro", "21 – 27 de dezembro" ou "dezembro de 2026". */
function periodLabel(view: AgendaView, from: string, to: string, tr: Tr): string {
  if (view === "mese") return monthLabel(from, tr);
  if (view === "giorno") return fmtUTC(from, { weekday: "long", day: "numeric", month: "long" }, tr);
  const last = daysBetween(from, to).at(-1)!;
  return from.slice(0, 7) === last.slice(0, 7)
    ? `${Number(from.slice(8))} – ${fmtUTC(last, { day: "numeric", month: "long" }, tr)}`
    : `${fmtUTC(from, { day: "numeric", month: "short" }, tr)} – ${fmtUTC(last, { day: "numeric", month: "short" }, tr)}`;
}
