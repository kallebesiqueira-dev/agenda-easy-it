"use client";

/**
 * Painel de mensalidades dos clientes (FASE 3). Duas visões:
 *   • "Mensalidades" — contratos ativos, filtros por situação, pagamentos,
 *     cobrança por WhatsApp, suspender/annulla/reativar/trocar plano.
 *   • "Planos"       — modelos de plano que o estabelecimento cria.
 * Nada de preço/valor vem daqui para o servidor: as actions recalculam.
 */

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type {
  MembershipPayment,
  MembershipPlan,
} from "@/types/database";
import { formatEUR, parseEURToMinor } from "@/lib/money";
import {
  FINANCIAL_STATUS_LABELS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  paymentIsOverdue,
  type MembershipFinancialStatus,
} from "@/lib/memberships";
import { IconAlert, IconCheckCircle, IconClock, IconPencil, IconTicket, IconUsers, IconWallet } from "@/components/icons";
import { ErrorNote, FilterTabs, FormActions, type MenuAction, Modal, RowMenu, SearchField, TabPanels } from "@/components/panel/client";
import { Avatar, Badge, BTN_GHOST, EmptyState, Panel, StatGrid, StatTile, type Tone } from "@/components/panel/ui";
import { HeroButton, IconPlus, PageHero } from "@/components/page-hero";
import type { MembershipRow } from "./page";
import {
  deleteMembershipPlan,
  enrollMembership,
  generateMembershipCharge,
  logMembershipMessage,
  membershipAction,
  recordMembershipPayment,
  saveMembershipPlan,
} from "./actions";
import { plural } from "@/lib/plural";
import { whatsappUrl } from "@/lib/phone";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

const every = (months: number, tr: Tr) => (months === 1 ? tr("al mese", "per month") : tr(`ogni ${months} mesi`, `every ${months} months`));

interface Summary {
  activeCount: number;
  mrrContractedMinor: number;
  receivedThisMonthMinor: number;
  pendingMinor: number;
  overdueCount: number;
  dueSoonCount: number;
}

const STATUS_TONE: Record<MembershipFinancialStatus, Tone> = {
  em_dia: "ok",
  a_vencer: "warn",
  atrasado: "bad",
  suspenso: "muted",
  cancelado: "muted",
};

const FILTERS = perLang((tr: Tr): { key: "todos" | MembershipFinancialStatus; label: string }[] => ([
  { key: "todos", label: tr("Tutti", "All") },
  { key: "em_dia", label: tr("In regola", "Up to date") },
  { key: "a_vencer", label: tr("In scadenza", "Due soon") },
  { key: "atrasado", label: tr("In ritardo", "Overdue") },
  { key: "suspenso", label: tr("Sospesi", "Paused") },
  { key: "cancelado", label: tr("Annullati", "Cancelled") },
]));

/** AAAA-MM-DD → DD/MM/AAAA (sem fuso: é data de calendário). */
function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function MembershipsManager({
  plans,
  memberships,
  payments,
  financialStatus,
  today,
  businessWhatsapp,
  summary,
}: {
  plans: MembershipPlan[];
  memberships: MembershipRow[];
  payments: MembershipPayment[];
  financialStatus: Record<string, MembershipFinancialStatus>;
  today: string;
  businessWhatsapp: string | null;
  summary: Summary;
}) {
  const tr = useT();
  const [creating, setCreating] = useState<"cliente" | "plano" | null>(null);
  const [view, setView] = useState("mensalidades");
  const canEnroll = plans.some((p) => p.active);

  return (
    <div className="space-y-4">
      <PageHero
        title={tr("Abbonamenti", "Memberships")}
        subtitle={tr("Piani ricorrenti dei tuoi clienti, rate e incassi", "Your clients' recurring plans, payments due and received")}
        action={
          <div className="flex max-w-[calc(100vw-80px)] flex-wrap gap-2">
            {canEnroll && (
              <HeroButton
                onClick={() => {
                  setView("mensalidades");
                  setCreating("cliente");
                }}
              >
                <IconPlus />
                {tr("Abbona un cliente", "Add a client")}
              </HeroButton>
            )}
            <button
              type="button"
              onClick={() => {
                setView("planos");
                setCreating("plano");
              }}
              className={canEnroll ? BTN_GHOST : "ui-press inline-flex min-h-11 items-center gap-2 rounded-full bg-[#16181a] px-5 text-[15px] font-semibold text-white"}
            >
              <IconPlus size={16} />
              {tr("Nuovo piano", "New plan")}
            </button>
          </div>
        }
      />

      <StatGrid>
        <StatTile icon={IconCheckCircle} tone="ok" label={tr("Abbonamenti attivi", "Active memberships")} value={summary.activeCount} hint={tr(`${formatEUR(summary.mrrContractedMinor)}/mese previsti`, `${formatEUR(summary.mrrContractedMinor)}/month expected`)} />
        <StatTile icon={IconClock} tone="warn" label={tr("Prossime scadenze", "Due soon")} value={summary.dueSoonCount} />
        <StatTile icon={IconAlert} tone={summary.overdueCount > 0 ? "bad" : "muted"} label={tr("Rate in ritardo", "Overdue payments")} value={summary.overdueCount} />
        <StatTile icon={IconWallet} label={tr("Incassato nel mese", "Received this month")} value={formatEUR(summary.receivedThisMonthMinor)} hint={tr(`${formatEUR(summary.pendingMinor)} da incassare`, `${formatEUR(summary.pendingMinor)} outstanding`)} />
      </StatGrid>

      <TabPanels
        label={tr("Abbonamenti e piani", "Memberships and plans")}
        value={view}
        onChange={setView}
        tabs={[
          {
            key: "mensalidades",
            label: tr("Abbonamenti", "Memberships"),
            icon: <IconUsers size={17} />,
            count: memberships.length,
            content: (
              <MembershipsView
                plans={plans}
                memberships={memberships}
                payments={payments}
                financialStatus={financialStatus}
                today={today}
                businessWhatsapp={businessWhatsapp}
                enrolling={creating === "cliente"}
                onCloseEnroll={() => setCreating(null)}
              />
            ),
          },
          {
            key: "planos",
            label: tr("Piani", "Plans"),
            icon: <IconTicket size={17} />,
            count: plans.length,
            content: <PlansView plans={plans} creating={creating === "plano"} onCloseCreate={() => setCreating(null)} />,
          },
        ]}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Visão Mensalidades
// ---------------------------------------------------------------------------

function MembershipsView({
  plans,
  memberships,
  payments,
  financialStatus,
  today,
  businessWhatsapp,
  enrolling,
  onCloseEnroll,
}: {
  plans: MembershipPlan[];
  memberships: MembershipRow[];
  payments: MembershipPayment[];
  financialStatus: Record<string, MembershipFinancialStatus>;
  today: string;
  businessWhatsapp: string | null;
  enrolling: boolean;
  onCloseEnroll: () => void;
}) {
  const tr = useT();
  const router = useRouter();
  const [filter, setFilter] = useState<"todos" | MembershipFinancialStatus>("todos");
  const [query, setQuery] = useState("");
  /** membership em pagamento (modal). */
  const [paying, setPaying] = useState<MembershipRow | null>(null);

  const activePlans = plans.filter((p) => p.active);

  /** Parcela aberta mais antiga de cada contrato (o que cobramos a seguir). */
  const openPaymentByMembership = useMemo(() => {
    const map = new Map<string, MembershipPayment>();
    for (const p of [...payments].sort((a, b) => a.due_date.localeCompare(b.due_date))) {
      if ((p.status === "pending" || p.status === "partial") && !map.has(p.membership_id)) {
        map.set(p.membership_id, p);
      }
    }
    return map;
  }, [payments]);

  /** Histórico completo por contrato (mais recente primeiro). */
  const historyByMembership = useMemo(() => {
    const map = new Map<string, MembershipPayment[]>();
    for (const p of payments) {
      const list = map.get(p.membership_id);
      if (list) list.push(p);
      else map.set(p.membership_id, [p]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.due_date.localeCompare(a.due_date));
    }
    return map;
  }, [payments]);

  const filtered = memberships.filter((m) => {
    const fs = financialStatus[m.id];
    if (filter !== "todos" && fs !== filter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const hay = `${m.customer?.name ?? ""} ${m.customer?.phone ?? ""} ${m.plan?.name ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-3">
      {enrolling && (
        <Modal title={tr("Abbona un cliente a un piano", "Add a client to a plan")} onClose={onCloseEnroll}>
          <EnrollForm
            plans={activePlans}
            today={today}
            onDone={() => {
              onCloseEnroll();
              router.refresh();
            }}
            onCancel={onCloseEnroll}
          />
        </Modal>
      )}

      {paying && (
        <Modal
          title={openPaymentByMembership.has(paying.id) ? tr("Registra pagamento", "Record payment") : tr("Crea rata", "Create payment")}
          subtitle={`${paying.customer?.name ?? tr("Cliente", "Client")} · ${paying.plan?.name ?? tr("Piano", "Plan")}`}
          onClose={() => setPaying(null)}
        >
          <PaymentForm
            membership={paying}
            openPayment={openPaymentByMembership.get(paying.id) ?? null}
            onDone={() => {
              setPaying(null);
              router.refresh();
            }}
            onCancel={() => setPaying(null)}
          />
        </Modal>
      )}

      {memberships.length === 0 ? (
        <Panel>
          <EmptyState icon={IconWallet}>
            {activePlans.length === 0
              ? tr("Crea prima un piano (es. “Piano mensile, 4 tagli”) e poi abbona i tuoi clienti.", "Create a plan first (e.g. “Monthly plan, 4 cuts”), then add your clients.")
              : tr("Ancora nessun cliente abbonato. Tocca “Abbona un cliente” per iniziare.", "No client memberships yet. Tap “Add a client” to start.")}
          </EmptyState>
        </Panel>
      ) : (
        <>
          <SearchField value={query} onChange={setQuery} placeholder={tr("Cerca per nome, telefono o piano…", "Search by name, phone or plan…")} />
          <FilterTabs
            label={tr("Filtra per stato", "Filter by status")}
            value={filter}
            onChange={setFilter}
            items={FILTERS(tr).map((f) => ({
              ...f,
              count: f.key === "todos" ? memberships.length : memberships.filter((m) => financialStatus[m.id] === f.key).length,
            }))}
          />
          <Panel flush>
            {filtered.length === 0 ? (
              <EmptyState icon={IconWallet}>{tr("Nessun abbonamento con questo stato.", "No memberships with this status.")}</EmptyState>
            ) : (
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>{tr("Cliente", "Client")}</th>
                    <th className="hidden md:table-cell">{tr("Piano", "Plan")}</th>
                    <th className="num hidden sm:table-cell">{tr("Importo", "Amount")}</th>
                    <th className="hidden sm:table-cell">{tr("Scadenza", "Due date")}</th>
                    <th>{tr("Stato", "Status")}</th>
                    <th><span className="sr-only">{tr("Azioni", "Actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => (
                    <MembershipItem
                      key={m.id}
                      m={m}
                      fs={financialStatus[m.id]}
                      openPayment={openPaymentByMembership.get(m.id) ?? null}
                      history={historyByMembership.get(m.id) ?? []}
                      today={today}
                      businessWhatsapp={businessWhatsapp}
                      onPay={() => setPaying(m)}
                      onChanged={() => router.refresh()}
                    />
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

function MembershipItem({
  m,
  fs,
  openPayment,
  history,
  today,
  businessWhatsapp,
  onPay,
  onChanged,
}: {
  m: MembershipRow;
  fs: MembershipFinancialStatus;
  openPayment: MembershipPayment | null;
  history: MembershipPayment[];
  today: string;
  businessWhatsapp: string | null;
  onPay: () => void;
  onChanged: () => void;
}) {
  const tr = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  function act(action: "suspend" | "reactivate" | "cancel" | "renew") {
    setError(null);
    startTransition(async () => {
      const r = await membershipAction({ membership_id: m.id, action, new_plan_id: null });
      if (r.error) setError(r.error);
      else onChanged();
    });
  }

  function chargeWhatsApp() {
    if (!m.customer?.phone) return;
    const msg = tr(`Ciao ${m.customer.name}! La rata del tuo abbonamento ${m.plan?.name ?? "plano"}, di ${formatEUR(m.price_minor)}, ${m.next_due_date ? tr(`scade il ${fmtDate(m.next_due_date)}`, `is due on ${fmtDate(m.next_due_date)}`) : tr("è da saldare", "is outstanding")}. Per qualsiasi domanda scrivimi pure. 🙂`, `Hi ${m.customer.name}! Your ${m.plan?.name ?? "plano"} membership payment of ${formatEUR(m.price_minor)} ${m.next_due_date ? tr(`scade il ${fmtDate(m.next_due_date)}`, `is due on ${fmtDate(m.next_due_date)}`) : tr("è da saldare", "is outstanding")}. Any questions, just message me. 🙂`);
    window.open(
      whatsappUrl(m.customer.phone, msg),
      "_blank"
    );
    // Registra a comunicação (6.5) sem bloquear a abertura do WhatsApp.
    void logMembershipMessage({ membership_id: m.id, channel: "whatsapp", body: msg });
  }

  const canceled = m.status === "canceled";

  const period = m.period_months ? `/${m.period_months === 1 ? tr("mese", "month") : `${m.period_months}m`}` : tr(" una tantum", " one-off");
  const actions: MenuAction[] = [
    ...(canceled
      ? [{ label: tr("Rinnova", "Renew"), onSelect: () => act("renew") }]
      : [{ label: openPayment ? tr("Registra pagamento", "Record payment") : tr("Crea rata", "Create payment"), onSelect: onPay }]),
    ...(!canceled && m.customer?.phone && businessWhatsapp ? [{ label: tr("Sollecita su WhatsApp", "Remind on WhatsApp"), onSelect: chargeWhatsApp }] : []),
    ...(history.length > 0 ? [{ label: tr(`Storico (${history.length})`, `History (${history.length})`), onSelect: () => setShowHistory(true) }] : []),
    { label: tr("Scheda cliente", "Client record"), href: `/app/clienti/${m.customer_id}` },
    ...(m.status === "active" ? [{ label: tr("Sospendi", "Pause"), onSelect: () => act("suspend") }] : []),
    ...(m.status === "suspended" ? [{ label: tr("Riattiva", "Resume"), onSelect: () => act("reactivate") }] : []),
    ...(!canceled ? [{ label: tr("Annulla abbonamento", "Cancel membership"), onSelect: () => act("cancel"), danger: true }] : []),
  ];

  return (
    <tr aria-busy={pending} className={canceled || pending ? "opacity-60" : ""}>
      <td>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={m.customer?.name ?? tr("Cliente", "Client")} />
          <div className="min-w-0">
            <span className="block font-semibold [overflow-wrap:anywhere]">{m.customer?.name ?? tr("Cliente", "Client")}</span>
            <span className="hidden text-[13px] text-[var(--label-2)] md:block">{m.customer?.phone}</span>
            <span className="block text-[13px] text-[var(--label-2)] md:hidden">{m.plan?.name ?? tr("Piano", "Plan")}</span>
            <span className="block text-[13px] text-[var(--label-2)] sm:hidden">
              {formatEUR(m.price_minor)} · {fmtDate(m.next_due_date)}
            </span>
            {error && <span role="alert" className="block text-[13px] text-[var(--bad)]">{error}</span>}
          </div>
        </div>
      </td>
      <td className="hidden md:table-cell">{m.plan?.name ?? tr("Piano", "Plan")}</td>
      <td className="num hidden sm:table-cell">
        <span className="font-semibold">{formatEUR(m.price_minor)}</span>
        <span className="text-[13px] text-[var(--label-2)]">{period}</span>
      </td>
      <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">{fmtDate(m.next_due_date)}</td>
      <td><Badge tone={STATUS_TONE[fs]}>{FINANCIAL_STATUS_LABELS(tr)[fs]}</Badge></td>
      <td className="w-14">
        <RowMenu label={tr(`Azioni per ${m.customer?.name ?? "cliente"}`, `Actions for ${m.customer?.name ?? "cliente"}`)} actions={actions} />
        {showHistory && (
          <Modal title={tr("Storico pagamenti", "Payment history")} subtitle={`${m.customer?.name ?? tr("Cliente", "Client")} · ${m.plan?.name ?? tr("Piano", "Plan")}`} onClose={() => setShowHistory(false)}>
            <ul className="divide-y divide-[var(--separator)]">
              {history.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span>
                    <span className="block font-semibold">{formatEUR(p.amount_due_minor)}</span>
                    <span className="block text-[13px] text-[var(--label-2)]">
                      {tr("scade il", "due")} {fmtDate(p.due_date)}
                      {p.method && ` · ${PAYMENT_METHOD_LABELS(tr)[p.method]}`}
                    </span>
                  </span>
                  <span className="text-right">
                    <Badge tone={paymentStatusTone(p, today)}>{paymentStatusLabel(p, today, tr)}</Badge>
                    {p.paid_at && <span className="mt-1 block text-[12px] text-[var(--label-2)]">{fmtDate(p.paid_at.slice(0, 10))}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Modal>
        )}
      </td>
    </tr>
  );
}

function paymentStatusLabel(p: MembershipPayment, today: string, tr: Tr): string {
  if (p.status === "paid") return tr("Pagato", "Paid");
  if (p.status === "partial") return tr("Parziale", "Partial");
  if (p.status === "canceled") return tr("Annullato", "Cancelled");
  return paymentIsOverdue(p, today) ? tr("In ritardo", "Overdue") : tr("Da pagare", "Pending");
}

function paymentStatusTone(p: MembershipPayment, today: string): Tone {
  if (p.status === "paid") return "ok";
  if (p.status === "partial") return "warn";
  return p.status !== "canceled" && paymentIsOverdue(p, today) ? "bad" : "muted";
}

function EnrollForm({
  plans,
  today,
  onDone,
  onCancel,
}: {
  plans: MembershipPlan[];
  today: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const tr = useT();
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [startedAt, setStartedAt] = useState(today);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const plan = plans.find((p) => p.id === planId);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await enrollMembership({
        plan_id: planId,
        customer_name: name.trim(),
        customer_phone: phone,
        started_at: startedAt,
        notes: notes.trim() || null,
      });
      if (r.error) setError(r.error);
      else onDone();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Piano", "Plan")}</span>
        <select
          value={planId}
          onChange={(e) => setPlanId(e.target.value)}
          className="w-full"
          required
        >
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {formatEUR(p.price_minor)}
              {p.period_months ? `/${p.period_months}m` : tr(" (una tantum)", " (one-off)")}
            </option>
          ))}
        </select>
        {plan && (
          <span className="mt-1 block text-xs text-[var(--label-3)]">
            {formatEUR(plan.price_minor)}
            {plan.period_months ? ` ${every(plan.period_months, tr)}` : tr(" (una tantum)", " (one-off)")}
            {plan.included_services ? ` · ${plural(plan.included_services, tr("servizio incluso", "service included"), tr("servizi inclusi", "services included"))}` : ""}
          </span>
        )}
      </label>

      <div className="flex flex-wrap gap-3">
        <label className="block min-w-40 flex-1">
          <span className="mb-1 block text-sm font-medium">{tr("Nome del cliente", "Client name")}</span>
          <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
        </label>
        <label className="block min-w-40 flex-1">
          <span className="mb-1 block text-sm font-medium">{tr("WhatsApp", "WhatsApp")}</span>
          <input
            required
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full"
            placeholder={tr("333 123 4567", "+39 333 123 4567")}
          />
        </label>
        <label className="block min-w-40 flex-1">
          <span className="mb-1 block text-sm font-medium">{tr("Inizio", "Start")}</span>
          <input type="date" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} className="w-full" required />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Note (facoltative)", "Notes (optional)")}</span>
        <textarea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full" />
      </label>

      <ErrorNote>{error}</ErrorNote>
      <FormActions pending={pending} submitLabel={tr("Abbona", "Add")} onCancel={onCancel} />
    </form>
  );
}

function PaymentForm({
  membership,
  openPayment,
  onDone,
  onCancel,
}: {
  membership: MembershipRow;
  openPayment: MembershipPayment | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const tr = useT();
  const [amount, setAmount] = useState(
    openPayment
      ? ((openPayment.amount_due_minor - openPayment.amount_paid_minor) / 100)
          .toFixed(2)
          .replace(".", ",")
      : (membership.price_minor / 100).toFixed(2).replace(".", ",")
  );
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>("contanti");
  const [ref, setRef] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      // Sem parcela aberta: gera uma cobrança e pede para registrar de novo.
      if (!openPayment) {
        const g = await generateMembershipCharge(membership.id);
        if (g.error) return setError(g.error);
        onDone();
        return;
      }
      const minor = parseEURToMinor(amount);
      if (minor === null || minor <= 0) return setError(tr("Importo non valido. Es.: 99,90", "Invalid amount. E.g. 99,90"));
      const r = await recordMembershipPayment({
        payment_id: openPayment.id,
        amount_paid_minor: minor,
        method,
        transaction_ref: ref.trim() || null,
        notes: notes.trim() || null,
      });
      if (r.error) setError(r.error);
      else onDone();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {!openPayment ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {tr("Nessuna rata aperta. Tocca “Crea rata” per la prossima di", "No open payment. Tap “Create payment” for the next one of")} {formatEUR(membership.price_minor)}.
        </p>
      ) : (
        <>
          <p className="text-xs text-[var(--label-3)]">
            {tr("Scadenza", "Due date")} {fmtDate(openPayment.due_date)} {tr("· dovuto", "· due")}{" "}
            {formatEUR(openPayment.amount_due_minor)}
            {openPayment.amount_paid_minor > 0 &&
              tr(` · già ricevuto ${formatEUR(openPayment.amount_paid_minor)}`, ` · ${formatEUR(openPayment.amount_paid_minor)} already received`)}
          </p>

          <div className="flex flex-wrap gap-3">
            <label className="block min-w-32 flex-1">
              <span className="mb-1 block text-sm font-medium">{tr("Importo ricevuto (€)", "Amount received (€)")}</span>
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full" required />
            </label>
            <label className="block min-w-32 flex-1">
              <span className="mb-1 block text-sm font-medium">{tr("Metodo", "Method")}</span>
              <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="w-full">
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {PAYMENT_METHOD_LABELS(tr)[pm]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium">{tr("Riferimento (facoltativo)", "Reference (optional)")}</span>
            <input maxLength={120} value={ref} onChange={(e) => setRef(e.target.value)} className="w-full" placeholder={tr("ID transazione, ricevuta…", "Transaction ID, receipt…")} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{tr("Note (facoltative)", "Notes (optional)")}</span>
            <input maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full" />
          </label>
        </>
      )}

      <ErrorNote>{error}</ErrorNote>
      <FormActions pending={pending} submitLabel={openPayment ? tr("Registra", "Record") : tr("Crea rata", "Create payment")} onCancel={onCancel} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Visão Planos de mensalidade
// ---------------------------------------------------------------------------

interface PlanDraft {
  name: string;
  description: string;
  price: string;
  period_months: string; // "" = avulso
  included_services: string; // "" = ilimitado
  benefitsText: string;
  usage_rules: string;
  default_duration_months: string; // "" = contínuo
  auto_renew: boolean;
}

const EMPTY_PLAN: PlanDraft = {
  name: "",
  description: "",
  price: "",
  period_months: "1",
  included_services: "",
  benefitsText: "",
  usage_rules: "",
  default_duration_months: "",
  auto_renew: true,
};

function PlansView({
  plans,
  creating,
  onCloseCreate,
}: {
  plans: MembershipPlan[];
  creating: boolean;
  onCloseCreate: () => void;
}) {
  const tr = useT();
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const current = plans.find((p) => p.id === editing) ?? null;
  const close = () => {
    setEditing(null);
    onCloseCreate();
  };

  return (
    <>
      {(creating || current) && (
        <Modal title={current ? tr("Modifica piano", "Edit plan") : tr("Nuovo piano di abbonamento", "New membership plan")} onClose={close}>
          <MembershipPlanForm
            key={current?.id ?? "new"}
            plan={current}
            onDone={() => {
              close();
              router.refresh();
            }}
            onCancel={close}
          />
        </Modal>
      )}

      <Panel flush>
        {plans.length === 0 ? (
          <EmptyState icon={IconTicket}>{tr("Ancora nessun piano di abbonamento. Crea il primo (es. “Piano mensile, 4 tagli”).", "No membership plans yet. Create the first one (e.g. “Monthly plan, 4 cuts”).")}</EmptyState>
        ) : (
          <table className="crm-table">
            <thead>
              <tr>
                <th>{tr("Piano", "Plan")}</th>
                <th className="num">{tr("Importo", "Amount")}</th>
                <th className="hidden sm:table-cell">{tr("Frequenza", "Billing")}</th>
                <th className="hidden sm:table-cell">{tr("Servizi inclusi", "Services included")}</th>
                <th className="hidden sm:table-cell">{tr("Stato", "Status")}</th>
                <th><span className="sr-only">{tr("Modifica", "Edit")}</span></th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td>
                    <button type="button" onClick={() => setEditing(p.id)} className="text-left">
                      <span className="block font-semibold [overflow-wrap:anywhere]">{p.name}</span>
                      <span className="block text-[13px] text-[var(--label-2)] sm:hidden">
                        {p.period_months ? every(p.period_months, tr) : tr("una tantum", "one-off")}
                        {!p.active && tr(" · non attivo", " · inactive")}
                      </span>
                    </button>
                  </td>
                  <td className="num font-semibold">{formatEUR(p.price_minor)}</td>
                  <td className="hidden sm:table-cell">{p.period_months ? every(p.period_months, tr).replace(/^./, (c) => c.toUpperCase()) : tr("Una tantum", "One-off")}</td>
                  <td className="hidden sm:table-cell">{p.included_services ?? tr("Illimitati", "Unlimited")}</td>
                  <td className="hidden sm:table-cell">{p.active ? <Badge tone="ok">{tr("Attivo", "Active")}</Badge> : <Badge>{tr("Non attivo", "Inactive")}</Badge>}</td>
                  <td className="w-14">
                    <button type="button" onClick={() => setEditing(p.id)} aria-label={tr(`Modifica ${p.name}`, `Edit ${p.name}`)} className="ui-press grid size-10 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--fill)]">
                      <IconPencil size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}

function MembershipPlanForm({
  plan,
  onDone,
  onCancel,
}: {
  plan: MembershipPlan | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const tr = useT();
  const [draft, setDraft] = useState<PlanDraft>(
    plan
      ? {
          name: plan.name,
          description: plan.description ?? "",
          price: (plan.price_minor / 100).toFixed(2).replace(".", ","),
          period_months: plan.period_months ? String(plan.period_months) : "",
          included_services: plan.included_services ? String(plan.included_services) : "",
          benefitsText: plan.benefits.join("\n"),
          usage_rules: plan.usage_rules ?? "",
          default_duration_months: plan.default_duration_months
            ? String(plan.default_duration_months)
            : "",
          auto_renew: plan.auto_renew,
        }
      : EMPTY_PLAN
  );
  const [active, setActive] = useState(plan?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  const intOrNull = (s: string) => {
    const t = s.trim();
    if (t === "") return null;
    const n = Number(t);
    return Number.isInteger(n) && n > 0 ? n : NaN;
  };

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const price = parseEURToMinor(draft.price);
    if (price === null || price <= 0) return setError(tr("Prezzo non valido. Es.: 99,90", "Invalid price. E.g. 99,90"));

    const period = intOrNull(draft.period_months);
    const included = intOrNull(draft.included_services);
    const duration = intOrNull(draft.default_duration_months);
    if ([period, included, duration].some((v) => Number.isNaN(v))) {
      return setError(tr("Controlla i campi numerici.", "Check the number fields."));
    }

    const benefits = draft.benefitsText
      .split("\n")
      .map((b) => b.trim())
      .filter(Boolean);

    startTransition(async () => {
      const r = await saveMembershipPlan({
        id: plan?.id,
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        price_minor: price,
        period_months: period,
        included_services: included,
        benefits,
        usage_rules: draft.usage_rules.trim() || null,
        default_duration_months: duration,
        auto_renew: draft.auto_renew,
        active,
        sort_order: plan?.sort_order ?? 0,
      });
      if (r.error) setError(r.error);
      else onDone();
    });
  }

  function onDelete() {
    if (!plan) return;
    startTransition(async () => {
      const r = await deleteMembershipPlan(plan.id);
      if (r.error) setError(r.error);
      else onDone();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Nome", "Name")}</span>
        <input required maxLength={80} value={draft.name} onChange={(e) => set("name", e.target.value)} className="w-full" placeholder={tr("Piano mensile", "Monthly plan")} />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Descrizione (facoltativa)", "Description (optional)")}</span>
        <textarea rows={2} maxLength={800} value={draft.description} onChange={(e) => set("description", e.target.value)} className="w-full" />
      </label>

      <div className="flex flex-wrap gap-3">
        <label className="block min-w-28 flex-1">
          <span className="mb-1 block text-sm font-medium">{tr("Prezzo (€)", "Price (€)")}</span>
          <input inputMode="decimal" value={draft.price} onChange={(e) => set("price", e.target.value)} className="w-full" placeholder="99,90" required />
        </label>
        <label className="block min-w-28 flex-1">
          <span className="mb-1 block text-sm font-medium">
            {tr("Ogni (mesi)", "Every (months)")} <span className="font-normal text-zinc-400">{tr("— vuoto = una tantum", "— blank = one-off")}</span>
          </span>
          <input inputMode="numeric" value={draft.period_months} onChange={(e) => set("period_months", e.target.value)} className="w-full" placeholder="1" />
        </label>
        <label className="block min-w-28 flex-1">
          <span className="mb-1 block text-sm font-medium">
            {tr("Servizi inclusi", "Services included")} <span className="font-normal text-zinc-400">{tr("— vuoto = illimitati", "— blank = unlimited")}</span>
          </span>
          <input inputMode="numeric" value={draft.included_services} onChange={(e) => set("included_services", e.target.value)} className="w-full" placeholder="4" />
        </label>
        <label className="block min-w-28 flex-1">
          <span className="mb-1 block text-sm font-medium">
            {tr("Durata (mesi)", "Length (months)")} <span className="font-normal text-zinc-400">{tr("— vuoto = continuo", "— blank = ongoing")}</span>
          </span>
          <input inputMode="numeric" value={draft.default_duration_months} onChange={(e) => set("default_duration_months", e.target.value)} className="w-full" placeholder="12" />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          {tr("Vantaggi", "Benefits")} <span className="font-normal text-zinc-400">{tr("— uno per riga", "— one per line")}</span>
        </span>
        <textarea rows={3} value={draft.benefitsText} onChange={(e) => set("benefitsText", e.target.value)} className="w-full" placeholder={tr("Prenotazione prioritaria\nSconto sui prodotti", "Priority booking\nDiscount on products")} />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Regole di utilizzo (facoltative)", "Terms of use (optional)")}</span>
        <textarea rows={2} maxLength={800} value={draft.usage_rules} onChange={(e) => set("usage_rules", e.target.value)} className="w-full" placeholder={tr("I servizi non usati non passano al mese dopo.", "Unused services don't roll over.")} />
      </label>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.auto_renew} onChange={(e) => set("auto_renew", e.target.checked)} />
          {tr("Rinnovo automatico", "Automatic renewal")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          {tr("Attivo", "Active")}
        </label>
      </div>

      <ErrorNote>{error}</ErrorNote>
      <FormActions pending={pending} onCancel={onCancel} onDelete={plan ? onDelete : undefined} />
    </form>
  );
}
