import Link from "next/link";
import { SearchIcon } from "@/components/panel/client";
import { Avatar, Badge, BTN_GHOST, EmptyState, Panel, TabLinks } from "@/components/panel/ui";
import { IconChevronLeft, IconChevronRight, IconDownload, IconUpload, IconUsers } from "@/components/icons";
import { PageHero } from "@/components/page-hero";
import { hasPremium } from "@/lib/billing";
import { customerStats, type CustomerStats, INACTIVE_DAYS } from "@/lib/customer-stats";
import { formatEUR } from "@/lib/money";
import { requireManager } from "@/lib/panel/guards";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { VIP_LABELS } from "@/lib/vip";
import type { VipConfig } from "@/types/database";
import { NewClient } from "./new-client";
import { plural } from "@/lib/plural";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

interface Props {
  searchParams: Promise<{ q?: string; f?: string; p?: string }>;
}

const PER_PAGE = 30;
const FILTERS = perLang((tr: Tr) => ([
  { key: "todos", label: tr("Tutti", "All"), test: () => true },
  { key: "ativos", label: tr("Attivi", "Active"), test: (s: CustomerStats) => s.status === "ativo" },
  { key: "mensalistas", label: tr("Abbonati", "Members"), test: (s: CustomerStats) => s.member },
  { key: "vip", label: "VIP", test: (s: CustomerStats) => s.vip !== null && s.vip !== "bronzo" },
  { key: "inativos", label: tr("Inattivi", "Inactive"), test: (s: CustomerStats) => s.status === "inativo" },
  { key: "novos", label: tr("Mai venuti", "Not yet visited"), test: (s: CustomerStats) => s.status === "novo" },
]));

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

async function StatusBadge({ s }: { s: CustomerStats }) {
  const tr = await getT();
  if (s.vip && s.vip !== "bronzo") return <Badge tone="tint">{tr("VIP", "VIP")} {VIP_LABELS(tr)[s.vip]}</Badge>;
  if (s.member) return <Badge tone="info">{tr("Abbonato", "Member")}</Badge>;
  if (s.status === "ativo") return <Badge tone="ok">{tr("Attivo", "Active")}</Badge>;
  if (s.status === "inativo") return <Badge>{tr("Non attivo", "Inactive")}</Badge>;
  return <Badge tone="warn">{tr("Nuovo", "New")}</Badge>;
}

export default async function ClientsPage({ searchParams }: Props) {
  const tr = await getT();
  const ctx = await requireManager();
  const { business } = ctx;
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const filter = FILTERS(tr).find((f) => f.key === sp.f) ?? FILTERS(tr)[0];
  const supabase = await createSupabaseServerClient();
  const all = <T,>(table: string, columns: string) =>
    fetchAll<T>((from, to) =>
      supabase.from(table).select(columns).eq("business_id", business.id).order("id").range(from, to)
    );

  const [customers, appointments, sales, memberships, payments, { data: sub }, { data: vipData }] = await Promise.all([
    all<{ id: string; name: string; phone: string }>("customers", "id, name, phone"),
    all<Parameters<typeof customerStats>[0]["appointments"][number]>("appointments", "id, customer_id, status, starts_at, service_price_minor"),
    all<Parameters<typeof customerStats>[0]["sales"][number]>("product_sales", "id, customer_id, qty, unit_price_minor, discount_minor, sold_at"),
    all<{ id: string; customer_id: string; status: string }>("client_memberships", "id, customer_id, status"),
    all<{ membership_id: string; amount_paid_minor: number; paid_at: string | null }>("membership_payments", "id, membership_id, amount_paid_minor, paid_at"),
    supabase.from("subscriptions").select("plan_tier").eq("business_id", business.id).maybeSingle(),
    supabase.from("vip_config").select("*").eq("business_id", business.id).maybeSingle(),
  ]);

  const vip = vipData as VipConfig | null;
  const usesVip = !!vip?.enabled && hasPremium(business, sub);
  const stats = customerStats({
    customerIds: customers.map((c) => c.id),
    appointments,
    sales,
    memberships,
    payments: payments.filter((p) => p.paid_at),
    vip: usesVip ? vip : null,
    now: new Date().getTime(),
  });

  // Busca por nome (sem ligar para acento) ou telefone.
  const words = plain(q);
  const digits = q.replace(/\D/g, "");
  const found = customers
    .filter((c) => !q || plain(c.name).includes(words) || (digits.length > 0 && c.phone.includes(digits)))
    .sort((a, b) => a.name.localeCompare(b.name, tr.locale));
  const matching = found.filter((c) => filter.test(stats.get(c.id)!));
  const pages = Math.max(1, Math.ceil(matching.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.p) || 1));
  const visible = matching.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const href = (over: { f?: string; p?: number }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const f = over.f ?? filter.key;
    if (f !== "todos") params.set("f", f);
    if (over.p && over.p > 1) params.set("p", String(over.p));
    const text = params.toString();
    return `/app/clienti${text ? `?${text}` : ""}`;
  };
  const dateFmt = new Intl.DateTimeFormat(tr.locale, { timeZone: business.timezone });

  return (
    <div className="space-y-4">
      <PageHero
        title={tr("Clienti", "Clients")}
        subtitle={tr("Visite, acquisti e abbonamenti di ogni cliente", "Every client's visits, purchases and memberships")}
        action={
          <div className="flex max-w-[calc(100vw-80px)] flex-wrap gap-2">
            <NewClient />
            <Link href="/app/clienti/importa" className={BTN_GHOST}>
              <IconUpload size={18} />
              {tr("Importa", "Import")}
            </Link>
            {customers.length > 0 && (
              <a href="/api/app/clienti" download className={BTN_GHOST}>
                <IconDownload size={18} />
                {tr("Esporta", "Export")}
              </a>
            )}
          </div>
        }
      />

      {customers.length === 0 ? (
        <Panel>
          <EmptyState icon={IconUsers}>{tr("Ancora nessun cliente. Compaiono qui quando prenotano, oppure importa la tua lista.", "No clients yet. They show up here as they book, or import your list.")}</EmptyState>
        </Panel>
      ) : (
        <>
          <form className="relative" role="search">
            <SearchIcon />
            {filter.key !== "todos" && <input type="hidden" name="f" value={filter.key} />}
            <input type="search" name="q" defaultValue={q} aria-label={tr("Cerca cliente", "Search client")} placeholder={tr("Cerca per nome o telefono…", "Search by name or phone…")} className="w-full rounded-full! pr-4 pl-11" />
          </form>
          <TabLinks
            label={tr("Filtra clienti", "Filter clients")}
            items={FILTERS(tr).filter((f) => f.key !== "vip" || usesVip).map((f) => ({
              key: f.key,
              label: `${f.label} (${found.filter((c) => f.test(stats.get(c.id)!)).length})`,
              href: href({ f: f.key }),
              active: f.key === filter.key,
            }))}
          />

          <Panel flush>
            {visible.length === 0 ? (
              <EmptyState icon={IconUsers}>{tr("Nessun cliente trovato.", "No clients found.")}</EmptyState>
            ) : (
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>{tr("Cliente", "Client")}</th>
                    <th>{tr("Situazione", "Status")}</th>
                    <th className="hidden sm:table-cell">{tr("Ultima visita", "Last visit")}</th>
                    <th className="num hidden sm:table-cell">{tr("Totale speso", "Total spent")}</th>
                    <th className="hidden sm:table-cell"><span className="sr-only">{tr("Apri", "Open")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((c) => {
                    const s = stats.get(c.id)!;
                    const last = s.lastVisit ? dateFmt.format(new Date(s.lastVisit)) : "—";
                    return (
                      <tr key={c.id}>
                        <td>
                          <Link href={`/app/clienti/${c.id}`} className="flex min-w-0 items-center gap-3">
                            <Avatar name={c.name} />
                            <span className="min-w-0">
                              <span className="block font-semibold [overflow-wrap:anywhere]">{c.name}</span>
                              <span className="block text-[13px] text-[var(--label-2)]">{c.phone}</span>
                              <span className="block text-[13px] text-[var(--label-2)] sm:hidden">
                                {s.lastVisit ? `${last} · ${formatEUR(s.spentMinor)}` : tr("Nessuna visita", "No visits")}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td><StatusBadge s={s} /></td>
                        <td className="hidden tabular-nums sm:table-cell">{last}</td>
                        <td className="num hidden font-semibold sm:table-cell">{formatEUR(s.spentMinor)}</td>
                        <td className="hidden w-14 sm:table-cell">
                          <Link href={`/app/clienti/${c.id}`} aria-label={tr(`Apri la scheda di ${c.name}`, `Open ${c.name}'s record`)} className="grid size-10 place-items-center rounded-full text-[var(--label-2)] hover:bg-[var(--fill)]">
                            <IconChevronRight size={18} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--separator)] px-4 py-3 text-[13px] text-[var(--label-2)] sm:px-5">
              <span>
                {plural(matching.length, tr("cliente", "client"), tr("clienti", "clients"))} {tr("· inattivo = non viene da", "· inactive = no visit for")} {INACTIVE_DAYS} {tr("giorni", "days")}
              </span>
              {pages > 1 && (
                <nav aria-label={tr("Pagine", "Pages")} className="flex items-center gap-1">
                  {page > 1 && (
                    <Link href={href({ p: page - 1 })} aria-label={tr("Pagina precedente", "Previous page")} className="grid size-10 place-items-center rounded-full hover:bg-[var(--fill)]"><IconChevronLeft size={18} /></Link>
                  )}
                  <span className="tabular-nums">{page} {tr("di", "of")} {pages}</span>
                  {page < pages && (
                    <Link href={href({ p: page + 1 })} aria-label={tr("Pagina successiva", "Next page")} className="grid size-10 place-items-center rounded-full hover:bg-[var(--fill)]"><IconChevronRight size={18} /></Link>
                  )}
                </nav>
              )}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
