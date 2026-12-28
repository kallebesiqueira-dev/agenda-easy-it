import Link from "next/link";
import type { CashbackConfig, CashbackCredit, VipConfig } from "@/types/database";
import { hasPremium } from "@/lib/billing";
import { liveBalanceMinor } from "@/lib/cashback";
import { formatEUR } from "@/lib/money";
import { IconCheckCircle, IconCrown, IconHelp, IconSparkle, IconWallet } from "@/components/icons";
import { TabPanels } from "@/components/panel/client";
import { Panel, StatGrid, StatTile } from "@/components/panel/ui";
import { PageHero } from "@/components/page-hero";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RewardsManager } from "./rewards-manager";
import { VipManager } from "./vip-manager";
import { getT } from "@/lib/i18n/server";
import { PremiumGate } from "@/components/panel/premium-gate";

export default async function RewardsPage() {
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
        <PageHero title="Easy Rewards" subtitle={tr("Cashback e clienti VIP", "Cashback and VIP clients")} />
        <PremiumGate icon={IconCrown}>
          {tr("Easy Rewards (cashback), clienti VIP e automazioni fanno parte del Premium. Passa al Premium per attivarli.", "Easy Rewards (cashback), VIP clients and automations are part of Premium. Upgrade to turn them on.")}
        </PremiumGate>
      </div>
    );
  }

  const [
    { data: cfgData },
    { data: creditsData },
    { data: redData },
    { data: vipData },
  ] = await Promise.all([
    supabase
      .from("cashback_config")
      .select("*")
      .eq("business_id", ctx.business.id)
      .maybeSingle(),
    supabase
      .from("cashback_credits")
      .select("amount_minor, remaining_minor, expires_at")
      .eq("business_id", ctx.business.id),
    supabase
      .from("cashback_redemptions")
      .select("amount_minor")
      .eq("business_id", ctx.business.id),
    supabase
      .from("vip_config")
      .select("*")
      .eq("business_id", ctx.business.id)
      .maybeSingle(),
  ]);

  const config = cfgData as CashbackConfig | null;
  const vip = vipData as VipConfig | null;
  const credits = (creditsData ?? []) as Pick<
    CashbackCredit,
    "amount_minor" | "remaining_minor" | "expires_at"
  >[];
  const redemptions = (redData ?? []) as { amount_minor: number }[];

  const totalConcedido = credits.reduce((s, c) => s + c.amount_minor, 0);
  const totalResgatado = redemptions.reduce((s, r) => s + r.amount_minor, 0);
  const saldoEmAberto = liveBalanceMinor(credits);

  return (
    <div className="space-y-4">
      <PageHero title="Easy Rewards" subtitle={tr("Cashback e clienti VIP per chi torna sempre", "Cashback and VIP clients for those who keep coming back")} />

      <StatGrid>
        <StatTile icon={IconSparkle} label={tr("Cashback assegnato", "Cashback given")} value={formatEUR(totalConcedido)} />
        <StatTile icon={IconCheckCircle} tone="ok" label={tr("Già usato", "Already redeemed")} value={formatEUR(totalResgatado)} />
        <StatTile icon={IconWallet} tone="warn" label={tr("Saldo attivo dei clienti", "Clients' active balance")} value={formatEUR(saldoEmAberto)} />
      </StatGrid>

      <TabPanels
        label="Easy Rewards"
        tabs={[
          {
            key: "cashback",
            label: "Cashback",
            icon: <IconWallet size={17} />,
            content: (
              <RewardsManager
        config={{
          enabled: config?.enabled ?? false,
          percent: config?.percent ?? 5,
          min_spend_minor: config?.min_spend_minor ?? 0,
          validity_days: config?.validity_days ?? null,
        }}
      />
            ),
          },
          {
            key: "vip",
            label: tr("Clienti VIP", "VIP clients"),
            icon: <IconCrown size={17} />,
            content: (
              <VipManager
        config={{
          enabled: vip?.enabled ?? false,
          metric: vip?.metric ?? "spend",
          window_days: vip?.window_days ?? 365,
          threshold_argento: vip?.threshold_argento ?? 20000,
          threshold_oro: vip?.threshold_oro ?? 50000,
          threshold_diamante: vip?.threshold_diamante ?? 100000,
          benefit_bronzo: vip?.benefit_bronzo ?? null,
          benefit_argento: vip?.benefit_argento ?? null,
          benefit_oro: vip?.benefit_oro ?? null,
          benefit_diamante: vip?.benefit_diamante ?? null,
        }}
      />
            ),
          },
          {
            key: "ajuda",
            label: tr("Come funziona", "How it works"),
            icon: <IconHelp size={17} />,
            content: (
              <Panel>
                <ol className="list-decimal space-y-2 pl-5 text-sm">
                  <li>{tr("Segni l'appuntamento come", "You mark the appointment as")} <strong>{tr("concluso", "completed")}</strong> {tr("e il credito arriva da solo al cliente (mai prima).", "and the credit goes to the client by itself (never before).")}</li>
                  <li>{tr("Un appuntamento coperto dall'abbonamento non genera cashback.", "An appointment covered by a membership earns no cashback.")}</li>
                  <li>
                    {tr("Si usa dalla scheda del cliente, in", "It's redeemed from the client's record, in")}{" "}
                    <Link href="/app/clienti" className="font-semibold text-[var(--tint)] underline">{tr("Clienti", "Clients")}</Link>{tr(", scheda Cashback.", ", Cashback tab.")}
                  </li>
                </ol>
              </Panel>
            ),
          },
        ]}
      />
    </div>
  );
}
