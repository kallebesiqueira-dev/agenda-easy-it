import Link from "next/link";
import { notFound } from "next/navigation";
import type { ClientMembership } from "@/types/database";
import type { VipConfig } from "@/types/database";
import { hasPremium } from "@/lib/billing";
import { liveBalanceMinor } from "@/lib/cashback";
import { VIP_LABELS, computeVipTier, vipBenefit } from "@/lib/vip";
import { formatDateTimeInTz, todayInTz } from "@/lib/dates";
import {
  FINANCIAL_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  membershipFinancialStatus,
  type MembershipFinancialStatus,
} from "@/lib/memberships";
import { formatEUR } from "@/lib/money";
import { IconBag, IconCalendar, IconChevronLeft, IconScissors, IconWallet } from "@/components/icons";
import { TabPanels } from "@/components/panel/client";
import { Avatar, Badge, BTN_GHOST, EmptyState, Panel, StatGrid, StatTile, type Tone } from "@/components/panel/ui";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CashbackWallet } from "./cashback-wallet";
import { whatsappUrl } from "@/lib/phone";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

interface Props {
  params: Promise<{ id: string }>;
}

const APPT_STATUS = perLang((tr: Tr): Record<string, { label: string; tone: Tone }> => ({
  completed: { label: tr("Concluso", "Completed"), tone: "ok" },
  confirmed: { label: tr("Confermato", "Confirmed"), tone: "tint" },
  cancelled: { label: tr("Annullato", "Cancelled"), tone: "muted" },
  no_show: { label: tr("Assente", "No-show"), tone: "bad" },
}));

const STATUS_TONE: Record<MembershipFinancialStatus, Tone> = {
  em_dia: "ok",
  a_vencer: "warn",
  atrasado: "bad",
  suspenso: "muted",
  cancelado: "muted",
};

function fmtDate(iso: string): string {
  const d = iso.slice(0, 10).split("-");
  return `${d[2]}/${d[1]}/${d[0]}`;
}

export default async function ClientDetailPage({ params }: Props) {
  const tr = await getT();
  const { id } = await params;
  const ctx = await requireManager();
  const tz = ctx.business.timezone;
  const today = todayInTz(tz);
  const supabase = await createSupabaseServerClient();

  const { data: customer } = await supabase
    .from("customers")
    .select("id, name, phone, created_at")
    .eq("id", id)
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  if (!customer) notFound();

  const [{ data: apptData }, { data: memData }, { data: saleData }] =
    await Promise.all([
      supabase
        .from("appointments")
        .select("id, status, starts_at, service_price_minor, service:services(name), professional:professionals(display_name)")
        .eq("business_id", ctx.business.id)
        .eq("customer_id", id)
        .order("starts_at", { ascending: false })
        .limit(500),
      supabase
        .from("client_memberships")
        .select("*, plan:membership_plans(name)")
        .eq("business_id", ctx.business.id)
        .eq("customer_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("product_sales")
        .select("id, qty, unit_price_minor, discount_minor, method, sold_at, product:products(name)")
        .eq("business_id", ctx.business.id)
        .eq("customer_id", id)
        .order("sold_at", { ascending: false })
        .limit(500),
    ]);

  const appts = (apptData ?? []) as unknown as {
    id: string;
    status: string;
    starts_at: string;
    service_price_minor: number | null;
    service: { name: string } | null;
    professional: { display_name: string } | null;
  }[];
  const memberships = (memData ?? []) as unknown as (ClientMembership & {
    plan: { name: string } | null;
  })[];
  const sales = (saleData ?? []) as unknown as {
    id: string;
    qty: number;
    unit_price_minor: number;
    discount_minor: number | null;
    method: keyof typeof PAYMENT_METHOD_LABELS | null;
    sold_at: string;
    product: { name: string } | null;
  }[];

  // Total gasto: serviços concluídos + produtos (líq. desconto) + mensalidades pagas.
  const totalServicos = appts
    .filter((a) => a.status === "completed")
    .reduce((s, a) => s + (a.service_price_minor ?? 0), 0);
  const totalProdutos = sales.reduce(
    (s, v) => s + v.qty * v.unit_price_minor - (v.discount_minor ?? 0),
    0
  );

  let totalMensalidades = 0;
  if (memberships.length > 0) {
    const { data: pays } = await supabase
      .from("membership_payments")
      .select("amount_paid_minor")
      .eq("business_id", ctx.business.id)
      .in("membership_id", memberships.map((m) => m.id))
      .not("paid_at", "is", null);
    totalMensalidades = (pays ?? []).reduce(
      (s, p) => s + (p.amount_paid_minor as number),
      0
    );
  }
  const totalGasto = totalServicos + totalProdutos + totalMensalidades;

  // Cashback (Premium): saldo vivo da carteira do cliente.
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_tier")
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  const premium = hasPremium(ctx.business, sub);
  let cashbackMinor = 0;
  let vipTier: ReturnType<typeof computeVipTier> = null;
  let vipBenefitText: string | null = null;
  if (premium) {
    const { data: creditsData } = await supabase
      .from("cashback_credits")
      .select("remaining_minor, expires_at")
      .eq("business_id", ctx.business.id)
      .eq("customer_id", id)
      .gt("remaining_minor", 0);
    cashbackMinor = liveBalanceMinor(
      (creditsData ?? []) as { remaining_minor: number; expires_at: string | null }[]
    );

    const { data: vipData } = await supabase
      .from("vip_config")
      .select("*")
      .eq("business_id", ctx.business.id)
      .maybeSingle();
    const vipCfg = vipData as VipConfig | null;
    if (vipCfg?.enabled) {
      const sinceISO = new Date(
        new Date().getTime() - vipCfg.window_days * 86_400_000
      ).toISOString();
      let value = 0;
      if (vipCfg.metric === "visits") {
        const { count } = await supabase
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .eq("business_id", ctx.business.id)
          .eq("customer_id", id)
          .eq("status", "completed")
          .gte("starts_at", sinceISO);
        value = count ?? 0;
      } else {
        const [{ data: aw }, { data: sw }] = await Promise.all([
          supabase
            .from("appointments")
            .select("service_price_minor")
            .eq("business_id", ctx.business.id)
            .eq("customer_id", id)
            .eq("status", "completed")
            .gte("starts_at", sinceISO),
          supabase
            .from("product_sales")
            .select("qty, unit_price_minor, discount_minor")
            .eq("business_id", ctx.business.id)
            .eq("customer_id", id)
            .gte("sold_at", sinceISO),
        ]);
        value =
          (aw ?? []).reduce(
            (x, r) => x + ((r.service_price_minor as number | null) ?? 0),
            0
          ) +
          (sw ?? []).reduce(
            (x, v) =>
              x + v.qty * v.unit_price_minor - ((v.discount_minor as number) ?? 0),
            0
          );
      }
      vipTier = computeVipTier(value, vipCfg);
      vipBenefitText = vipBenefit(vipCfg, vipTier);
    }
  }

  const lastVisit = appts.find((a) => a.status === "completed");

  return (
    <div className="space-y-4">
      <Link href="/app/clienti" className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[var(--tint)]">
        <IconChevronLeft size={16} /> {tr("Clienti", "Clients")}
      </Link>

      <Panel>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Avatar name={customer.name} size={60} />
          <div className="min-w-0 flex-1 basis-52">
            <h2 className="ios-title2 [overflow-wrap:anywhere]">{customer.name}</h2>
            <p className="text-sm text-[var(--label-2)]">
              {customer.phone} {tr("· cliente dal", "· client since")} {fmtDate(customer.created_at)}
            </p>
            {vipTier && (
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
                <Badge tone="tint">{tr("★ VIP", "★ VIP")} {VIP_LABELS(tr)[vipTier]}</Badge>
                {vipBenefitText && <span className="text-[var(--label-2)]">{vipBenefitText}</span>}
              </p>
            )}
          </div>
          <a href={whatsappUrl(customer.phone)} target="_blank" rel="noopener noreferrer" className={BTN_GHOST}>
            {tr("Scrivi su WhatsApp", "Message on WhatsApp")}
          </a>
        </div>
      </Panel>

      <StatGrid>
        <StatTile icon={IconWallet} label={tr("Totale speso", "Total spent")} value={formatEUR(totalGasto)} />
        <StatTile icon={IconScissors} tone="info" label={tr("In servizi", "On services")} value={formatEUR(totalServicos)} />
        <StatTile icon={IconBag} tone="warn" label={tr("In prodotti", "On products")} value={formatEUR(totalProdutos)} />
        <StatTile icon={IconCalendar} tone="ok" label={tr("Ultima visita", "Last visit")} value={lastVisit ? new Intl.DateTimeFormat(tr.locale, { timeZone: tz }).format(new Date(lastVisit.starts_at)) : "—"} />
      </StatGrid>

      <TabPanels
        label={tr("Scheda cliente", "Client record")}
        tabs={[
          {
            key: "agendamentos",
            label: tr("Appuntamenti", "Appointments"),
            count: appts.length,
            content: (
              <Panel flush>
                {appts.length === 0 ? (
                  <EmptyState icon={IconCalendar}>{tr("Nessun appuntamento.", "No appointments.")}</EmptyState>
                ) : (
                  <div className="crm-scroll">
                  <table className="crm-table">
                    <thead>
                      <tr><th>{tr("Servizio", "Service")}</th><th className="hidden sm:table-cell">{tr("Quando", "When")}</th><th className="num">{tr("Importo", "Amount")}</th><th>{tr("Stato", "Status")}</th></tr>
                    </thead>
                    <tbody>
                      {appts.map((a) => {
                        const st = APPT_STATUS(tr)[a.status] ?? { label: a.status, tone: "muted" as const };
                        return (
                          <tr key={a.id}>
                            <td>
                              <span className="block font-semibold [overflow-wrap:anywhere]">{a.service?.name ?? tr("Servizio", "Service")}</span>
                              <span className="block text-[13px] text-[var(--label-2)]">{a.professional?.display_name}</span>
                              <span className="block text-[13px] text-[var(--label-2)] sm:hidden">{formatDateTimeInTz(a.starts_at, tz, tr.lang)}</span>
                            </td>
                            <td className="hidden sm:table-cell">{formatDateTimeInTz(a.starts_at, tz, tr.lang)}</td>
                            <td className="num font-semibold">{a.service_price_minor != null ? formatEUR(a.service_price_minor) : "—"}</td>
                            <td><Badge tone={st.tone}>{st.label}</Badge></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                )}
              </Panel>
            ),
          },
          {
            key: "compras",
            label: tr("Acquisti", "Purchases"),
            count: sales.length,
            content: (
              <Panel flush>
                {sales.length === 0 ? (
                  <EmptyState icon={IconBag}>{tr("Nessun acquisto registrato.", "No purchases recorded.")}</EmptyState>
                ) : (
                  <div className="crm-scroll">
                  <table className="crm-table">
                    <thead>
                      <tr><th>{tr("Prodotto", "Product")}</th><th className="hidden sm:table-cell">{tr("Pagamento", "Payment")}</th><th>{tr("Data", "Date")}</th><th className="num">{tr("Totale", "Total")}</th></tr>
                    </thead>
                    <tbody>
                      {sales.map((s) => (
                        <tr key={s.id}>
                          <td className="font-semibold [overflow-wrap:anywhere]">{s.qty}× {s.product?.name ?? "—"}</td>
                          <td className="hidden sm:table-cell">{s.method ? PAYMENT_METHOD_LABELS(tr)[s.method] : "—"}</td>
                          <td className="whitespace-nowrap tabular-nums">{fmtDate(s.sold_at)}</td>
                          <td className="num font-semibold">{formatEUR(s.qty * s.unit_price_minor - (s.discount_minor ?? 0))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                )}
              </Panel>
            ),
          },
          {
            key: "mensalidades",
            label: tr("Abbonamenti", "Memberships"),
            count: memberships.length,
            content: (
              <Panel flush>
                {memberships.length === 0 ? (
                  <EmptyState icon={IconWallet} action={<Link href="/app/abbonamenti" className={BTN_GHOST}>{tr("Apri Abbonamenti", "Open Memberships")}</Link>}>
                    {tr("Questo cliente non ha un abbonamento.", "This client has no membership.")}
                  </EmptyState>
                ) : (
                  <>
                    <div className="crm-scroll">
                    <table className="crm-table">
                      <thead>
                        <tr><th>{tr("Piano", "Plan")}</th><th className="num">{tr("Importo", "Amount")}</th><th className="hidden sm:table-cell">{tr("Scadenza", "Due date")}</th><th>{tr("Stato", "Status")}</th></tr>
                      </thead>
                      <tbody>
                        {memberships.map((m) => {
                          const fs = membershipFinancialStatus(m, today);
                          return (
                            <tr key={m.id}>
                              <td>
                                <span className="block font-semibold [overflow-wrap:anywhere]">{m.plan?.name ?? tr("Piano", "Plan")}</span>
                                <span className="block text-[13px] text-[var(--label-2)] sm:hidden">{m.next_due_date && tr(`scade il ${fmtDate(m.next_due_date)}`, `due ${fmtDate(m.next_due_date)}`)}</span>
                              </td>
                              <td className="num">
                                <span className="font-semibold">{formatEUR(m.price_minor)}</span>
                                <span className="text-[13px] text-[var(--label-2)]">{m.period_months ? `/${m.period_months}m` : tr(" una tantum", " one-off")}</span>
                              </td>
                              <td className="hidden tabular-nums sm:table-cell">{m.next_due_date ? fmtDate(m.next_due_date) : "—"}</td>
                              <td><Badge tone={STATUS_TONE[fs]}>{FINANCIAL_STATUS_LABELS(tr)[fs]}</Badge></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                    <p className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--separator)] px-4 py-3 text-[13px] text-[var(--label-2)] sm:px-5">
                      {tr("Ha già pagato", "Has paid")} {formatEUR(totalMensalidades)} {tr("in abbonamenti", "in memberships")}
                      <Link href="/app/abbonamenti" className="font-semibold text-[var(--tint)]">{tr("Gestisci", "Manage")}</Link>
                    </p>
                  </>
                )}
              </Panel>
            ),
          },
          ...(premium
            ? [
                {
                  key: "cashback",
                  label: "Cashback",
                  content: <CashbackWallet customerId={customer.id} balanceMinor={cashbackMinor} />,
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
