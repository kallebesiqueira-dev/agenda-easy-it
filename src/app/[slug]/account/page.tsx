import Image from "next/image";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ClientMembership } from "@/types/database";
import { liveBalanceMinor } from "@/lib/cashback";
import { PORTAL_COOKIE } from "@/lib/customer-portal";
import { formatDateTimeInTz } from "@/lib/dates";
import { FINANCIAL_STATUS_LABELS, membershipFinancialStatus } from "@/lib/memberships";
import { brandInk } from "@/lib/brand";
import { mediaUrl } from "@/lib/storage";
import { formatEUR } from "@/lib/money";
import { AccentStyle, onAccent } from "@/components/accent";
import { IconArrowLeft, IconCalendar, IconCheckCircle } from "@/components/icons";
import { TabPanels } from "@/components/panel/client";
import { Badge, BTN_PRIMARY, EmptyState, Panel } from "@/components/panel/ui";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { todayInTz } from "@/lib/dates";
import { CustomerLogin } from "./login-form";
import { customerLogout } from "./actions";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

interface Props {
  params: Promise<{ slug: string }>;
}

const APPT_LABEL = perLang((tr: Tr): Record<string, string> => ({
  completed: tr("Concluso", "Completed"),
  confirmed: tr("Confermato", "Confirmed"),
  cancelled: tr("Annullato", "Cancelled"),
  no_show: tr("Assente", "No-show"),
}));

export default async function CustomerPortalPage({ params }: Props) {
  const tr = await getT();
  const { slug } = await params;
  const admin = createSupabaseAdminClient();

  const { data: business } = await admin
    .from("businesses")
    .select("id, name, slug, timezone, brand_primary, logo_path, whatsapp")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (!business) notFound();

  // Sessão do portal (cookie → tabela). Inválida/expirada → tela de login.
  const token = (await cookies()).get(PORTAL_COOKIE)?.value;
  let customer: { id: string; name: string } | null = null;
  if (token) {
    const { data: session } = await admin
      .from("customer_sessions")
      .select("customer_id, business_id, expires_at")
      .eq("token", token)
      .maybeSingle();
    if (
      session &&
      session.business_id === business.id &&
      new Date(session.expires_at) > new Date()
    ) {
      const { data: c } = await admin
        .from("customers")
        .select("id, name")
        .eq("id", session.customer_id)
        .maybeSingle();
      if (c) customer = c;
    }
  }

  if (!customer) {
    // O degradê sempre se afasta da cor do texto: escurece sob texto branco, clareia sob texto preto.
    const away = onAccent(business.brand_primary) === "#ffffff" ? "#000" : "#fff";
    return (
      <main
        style={{ "--brand": business.brand_primary, "--brand-ink": brandInk(business.brand_primary) } as React.CSSProperties}
        className="flex min-h-dvh w-full items-start justify-center px-4 py-4 text-zinc-900 sm:items-center sm:py-10"
      >
        <AccentStyle color={business.brand_primary} />
        <div className="grid w-full max-w-md overflow-hidden rounded-[28px] bg-white shadow-[0_24px_70px_-24px_rgb(0_0_0/0.22)] ring-1 ring-black/5 md:max-w-4xl md:grid-cols-2">
          {/* Identidade do negócio: foto de perfil sobre a cor da marca e o que há na conta. */}
          <section
            className="flex flex-col justify-between gap-6 p-5 text-[var(--on-tint)] sm:p-7 md:min-h-[560px]"
            style={{ backgroundImage: `linear-gradient(165deg, color-mix(in srgb, var(--accent), ${away} 10%), color-mix(in srgb, var(--accent), ${away} 34%))` }}
          >
            <a
              href={`/${business.slug}`}
              className="inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold"
            >
              <IconArrowLeft size={18} /> {tr("Torna alla pagina", "Back to the page")}
            </a>
            <div>
              <div className="flex items-center gap-3.5 md:block">
                {business.logo_path ? (
                  <Image src={mediaUrl(business.logo_path)!} alt="" width={128} height={128} className="size-14 shrink-0 rounded-2xl bg-white object-cover ring-4 ring-white/30 md:size-20" />
                ) : (
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-2xl font-bold text-[var(--brand-ink)] ring-4 ring-white/30 md:size-20 md:text-3xl">
                    {business.name.trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 md:mt-5">
                  <p className="text-sm opacity-90">{tr("Il mio account", "My account")}</p>
                  <p className="text-xl leading-tight font-bold [overflow-wrap:anywhere] md:text-3xl">{business.name}</p>
                </div>
              </div>
              <ul className="mt-6 hidden space-y-3 text-[15px] md:block">
                {[tr("I tuoi prossimi appuntamenti e lo storico", "Your upcoming appointments and history"), tr("Il tuo saldo cashback", "Your cashback balance"), tr("I tuoi abbonamenti", "Your memberships")].map((t) => (
                  <li key={t} className="flex items-center gap-2.5">
                    <IconCheckCircle size={20} className="shrink-0" /> {t}
                  </li>
                ))}
              </ul>
            </div>
          </section>
          <section className="flex flex-col justify-center p-5 sm:p-8 md:p-10">
            <CustomerLogin slug={business.slug} whatsapp={business.whatsapp} />
          </section>
        </div>
      </main>
    );
  }

  const today = todayInTz(business.timezone);
  const [{ data: credits }, { data: memData }, { data: apptData }] =
    await Promise.all([
      admin
        .from("cashback_credits")
        .select("remaining_minor, expires_at")
        .eq("business_id", business.id)
        .eq("customer_id", customer.id)
        .gt("remaining_minor", 0),
      admin
        .from("client_memberships")
        .select("*, plan:membership_plans(name)")
        .eq("business_id", business.id)
        .eq("customer_id", customer.id)
        .neq("status", "canceled")
        .order("created_at", { ascending: false }),
      admin
        .from("appointments")
        .select("id, status, starts_at, service:services(name)")
        .eq("business_id", business.id)
        .eq("customer_id", customer.id)
        .order("starts_at", { ascending: false })
        .limit(20),
    ]);

  const cashback = liveBalanceMinor(
    (credits ?? []) as { remaining_minor: number; expires_at: string | null }[]
  );
  const memberships = (memData ?? []) as unknown as (ClientMembership & {
    plan: { name: string } | null;
  })[];
  const appts = (apptData ?? []) as unknown as {
    id: string;
    status: string;
    starts_at: string;
    service: { name: string } | null;
  }[];
  const nowISO = new Date().toISOString();
  const upcoming = appts.filter((a) => a.status === "confirmed" && a.starts_at > nowISO).reverse();
  const past = appts.filter((a) => a.starts_at <= nowISO || a.status !== "confirmed");

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg space-y-4 px-4 py-6">
      <AccentStyle color={business.brand_primary} />
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <a
            href={`/${business.slug}`}
            aria-label={tr("Torna ai servizi", "Back to services")}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-100"
          >
            <IconArrowLeft size={20} />
          </a>
          <div className="min-w-0">
            <p className="truncate text-sm text-zinc-500">{business.name}</p>
            <h1 className="truncate text-2xl font-bold">{tr("Ciao,", "Hi,")} {customer.name.split(" ")[0]}</h1>
          </div>
        </div>
        <form action={customerLogout}>
          <button type="submit" className="rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-medium">
            {tr("Esci", "Sign out")}
          </button>
        </form>
      </header>

      <section className="brand-fill rounded-[20px] p-5 text-[var(--on-tint)]">
        <p className="text-sm opacity-90">{tr("Il tuo cashback", "Your cashback")}</p>
        <p className="text-3xl font-bold tabular-nums">{formatEUR(cashback)}</p>
        <p className="mt-1 text-[13px] opacity-90">{tr("Usalo al prossimo appuntamento, alla cassa.", "Use it at your next appointment, at the desk.")}</p>
      </section>

      <TabPanels
        label={tr("Il mio account", "My account")}
        className="space-y-3"
        tabs={[
          {
            key: "proximos",
            label: tr("Prossimi", "Upcoming"),
            count: upcoming.length,
            content: (
              <Panel flush>
                {upcoming.length === 0 ? (
                  <EmptyState icon={IconCalendar} action={<a href={`/${business.slug}`} className={BTN_PRIMARY}>{tr("Prenota", "Book")}</a>}>
                    {tr("Nessun appuntamento in programma.", "No upcoming appointments.")}
                  </EmptyState>
                ) : (
                  <ul className="divide-y divide-[var(--separator)]">
                    {upcoming.map((a) => (
                      <li key={a.id} className="px-4 py-3">
                        <span className="block font-semibold">{a.service?.name ?? tr("Servizio", "Service")}</span>
                        <span className="block text-sm text-[var(--label-2)]">{formatDateTimeInTz(a.starts_at, business.timezone, tr.lang)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            ),
          },
          ...(memberships.length > 0
            ? [
                {
                  key: "mensalidades",
                  label: tr("Abbonamenti", "Memberships"),
                  content: (
                    <Panel flush>
                      <ul className="divide-y divide-[var(--separator)]">
                        {memberships.map((m) => (
                          <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <span className="min-w-0">
                              <span className="block font-semibold [overflow-wrap:anywhere]">{m.plan?.name ?? tr("Piano", "Plan")}</span>
                              <span className="block text-sm text-[var(--label-2)]">{FINANCIAL_STATUS_LABELS(tr)[membershipFinancialStatus(m, today)]}</span>
                            </span>
                            <span className="font-bold tabular-nums">{formatEUR(m.price_minor)}</span>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  ),
                },
              ]
            : []),
          {
            key: "historico",
            label: tr("Storico", "History"),
            content: (
              <Panel flush>
                {past.length === 0 ? (
                  <EmptyState icon={IconCalendar}>{tr("Ancora nessun appuntamento.", "No appointments yet.")}</EmptyState>
                ) : (
                  <ul className="divide-y divide-[var(--separator)]">
                    {past.slice(0, 15).map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="min-w-0">
                          <span className="block font-semibold [overflow-wrap:anywhere]">{a.service?.name ?? tr("Servizio", "Service")}</span>
                          <span className="block text-sm text-[var(--label-2)]">{formatDateTimeInTz(a.starts_at, business.timezone, tr.lang)}</span>
                        </span>
                        <Badge tone={a.status === "completed" ? "ok" : a.status === "no_show" ? "bad" : "muted"}>{APPT_LABEL(tr)[a.status] ?? a.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            ),
          },
        ]}
      />
    </main>
  );
}
