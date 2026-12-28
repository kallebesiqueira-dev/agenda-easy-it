import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccentStyle } from "@/components/accent";
import { IconChevronLeft, IconCrown } from "@/components/icons";
import { PageHero } from "@/components/page-hero";
import { Panel } from "@/components/panel/ui";
import { countSeats, getSubscriptionAccess, hasPremium, isComped, monthlyTotalMinor, PLANS, SEAT } from "@/lib/billing";
import { getReferralSummary } from "@/lib/billing/referrals";
import { getT } from "@/lib/i18n/server";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { confirmCheckout } from "./actions";
import { BillingPanel } from "./billing-panel";
import { CancelSection } from "./cancel-section";
import { ReferralCard } from "./referral-card";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return { title: `${tr("Abbonamento", "Subscription")} — Agenda Easy` };
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ sessione?: string }> }) {
  const ctx = await getCurrentBusiness();
  if (!ctx) redirect("/app/onboarding");
  // Paga il titolare: il collaboratore non vede questa pagina.
  if (!ctx.isManager) redirect("/app");
  const tr = await getT();
  const { sessione } = await searchParams;
  if (sessione) {
    await confirmCheckout(sessione);
    redirect("/app/billing");
  }

  const [access, seats, referral] = await Promise.all([
    getSubscriptionAccess(ctx.business.id, ctx.business.created_at, isComped(ctx.business)),
    countSeats(ctx.business.id),
    getReferralSummary(),
  ]);
  const sub = access.subscription;
  const free = isComped(ctx.business);
  const ended = !sub?.access_until || new Date(sub.access_until) <= new Date();
  const subscribed = !!sub?.stripe_subscription_id && !(sub.status === "canceled" && ended);
  const accessUntil =
    sub?.status === "canceled" && !ended
      ? new Date(sub.access_until!).toLocaleDateString(tr.locale, { timeZone: "Europe/Rome" })
      : null;

  return (
    <main className="ui-panel mx-auto min-h-dvh w-full max-w-4xl space-y-4 px-4 pt-[max(env(safe-area-inset-top),20px)] pb-12 text-[var(--label)] sm:pt-8">
      <AccentStyle color={ctx.business.brand_primary} />
      {access.allowed && (
        <Link href="/app" className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[var(--tint)]">
          <IconChevronLeft size={16} /> {tr("Torna al pannello", "Back to the dashboard")}
        </Link>
      )}
      <PageHero title={tr("Abbonamento", "Subscription")} subtitle={ctx.business.name} />

      <div className={`grid gap-4 ${referral ? "lg:grid-cols-2" : "mx-auto max-w-xl"}`}>
        <Panel
          icon={IconCrown}
          title={`${tr("Il tuo piano", "Your plan")}: ${free ? tr("gratuito", "free") : hasPremium(ctx.business, sub) ? "Premium" : "Pro"}`}
        >
          <BillingPanel
            key={`${access.status}-${sub?.plan_tier}-${accessUntil}`}
            status={access.status}
            allowed={access.allowed}
            free={free}
            trialDaysLeft={access.trialDaysLeft}
            subscribed={subscribed}
            hasCustomer={!!sub?.stripe_customer_id}
            accessUntil={accessUntil}
            seats={seats}
            currentTier={sub?.plan_tier ?? "pro"}
            isGrandfathered={ctx.business.premium_grandfathered}
            proPriceMinor={monthlyTotalMinor(seats, "pro")}
            premiumPriceMinor={PLANS.premium.priceMinor}
            seatPriceMinor={SEAT.priceMinor}
          />
          {subscribed && !accessUntil && !free && <CancelSection trialOnly={access.status === "trialing"} />}
        </Panel>
        {referral && <ReferralCard summary={referral} />}
      </div>
    </main>
  );
}
