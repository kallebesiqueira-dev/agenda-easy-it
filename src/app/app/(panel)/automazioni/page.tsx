import Link from "next/link";
import type { AutomationConfig } from "@/types/database";
import { hasPremium } from "@/lib/billing";
import { formatEUR } from "@/lib/money";
import { IconCrown, IconSettings, IconUsers, IconWallet } from "@/components/icons";
import { TabPanels } from "@/components/panel/client";
import { Avatar, EmptyState, type IconType, Panel } from "@/components/panel/ui";
import { PageHero } from "@/components/page-hero";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AutomationConfigForm } from "./automation-config";
import { whatsappUrl } from "@/lib/phone";
import { getT } from "@/lib/i18n/server";
import { PremiumGate } from "@/components/panel/premium-gate";

function fmtDate(iso: string): string {
  const d = iso.slice(0, 10).split("-");
  return `${d[2]}/${d[1]}`;
}

function waLink(phone: string, msg: string): string {
  return whatsappUrl(phone, msg);
}

export default async function AutomationsPage() {
  const tr = await getT();
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();

  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_tier")
    .eq("business_id", ctx.business.id)
    .maybeSingle();

  if (!hasPremium(ctx.business, sub)) {
    return (
      <div className="space-y-4">
        <PageHero title={tr("Automazioni", "Automations")} subtitle={tr("Avvisi per agire al momento giusto", "Alerts so you act at the right time")} />
        <PremiumGate icon={IconCrown}>
          {tr("Vedi chi non torna e chi ha cashback in scadenza, con il messaggio pronto su WhatsApp.", "See who hasn't come back and who has cashback expiring, with the WhatsApp message ready.")}
        </PremiumGate>
      </div>
    );
  }

  const { data: cfgData } = await supabase
    .from("automation_config")
    .select("*")
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  const cfg = (cfgData as AutomationConfig | null) ?? {
    inactive_enabled: true,
    inactive_days: 60,
    cashback_expiring_enabled: true,
    cashback_expiring_days: 7,
  };

  const now = new Date().getTime();

  // --- Clientes inativos: último concluído há > N dias e sem futuro confirmado.
  const inactiveList: { id: string; name: string; phone: string; lastISO: string }[] = [];
  if (cfg.inactive_enabled) {
    const [{ data: appts }, { data: custs }] = await Promise.all([
      supabase
        .from("appointments")
        .select("customer_id, status, starts_at")
        .eq("business_id", ctx.business.id),
      supabase
        .from("customers")
        .select("id, name, phone")
        .eq("business_id", ctx.business.id),
    ]);
    const cutoff = now - cfg.inactive_days * 86_400_000;
    const nowISO = new Date(now).toISOString();
    const agg = new Map<string, { last: string | null; future: boolean }>();
    for (const a of (appts ?? []) as { customer_id: string; status: string; starts_at: string }[]) {
      const cur = agg.get(a.customer_id) ?? { last: null, future: false };
      if (a.status === "completed" && (!cur.last || a.starts_at > cur.last)) cur.last = a.starts_at;
      if (a.status === "confirmed" && a.starts_at > nowISO) cur.future = true;
      agg.set(a.customer_id, cur);
    }
    const custMap = new Map(
      ((custs ?? []) as { id: string; name: string; phone: string }[]).map((c) => [c.id, c])
    );
    for (const [cid, v] of agg) {
      if (v.last && !v.future && new Date(v.last).getTime() < cutoff) {
        const c = custMap.get(cid);
        if (c) inactiveList.push({ id: cid, name: c.name, phone: c.phone, lastISO: v.last });
      }
    }
    inactiveList.sort((a, b) => a.lastISO.localeCompare(b.lastISO));
  }

  // --- Cashback expirando nos próximos N dias.
  const expiringList: { id: string; name: string; phone: string; minor: number; expISO: string }[] = [];
  if (cfg.cashback_expiring_enabled) {
    const untilISO = new Date(now + cfg.cashback_expiring_days * 86_400_000).toISOString();
    const nowISO = new Date(now).toISOString();
    const { data: credits } = await supabase
      .from("cashback_credits")
      .select("customer_id, remaining_minor, expires_at, customer:customers(name, phone)")
      .eq("business_id", ctx.business.id)
      .gt("remaining_minor", 0)
      .not("expires_at", "is", null)
      .gte("expires_at", nowISO)
      .lte("expires_at", untilISO);
    const byCust = new Map<string, { name: string; phone: string; minor: number; exp: string }>();
    for (const cr of (credits ?? []) as unknown as {
      customer_id: string;
      remaining_minor: number;
      expires_at: string;
      customer: { name: string; phone: string } | null;
    }[]) {
      if (!cr.customer) continue;
      const cur = byCust.get(cr.customer_id);
      if (cur) {
        cur.minor += cr.remaining_minor;
        if (cr.expires_at < cur.exp) cur.exp = cr.expires_at;
      } else {
        byCust.set(cr.customer_id, {
          name: cr.customer.name,
          phone: cr.customer.phone,
          minor: cr.remaining_minor,
          exp: cr.expires_at,
        });
      }
    }
    for (const [id, v] of byCust)
      expiringList.push({ id, name: v.name, phone: v.phone, minor: v.minor, expISO: v.exp });
    expiringList.sort((a, b) => a.expISO.localeCompare(b.expISO));
  }

  return (
    <div className="space-y-4">
      <PageHero title={tr("Automazioni", "Automations")} subtitle={tr("Avvisi per agire al momento giusto", "Alerts so you act at the right time")} />

      <TabPanels
        label={tr("Automazioni", "Automations")}
        tabs={[
          ...(cfg.inactive_enabled
            ? [
                {
                  key: "inativos",
                  label: tr("Clienti che non tornano", "Clients who haven't been back"),
                  icon: <IconUsers size={17} />,
                  count: inactiveList.length,
                  content: (
                    <Signal
                      icon={IconUsers}
                      title={tr(`Non vengono da più di ${cfg.inactive_days} giorni`, `No visit for more than ${cfg.inactive_days} days`)}
                      head={tr("Ultima visita", "Last visit")}
                      empty={tr("Nessuno da recuperare al momento. 🎉", "Nobody to win back right now. 🎉")}
                      rows={inactiveList.map((c) => ({
                        id: c.id,
                        name: c.name,
                        detail: fmtDate(c.lastISO),
                        wa: waLink(c.phone, tr(`Ciao ${c.name}! È da un po' che non ti vediamo 😊 Prenotiamo un appuntamento?`, `Hi ${c.name}! It's been a while 😊 Shall we book you in?`)),
                      }))}
                    />
                  ),
                },
              ]
            : []),
          ...(cfg.cashback_expiring_enabled
            ? [
                {
                  key: "cashback",
                  label: tr("Cashback in scadenza", "Cashback about to expire"),
                  icon: <IconWallet size={17} />,
                  count: expiringList.length,
                  content: (
                    <Signal
                      icon={IconWallet}
                      title={tr(`Scade nei prossimi ${cfg.cashback_expiring_days} giorni`, `Expires in the next ${cfg.cashback_expiring_days} days`)}
                      head={tr("Saldo", "Balance")}
                      empty={tr("Nessun cashback in scadenza. 👍", "No cashback about to expire. 👍")}
                      rows={expiringList.map((c) => ({
                        id: c.id,
                        name: c.name,
                        detail: tr(`${formatEUR(c.minor)} fino al ${fmtDate(c.expISO)}`, `${formatEUR(c.minor)} until ${fmtDate(c.expISO)}`),
                        wa: waLink(c.phone, tr(`Ciao ${c.name}! Hai ${formatEUR(c.minor)} di cashback da usare entro il ${fmtDate(c.expISO)}. Ti aspettiamo!`, `Hi ${c.name}! You have ${formatEUR(c.minor)} in cashback to use by ${fmtDate(c.expISO)}. See you soon!`)),
                      }))}
                    />
                  ),
                },
              ]
            : []),
          {
            key: "configurar",
            label: tr("Configura", "Set up"),
            icon: <IconSettings size={17} />,
            content: (
              <AutomationConfigForm
        config={{
          inactive_enabled: cfg.inactive_enabled,
          inactive_days: cfg.inactive_days,
          cashback_expiring_enabled: cfg.cashback_expiring_enabled,
          cashback_expiring_days: cfg.cashback_expiring_days,
        }}
      />
            ),
          },
        ]}
      />
    </div>
  );
}

async function Signal({
  icon,
  title,
  head,
  empty,
  rows,
}: {
  icon: IconType;
  title: string;
  head: string;
  empty: string;
  rows: { id: string; name: string; detail: string; wa: string }[];
}) {
  const tr = await getT();
  return (
    <Panel flush icon={icon} title={title}>
      {rows.length === 0 ? (
        <EmptyState icon={icon}>{empty}</EmptyState>
      ) : (
        <table className="crm-table">
          <thead>
            <tr><th>{tr("Cliente", "Client")}</th><th>{head}</th><th><span className="sr-only">{tr("Scrivi", "Message")}</span></th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 50).map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/app/clienti/${r.id}`} className="flex min-h-11 min-w-0 items-center gap-3 font-semibold [overflow-wrap:anywhere]">
                    <span className="hidden sm:block"><Avatar name={r.name} /></span>
                    {r.name}
                  </Link>
                </td>
                <td className="tabular-nums">{r.detail}</td>
                <td className="w-24">
                  <a href={r.wa} target="_blank" rel="noopener noreferrer" aria-label={tr(`Scrivi a ${r.name} su WhatsApp`, `Message ${r.name} on WhatsApp`)} className="ui-press inline-flex min-h-10 items-center rounded-full bg-[var(--tint-soft)] px-3.5 text-[13px] font-semibold text-[var(--tint-deep)]">
                    {tr("WhatsApp", "WhatsApp")}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
