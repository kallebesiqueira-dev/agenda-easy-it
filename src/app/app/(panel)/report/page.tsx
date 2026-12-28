import { redirect } from "next/navigation";
import Link from "next/link";
import {
  IconAlert,
  IconBag,
  IconCalendar,
  IconChart,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconScissors,
  IconTicket,
  IconTrend,
  IconUsers,
  IconWallet,
} from "@/components/icons";
import { FlowChart, OriginChart } from "@/components/panel/charts";
import { TabPanels } from "@/components/panel/client";
import { BTN_GHOST, BTN_ICON, EmptyState, type IconType, Panel, StatGrid, StatTile, TAB_ON } from "@/components/panel/ui";
import { daysBetween } from "@/lib/agenda-view";
import { PageHero } from "@/components/page-hero";
import { shiftDateISO, todayInTz, weekdayInTz, zonedTimeToUtc } from "@/lib/dates";
import { commissionTotalMinor } from "@/lib/commission";
import { formatEUR } from "@/lib/money";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { plural } from "@/lib/plural";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

interface Props {
  searchParams: Promise<{ r?: string; d?: string }>;
}

type Range = "giorno" | "settimana" | "mese" | "anno";
const RANGES = perLang((tr: Tr): { key: Range; label: string }[] => ([
  { key: "giorno", label: tr("Giorno", "Day") },
  { key: "settimana", label: tr("Settimana", "Week") },
  { key: "mese", label: tr("Mese", "Month") },
  { key: "anno", label: tr("Anno", "Year") },
]));

interface ApptRow {
  status: string;
  starts_at: string;
  service_price_minor: number | null;
  commission_percent: number | null;
  professional_id: string;
  customer_id: string;
  customer: { name: string } | null;
  service: { name: string } | null;
  professional: { display_name: string } | null;
}
interface SaleRow {
  qty: number;
  unit_price_minor: number;
  discount_minor: number | null;
  sold_at: string;
  product: { name: string } | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Primeiro dia do mês (m em base 1, normaliza transbordo de mês/ano). */
function monthFirst(y: number, m: number): string {
  const yy = y + Math.floor((m - 1) / 12);
  const mm = (((m - 1) % 12) + 12) % 12;
  return `${yy}-${pad(mm + 1)}-01`;
}

/**
 * Limites do período selecionado + do período anterior (para comparação) e
 * as âncoras de navegação, tudo como datas de calendário "AAAA-MM-DD"
 * (fim exclusivo). A conversão para UTC respeita o fuso do negócio.
 */
function resolveRange(range: Range, anchor: string, tz: string) {
  switch (range) {
    case "giorno": {
      const startISO = anchor;
      return {
        startISO,
        endISO: shiftDateISO(startISO, 1),
        prevStartISO: shiftDateISO(startISO, -1),
        prevAnchor: shiftDateISO(anchor, -1),
        nextAnchor: shiftDateISO(anchor, 1),
      };
    }
    case "settimana": {
      const wd = weekdayInTz(anchor, tz); // 0=domingo
      const toMonday = (wd + 6) % 7;
      const startISO = shiftDateISO(anchor, -toMonday);
      return {
        startISO,
        endISO: shiftDateISO(startISO, 7),
        prevStartISO: shiftDateISO(startISO, -7),
        prevAnchor: shiftDateISO(anchor, -7),
        nextAnchor: shiftDateISO(anchor, 7),
      };
    }
    case "anno": {
      const y = Number(anchor.slice(0, 4));
      return {
        startISO: `${y}-01-01`,
        endISO: `${y + 1}-01-01`,
        prevStartISO: `${y - 1}-01-01`,
        prevAnchor: `${y - 1}-01-01`,
        nextAnchor: `${y + 1}-01-01`,
      };
    }
    case "mese":
    default: {
      const [y, m] = anchor.split("-").map(Number);
      return {
        startISO: monthFirst(y, m),
        endISO: monthFirst(y, m + 1),
        prevStartISO: monthFirst(y, m - 1),
        prevAnchor: monthFirst(y, m - 1),
        nextAnchor: monthFirst(y, m + 1),
      };
    }
  }
}

function periodLabel(range: Range, startISO: string, endISO: string, tr: Tr): string {
  const at = (iso: string, h = "12:00") => zonedTimeToUtc(iso, h, "UTC");
  if (range === "giorno") {
    return new Intl.DateTimeFormat(tr.locale, {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(at(startISO));
  }
  if (range === "settimana") {
    const last = shiftDateISO(endISO, -1);
    const fmt = new Intl.DateTimeFormat(tr.locale, {
      day: "2-digit",
      month: "2-digit",
      timeZone: "UTC",
    });
    return `${fmt.format(at(startISO))} – ${fmt.format(at(last))}`;
  }
  if (range === "anno") return startISO.slice(0, 4);
  return new Intl.DateTimeFormat(tr.locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(at(startISO));
}

/** Variação percentual vs. período anterior (null = sem base para comparar). */
function pctDelta(curr: number, prev: number): { pct: number; up: boolean } | null {
  if (prev <= 0) return curr > 0 ? { pct: 100, up: true } : null;
  const raw = Math.round(((curr - prev) / prev) * 100);
  return { pct: Math.abs(raw), up: raw >= 0 };
}

export default async function ReportsPage({ searchParams }: Props) {
  const tr = await getT();
  const ctx = await getCurrentBusiness();
  if (!ctx) redirect("/app/onboarding");
  const { business } = ctx;
  const sp = await searchParams;
  const tz = business.timezone;

  const todayISO = todayInTz(tz);
  const range: Range = (["giorno", "settimana", "mese", "anno"] as const).includes(
    sp.r as Range
  )
    ? (sp.r as Range)
    : "mese";
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : todayISO;

  const { startISO, endISO, prevStartISO, prevAnchor, nextAnchor } =
    resolveRange(range, anchor, tz);

  const start = zonedTimeToUtc(startISO, "00:00", tz);
  const end = zonedTimeToUtc(endISO, "00:00", tz);
  const prevStart = zonedTimeToUtc(prevStartISO, "00:00", tz);
  // Período corrente contém hoje? (controla o botão "Atual".)
  const isCurrent = startISO <= todayISO && todayISO < endISO;

  const supabase = await createSupabaseServerClient();
  const employeeId =
    ctx.professional?.id ?? "00000000-0000-0000-0000-000000000000";

  // --- Período atual: agendamentos + vendas (RLS garante isolamento) ---
  let apptQuery = supabase
    .from("appointments")
    .select(
      "id, status, starts_at, service_price_minor, commission_percent, professional_id, customer_id, customer:customers(name), service:services(name), professional:professionals(display_name)"
    )
    .eq("business_id", business.id)
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString());
  let salesQuery = supabase
    .from("product_sales")
    .select("id, qty, unit_price_minor, discount_minor, sold_at, product:products(name)")
    .eq("business_id", business.id)
    .gte("sold_at", start.toISOString())
    .lt("sold_at", end.toISOString());
  // Período anterior: só o necessário para o delta.
  let prevApptQuery = supabase
    .from("appointments")
    .select("id, status, service_price_minor")
    .eq("business_id", business.id)
    .gte("starts_at", prevStart.toISOString())
    .lt("starts_at", start.toISOString());
  let prevSalesQuery = supabase
    .from("product_sales")
    .select("id, qty, unit_price_minor, discount_minor")
    .eq("business_id", business.id)
    .gte("sold_at", prevStart.toISOString())
    .lt("sold_at", start.toISOString());

  if (!ctx.isManager) {
    apptQuery = apptQuery.eq("professional_id", employeeId);
    prevApptQuery = prevApptQuery.eq("professional_id", employeeId);
    salesQuery = salesQuery.eq("recorded_by", ctx.userId);
    prevSalesQuery = prevSalesQuery.eq("recorded_by", ctx.userId);
  }

  // Mensalidades recebidas no período (manager-only): separa recebido de
  // contratado — o prompt proíbe contar como receita um valor só previsto.
  const membershipPayQuery = ctx.isManager
    ? supabase
        .from("membership_payments")
        .select("amount_paid_minor, paid_at")
        .eq("business_id", business.id)
        .not("paid_at", "is", null)
        .gte("paid_at", start.toISOString())
        .lt("paid_at", end.toISOString())
    : null;
  const prevMembershipPayQuery = ctx.isManager
    ? supabase
        .from("membership_payments")
        .select("amount_paid_minor")
        .eq("business_id", business.id)
        .not("paid_at", "is", null)
        .gte("paid_at", prevStart.toISOString())
        .lt("paid_at", start.toISOString())
    : null;
  // Em aberto a receber (pendente/parcial, vencido ou não) — foto do momento.
  const membershipOpenQuery = ctx.isManager
    ? supabase
        .from("membership_payments")
        .select("amount_due_minor, amount_paid_minor")
        .eq("business_id", business.id)
        .in("status", ["pending", "partial"])
    : null;

  // Clientes novos no período (só o dono gere a carteira de clientes).
  const novosClientesQuery = ctx.isManager
    ? supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString())
    : null;

  const [
    rows,
    sales,
    prevRows,
    prevSales,
    novosRes,
    { data: membershipPayData },
    { data: prevMembershipPayData },
    { data: membershipOpenData },
  ] = await Promise.all([
    // Um ano movimentado passa de 1000 linhas: lê todas as páginas.
    fetchAll<ApptRow>((a, b) => apptQuery.order("id").range(a, b)),
    fetchAll<SaleRow>((a, b) => salesQuery.order("id").range(a, b)),
    fetchAll<Pick<ApptRow, "status" | "service_price_minor">>((a, b) => prevApptQuery.order("id").range(a, b)),
    fetchAll<Pick<SaleRow, "qty" | "unit_price_minor" | "discount_minor">>((a, b) => prevSalesQuery.order("id").range(a, b)),
    novosClientesQuery ?? Promise.resolve({ count: null }),
    membershipPayQuery ?? Promise.resolve({ data: null }),
    prevMembershipPayQuery ?? Promise.resolve({ data: null }),
    membershipOpenQuery ?? Promise.resolve({ data: null }),
  ]);

  const novosClientes = (novosRes as { count: number | null }).count ?? 0;

  const payMinor = (xs: { amount_paid_minor: number }[] | null) =>
    (xs ?? []).reduce((a, p) => a + p.amount_paid_minor, 0);
  const receitaMensalidades = payMinor(
    membershipPayData as { amount_paid_minor: number }[] | null
  );
  const prevMensalidades = payMinor(
    prevMembershipPayData as { amount_paid_minor: number }[] | null
  );
  const mensalidadesAReceber = (
    (membershipOpenData ?? []) as {
      amount_due_minor: number;
      amount_paid_minor: number;
    }[]
  ).reduce((a, p) => a + (p.amount_due_minor - p.amount_paid_minor), 0);

  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const byStatus = (s: string) => rows.filter((r) => r.status === s);

  // --- Financeiro (receita vem do snapshot do atendimento + vendas reais) ---
  const servicoRealizado = sum(
    rows.filter((r) => r.status === "completed").map((r) => r.service_price_minor ?? 0)
  );
  const servicoPrevisto = sum(
    rows
      .filter((r) => r.status === "confirmed" || r.status === "completed")
      .map((r) => r.service_price_minor ?? 0)
  );
  const receitaProdutos = sum(
    sales.map((s) => s.qty * s.unit_price_minor - (s.discount_minor ?? 0))
  );
  // Receita de atendimento (serviço + produto) — base do ticket médio.
  const receitaAtendimentos = servicoRealizado + receitaProdutos;
  // Consolidado do período: inclui mensalidades recebidas (manager-only).
  const realizadaTotal = receitaAtendimentos + receitaMensalidades;
  const concluidos = byStatus("completed").length;
  const ticketMedio =
    concluidos > 0 ? Math.round(receitaAtendimentos / concluidos) : 0;
  // Funcionário vê a dele; o dono vê a soma da equipe.
  const comissao = commissionTotalMinor(rows);

  // Período anterior (para comparação).
  const prevServicoRealizado = sum(
    prevRows.filter((r) => r.status === "completed").map((r) => r.service_price_minor ?? 0)
  );
  const prevProdutos = sum(
    prevSales.map((s) => s.qty * s.unit_price_minor - (s.discount_minor ?? 0))
  );
  const prevRealizadaTotal =
    prevServicoRealizado + prevProdutos + prevMensalidades;
  const prevConcluidos = prevRows.filter((r) => r.status === "completed").length;

  const deltaReceita = pctDelta(realizadaTotal, prevRealizadaTotal);
  const deltaConcluidos = pctDelta(concluidos, prevConcluidos);

  // --- Comercial ---
  const clientesAtendidos = new Set(
    rows
      .filter((r) => r.status === "confirmed" || r.status === "completed")
      .map((r) => r.customer_id)
  ).size;

  // --- Fluxo de caixa: o que entrou em cada hora, dia ou mês do período ---
  const localFmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  const cut = range === "giorno" ? 13 : range === "anno" ? 7 : 10; // "AAAA-MM-DD HH", "AAAA-MM" ou "AAAA-MM-DD"
  const bucket = (iso: string) => localFmt.format(new Date(iso)).slice(0, cut);
  const inflow = new Map<string, number>();
  const add = (iso: string, minor: number) => inflow.set(bucket(iso), (inflow.get(bucket(iso)) ?? 0) + minor);
  const done = rows.filter((r) => r.status === "completed");
  for (const r of done) add(r.starts_at, r.service_price_minor ?? 0);
  for (const v of sales) add(v.sold_at, saleMinor(v));
  for (const p of (membershipPayData ?? []) as { amount_paid_minor: number; paid_at: string }[]) add(p.paid_at, p.amount_paid_minor);

  const keys =
    range === "giorno"
      ? hourKeys(startISO, [...inflow.keys()])
      : range === "anno"
        ? Array.from({ length: 12 }, (_, i) => `${startISO.slice(0, 4)}-${pad(i + 1)}`)
        : daysBetween(startISO, endISO);
  const flow = keys.map((k) => ({
    label:
      range === "giorno"
        ? `${k.slice(11)}h`
        : range === "anno"
          ? new Intl.DateTimeFormat(tr.locale, { month: "short", timeZone: "UTC" }).format(new Date(`${k}-15T12:00:00Z`)).replace(".", "")
          : `${k.slice(8)}/${k.slice(5, 7)}`,
    minor: inflow.get(k) ?? 0,
  }));

  const origins = [
    { label: tr("Servizi", "Services"), minor: servicoRealizado },
    { label: tr("Prodotti", "Products"), minor: receitaProdutos },
    ...(ctx.isManager ? [{ label: tr("Abbonamenti", "Memberships"), minor: receitaMensalidades }] : []),
  ];

  // --- Rankings: quantidade e valor ---
  const byService = rank(rows.filter((r) => r.status !== "cancelled"), (r) => r.service?.name, () => 1, (r) => (r.status === "completed" ? r.service_price_minor ?? 0 : 0));
  const byProduct = rank(sales, (r) => r.product?.name, (r) => r.qty, saleMinor);
  const byCustomer = rank(done, (r) => r.customer?.name, () => 1, (r) => r.service_price_minor ?? 0);
  const teamRows = [...new Set(rows.map((r) => r.professional_id))]
    .map((id) => {
      const mine = rows.filter((r) => r.professional_id === id);
      const mineDone = mine.filter((r) => r.status === "completed");
      return {
        id,
        name: mine[0].professional?.display_name ?? "—",
        booked: mine.filter((r) => r.status === "confirmed" || r.status === "completed").length,
        done: mineDone.length,
        minor: sum(mineDone.map((r) => r.service_price_minor ?? 0)),
        commission: commissionTotalMinor(mine),
      };
    })
    .sort((a, b) => b.minor - a.minor || b.booked - a.booked);

  const label = periodLabel(range, startISO, endISO, tr);
  const q = (r: Range, d: string) => `/app/report?r=${r}&d=${d}`;
  const total = rows.length;
  const cancelados = byStatus("cancelled").length;
  const faltas = byStatus("no_show").length;
  const share = (n: number) => (total > 0 ? `${n} (${Math.round((n / total) * 100)}%)` : "0");
  const agendados = byStatus("confirmed").length + concluidos;

  const resultados = [
    { label: tr("Scontrino medio", "Average ticket"), value: formatEUR(ticketMedio) },
    { label: tr("Clienti serviti", "Clients served"), value: String(clientesAtendidos) },
    ...(ctx.isManager ? [{ label: tr("Clienti nuovi", "New clients"), value: String(novosClientes) }] : []),
    { label: tr("Annullamenti", "Cancellations"), value: share(cancelados) },
    { label: tr("Assenze", "No-shows"), value: share(faltas) },
    ...(comissao > 0 ? [{ label: ctx.isManager ? tr("Provvigioni del team", "Team commissions") : tr("La mia provvigione", "My commission"), value: formatEUR(comissao) }] : []),
  ];

  return (
    <div className="space-y-4">
      <PageHero
        title={ctx.isManager ? tr("Incassi e report", "Finances and reports") : tr("I miei numeri", "My numbers")}
        subtitle={ctx.isManager ? tr("Quanto è entrato e come va la tua attività", "What came in and how your business is doing") : tr("I tuoi appuntamenti e quanto hai generato", "Your appointments and what you earned")}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
          <Link href={q(range, prevAnchor)} className={BTN_ICON} aria-label={tr("Periodo precedente", "Previous period")}><IconChevronLeft size={18} /></Link>
          <h3 className="min-w-0 flex-1 truncate px-1 text-center text-[15px] font-bold first-letter:uppercase sm:min-w-48 sm:text-[16px]">{label}</h3>
          <Link href={q(range, nextAnchor)} className={BTN_ICON} aria-label={tr("Periodo successivo", "Next period")}><IconChevronRight size={18} /></Link>
        </div>
        {!isCurrent && <Link href={`/app/report?r=${range}`} className={BTN_GHOST}>{tr("Attuale", "Current")}</Link>}
        <nav className="flex w-full gap-1 rounded-full bg-[var(--tint-soft)] p-1 sm:ml-auto sm:w-auto" aria-label={tr("Periodo", "Period")}>
          {RANGES(tr).map((r) => (
            <Link
              key={r.key}
              href={q(r.key, anchor)}
              aria-current={r.key === range ? "page" : undefined}
              className={`ui-press flex min-h-10 flex-1 items-center justify-center rounded-full px-2 text-sm sm:px-5 font-semibold ${r.key === range ? TAB_ON : "text-[var(--ink-soft)]"}`}
            >
              {r.label}
            </Link>
          ))}
        </nav>
      </div>

      <StatGrid>
        <StatTile icon={IconWallet} label={tr("Incasso", "Revenue")} value={formatEUR(realizadaTotal)} hint={tr("già incassato", "already received")} />
        <StatTile icon={IconCalendar} tone="info" label={tr("Appuntamenti", "Appointments")} value={agendados} hint={plural(concluidos, tr("concluso", "completed"), tr("conclusi", "completed"))} />
        <StatTile
          icon={IconTrend}
          tone={!deltaReceita ? "muted" : deltaReceita.up ? "ok" : "bad"}
          label={tr("Incasso rispetto al periodo precedente", "Revenue vs previous period")}
          value={deltaReceita ? `${deltaReceita.up ? "+" : "−"}${deltaReceita.pct}%` : "—"}
        />
        {ctx.isManager ? (
          <StatTile icon={IconAlert} tone={mensalidadesAReceber > 0 ? "warn" : "muted"} label={tr("Abbonamenti da incassare", "Memberships to collect")} value={formatEUR(mensalidadesAReceber)} hint={tr("da incassare oggi", "outstanding today")} />
        ) : (
          <StatTile icon={IconUsers} tone="warn" label={tr("Clienti serviti", "Clients served")} value={clientesAtendidos} />
        )}
      </StatGrid>

      <TabPanels
        label={tr("Report", "Reports")}
        tabs={[
          {
            key: "financeiro",
            label: tr("Incassi", "Finances"),
            icon: <IconWallet size={17} />,
            content: (
              <div className="grid gap-4 xl:grid-cols-12">
                <div className="*:h-full xl:col-span-8">
                  <Panel icon={IconChart} title={tr("Flusso di cassa", "Cash flow")} subtitle={tr(`Entrate del periodo: ${formatEUR(realizadaTotal)}`, `Income in the period: ${formatEUR(realizadaTotal)}`)}>
                    <FlowChart points={flow} />
                  </Panel>
                </div>
                <div className="*:h-full xl:col-span-4">
                  <Panel icon={IconTicket} title={tr("Incasso per origine", "Revenue by source")}>
                    <OriginChart parts={origins} />
                  </Panel>
                </div>
                <div className="xl:col-span-12">
                  <Panel icon={IconCheckCircle} title={tr("Risultati principali", "Main results")}>
                    <dl className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
                      {[{ label: tr("Previsto in agenda", "Expected from calendar"), value: formatEUR(servicoPrevisto) }, ...resultados].map((r) => (
                        <div key={r.label} className="flex items-center justify-between gap-3 border-b border-[var(--separator)] py-2.5 text-sm">
                          <dt className="text-[var(--label-2)]">{r.label}</dt>
                          <dd className="font-semibold tabular-nums">{r.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </Panel>
                </div>
              </div>
            ),
          },
          {
            key: "desempenho",
            label: tr("Andamento", "Performance"),
            icon: <IconTrend size={17} />,
            content: (
              <Panel icon={IconCalendar} title={tr("Come sono finiti gli appuntamenti", "How appointments ended")} subtitle={tr(`${total} nel periodo`, `${total} in the period`)}>
                {total === 0 ? (
                  <EmptyState icon={IconCalendar}>{tr("Nessun appuntamento in questo periodo.", "No appointments in this period.")}</EmptyState>
                ) : (
                  <ul className="space-y-4">
                    {[
                      { label: tr("Conclusi", "Completed"), n: concluidos, color: "var(--ok)" },
                      { label: tr("Confermati", "Confirmed"), n: byStatus("confirmed").length, color: "var(--accent)" },
                      { label: tr("Annullati", "Cancelled"), n: cancelados, color: "var(--label-3)" },
                      { label: tr("Assenti", "No-shows"), n: faltas, color: "var(--bad)" },
                    ].map((s) => (
                      <Bar key={s.label} label={s.label} value={share(s.n)} ratio={s.n / total} color={s.color} />
                    ))}
                  </ul>
                )}
                {deltaConcluidos && (
                  <p className="mt-4 text-sm text-[var(--label-2)]">
                    {tr("Conclusi", "Completed")} {deltaConcluidos.up ? tr("sono aumentati del", "are up") : tr("sono calati del", "are down")} <strong className="text-[var(--label)]">{deltaConcluidos.pct}%</strong> {tr("rispetto al periodo precedente.", "compared with the previous period.")}
                  </p>
                )}
              </Panel>
            ),
          },
          ...(ctx.isManager
            ? [
                {
                  key: "equipe",
                  label: "Team",
                  icon: <IconUsers size={17} />,
                  content: (
                    <Panel flush>
                      {teamRows.length === 0 ? (
                        <EmptyState icon={IconUsers}>{tr("Nessun servizio in questo periodo.", "No services in this period.")}</EmptyState>
                      ) : (
                        <table className="crm-table">
                          <thead>
                            <tr>
                              <th>{tr("Professionista", "Professional")}</th>
                              <th className="num hidden sm:table-cell">{tr("Prenotati", "Booked")}</th>
                              <th className="num hidden sm:table-cell">{tr("Conclusi", "Completed")}</th>
                              <th className="num">{tr("Incassato", "Earned")}</th>
                              <th className="num hidden sm:table-cell">{tr("Provvigione", "Commission")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {teamRows.map((t) => (
                              <tr key={t.id}>
                                <td>
                                  <span className="block font-semibold [overflow-wrap:anywhere]">{t.name}</span>
                                  <span className="block text-[13px] text-[var(--label-2)] sm:hidden">{t.done} {tr("di", "of")} {plural(t.booked, tr("concluso", "completed"), tr("conclusi", "completed"))}{t.commission > 0 && tr(` · provvigione ${formatEUR(t.commission)}`, ` · commission ${formatEUR(t.commission)}`)}</span>
                                </td>
                                <td className="num hidden sm:table-cell">{t.booked}</td>
                                <td className="num hidden sm:table-cell">{t.done}</td>
                                <td className="num font-semibold">{formatEUR(t.minor)}</td>
                                <td className="num hidden sm:table-cell">{t.commission > 0 ? formatEUR(t.commission) : "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </Panel>
                  ),
                },
              ]
            : []),
          {
            key: "clientes",
            label: tr("Clienti", "Clients"),
            icon: <IconUsers size={17} />,
            content: <RankTable icon={IconUsers} head={[tr("Cliente", "Client"), tr("Visite", "Visits"), tr("Speso in servizi", "Spent on services")]} rows={byCustomer} empty={tr("Nessun appuntamento concluso in questo periodo.", "No completed appointments in this period.")} />,
          },
          {
            key: "servicos",
            label: tr("Servizi", "Services"),
            icon: <IconScissors size={17} />,
            content: <RankTable icon={IconScissors} head={[tr("Servizio", "Service"), tr("Prenotati", "Booked"), tr("Incassato", "Earned")]} rows={byService} empty={tr("Nessun servizio in questo periodo.", "No services in this period.")} />,
          },
          {
            key: "produtos",
            label: tr("Prodotti", "Products"),
            icon: <IconBag size={17} />,
            content: <RankTable icon={IconBag} head={[tr("Prodotto", "Product"), tr("Venduti", "Sold"), tr("Incassato", "Earned")]} rows={byProduct} empty={tr("Nessuna vendita in questo periodo. Registrale in Prodotti.", "No sales in this period. Record them in Products.")} />,
          },
        ]}
      />
    </div>
  );
}

const saleMinor = (s: Pick<SaleRow, "qty" | "unit_price_minor" | "discount_minor">) =>
  s.qty * s.unit_price_minor - (s.discount_minor ?? 0);

/** Horas do dia que cobrem o movimento (no mínimo, das 8h às 20h). */
function hourKeys(dayISO: string, used: string[]): string[] {
  const hours = used.map((k) => Number(k.slice(11)));
  const from = Math.min(8, ...hours);
  const to = Math.max(20, ...hours);
  return Array.from({ length: to - from + 1 }, (_, i) => `${dayISO} ${pad(from + i)}`);
}

interface RankRow {
  name: string;
  count: number;
  minor: number;
}

function rank<T>(list: T[], name: (r: T) => string | undefined, count: (r: T) => number, minor: (r: T) => number): RankRow[] {
  const map = new Map<string, RankRow>();
  for (const r of list) {
    const key = name(r) ?? "—";
    const cur = map.get(key) ?? { name: key, count: 0, minor: 0 };
    cur.count += count(r);
    cur.minor += minor(r);
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.minor - a.minor).slice(0, 10);
}

// —— Apresentação ——

function Bar({ label, value, ratio, color }: { label: string; value: string; ratio: number; color: string }) {
  return (
    <li>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--fill)]">
        <div className="h-full rounded-full" style={{ width: `${Math.round(ratio * 100)}%`, background: color }} />
      </div>
    </li>
  );
}

function RankTable({ icon, head, rows, empty }: { icon: IconType; head: [string, string, string]; rows: RankRow[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Panel flush>
      {rows.length === 0 ? (
        <EmptyState icon={icon}>{empty}</EmptyState>
      ) : (
        <table className="crm-table">
          <thead>
            <tr><th>{head[0]}</th><th className="num">{head[1]}</th><th className="num">{head[2]}</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td className="w-full">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{r.name}</span>
                  <span aria-hidden className="mt-1.5 block h-1.5 max-w-xs overflow-hidden rounded-full bg-[var(--fill)]">
                    <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round((r.count / max) * 100)}%` }} />
                  </span>
                </td>
                <td className="num">{r.count}</td>
                <td className="num font-semibold">{formatEUR(r.minor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
