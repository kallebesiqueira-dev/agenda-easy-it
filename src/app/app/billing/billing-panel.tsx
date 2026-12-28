"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/use-lang";
import { formatEUR } from "@/lib/money";
import { plural } from "@/lib/plural";
import type { SubscriptionStatus } from "@/types/database";
import {
  type BillingResult,
  openBillingPortal,
  resumeSubscription,
  startCheckout,
  switchPlan,
} from "./actions";

type Tier = "pro" | "premium";

export function BillingPanel({
  status,
  allowed,
  free,
  trialDaysLeft,
  subscribed,
  hasCustomer,
  accessUntil,
  seats,
  currentTier,
  isGrandfathered,
  proPriceMinor,
  premiumPriceMinor,
  seatPriceMinor,
}: {
  status: SubscriptionStatus;
  allowed: boolean;
  /** Account gratuito (cortesia o Porta un amico): niente da pagare. */
  free: boolean;
  trialDaysLeft: number | null;
  /** Abbonamento già aperto su Stripe. */
  subscribed: boolean;
  hasCustomer: boolean;
  /** Disdetto ma ancora valido: ultimo giorno. */
  accessUntil: string | null;
  seats: number;
  currentTier: Tier;
  isGrandfathered: boolean;
  proPriceMinor: number;
  premiumPriceMinor: number;
  seatPriceMinor: number;
}) {
  const tr = useT();
  const router = useRouter();
  const [tier, setTier] = useState<Tier>(currentTier);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<BillingResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) return setError(result.error);
      if (result.url) {
        window.location.href = result.url;
        return;
      }
      router.refresh();
    });
  }

  const days = (n: number) => plural(n, tr("giorno", "day"), tr("giorni", "days"));
  const inTrial = status === "trialing" && !!trialDaysLeft && trialDaysLeft > 0;
  const message = free
    ? tr("Il tuo account è gratuito: tutte le funzioni sono attive.", "Your account is free: every feature is on.")
    : accessUntil
      ? tr(`Abbonamento disdetto. Non pagherai altro e puoi usare tutto fino al ${accessUntil}.`, `Subscription cancelled. You won't be charged again and can keep using everything until ${accessUntil}.`)
      : status === "past_due"
        ? tr("L'ultimo addebito non è riuscito. Aggiorna la carta per non perdere l'accesso.", "The last charge didn't go through. Update your card to keep your access.")
        : status === "active"
          ? tr("Abbonamento attivo. Grazie!", "Subscription active. Thank you!")
          : status === "canceled"
            ? tr("Abbonamento terminato. Abbonati di nuovo per continuare.", "Subscription ended. Subscribe again to continue.")
            : subscribed
              ? tr(`Tutto pronto: il primo addebito arriva alla fine della prova (${days(trialDaysLeft ?? 0)}).`, `All set: your first charge comes when the trial ends (${days(trialDaysLeft ?? 0)}).`)
              : inTrial
                ? tr(`Sei nella prova gratuita: ancora ${days(trialDaysLeft!)}.`, `You're on the free trial: ${days(trialDaysLeft!)} left.`)
                : tr("La prova gratuita è finita. Abbonati per continuare.", "Your free trial has ended. Subscribe to continue.");

  const running = subscribed && !accessUntil && (status === "active" || status === "trialing");
  const showPicker = !free && !accessUntil && status !== "past_due";
  const price = tier === "premium" ? premiumPriceMinor : proPriceMinor;
  const month = tr("/mese", "/month");
  const primary = "bg-tint min-h-12 w-full rounded-full px-4 py-3 font-semibold text-white disabled:opacity-60";
  const secondary =
    "min-h-12 w-full rounded-full border border-[var(--border)] px-4 py-3 text-sm font-semibold text-[var(--label)] disabled:opacity-60";

  const features = [
    tr("Agenda, servizi, prodotti e team", "Calendar, services, products and team"),
    tr("Abbonamenti dei tuoi clienti", "Memberships for your clients"),
    tr("Report e schede clienti", "Reports and client records"),
  ];
  const extras = [
    tr("Easy Rewards e cashback", "Easy Rewards and cashback"),
    tr("Clienti VIP", "VIP clients"),
    tr("Automazioni per farli tornare", "Automations that bring clients back"),
  ];

  return (
    <div className="space-y-4">
      {isGrandfathered && !free && (
        <p className="rounded-lg bg-[var(--tint-soft)] px-3 py-2 text-sm text-[var(--tint)]">
          {tr(
            "🎁 Hai le funzioni Premium in omaggio, perché sei con noi dall'inizio. Il prezzo del Pro non cambia.",
            "🎁 You have the Premium features as a gift, because you've been with us from the start. Your Pro price doesn't change."
          )}
        </p>
      )}

      {showPicker && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(["pro", "premium"] as const).map((k) => (
              <button
                key={k}
                type="button"
                disabled={pending}
                aria-pressed={tier === k}
                onClick={() => setTier(k)}
                className={`rounded-[16px] border p-3 text-left transition-colors ${
                  tier === k ? "border-[var(--tint)] bg-[var(--tint-soft)]" : "border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                <span className="ios-headline block capitalize">{k}</span>
                <span className="mt-0.5 block text-lg font-bold">
                  {formatEUR(k === "premium" ? premiumPriceMinor : proPriceMinor)}
                  <span className="text-xs font-normal text-[var(--label-2)]">{month}</span>
                </span>
                <span className="mt-0.5 block text-[12px] text-[var(--label-2)]">
                  {k === "premium"
                    ? tr("tutto il Pro + fidelizzazione", "everything in Pro + loyalty")
                    : seats > 0
                      ? tr(`con ${plural(seats, "collaboratore", "collaboratori")}`, `with ${plural(seats, "team member", "team members")}`)
                      : tr("tutto per lavorare", "everything you need")}
                </span>
              </button>
            ))}
          </div>
          <ul className="space-y-1 text-sm text-[var(--label-2)]">
            {features.map((f) => (
              <li key={f}>✓ {f}</li>
            ))}
            {tier === "premium" ? (
              <>
                {extras.map((f) => (
                  <li key={f} className="text-[var(--tint)]">★ {f}</li>
                ))}
                <li>✓ {tr("Collaboratori con accesso inclusi", "Team member logins included")}</li>
              </>
            ) : (
              <li>
                ✓ {tr("Collaboratore con accesso proprio", "Team member with their own login")}: +{formatEUR(seatPriceMinor)}
                {month}
              </li>
            )}
          </ul>
        </>
      )}

      <p className={`rounded-lg px-3 py-2 text-sm ${allowed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
        {message}
      </p>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      {showPicker && !running && (
        <>
          <button type="button" disabled={pending} onClick={() => run(() => startCheckout(tier))} className={primary}>
            {pending
              ? tr("Attendi…", "Please wait…")
              : tr(`Abbonati al ${tier === "premium" ? "Premium" : "Pro"} · ${formatEUR(price)}/mese`, `Subscribe to ${tier === "premium" ? "Premium" : "Pro"} · ${formatEUR(price)}/month`)}
          </button>
          {inTrial && (
            <p className="text-center text-xs text-[var(--label-2)]">
              {trialDaysLeft! > 2
                ? tr("Paghi solo alla fine della prova. Puoi disdire quando vuoi.", "You only pay when the trial ends. Cancel any time.")
                : tr("La prova sta per finire: il primo mese viene addebitato subito.", "Your trial is about to end: the first month is charged right away.")}
            </p>
          )}
        </>
      )}

      {running && tier !== currentTier && (
        <>
          <button type="button" disabled={pending} onClick={() => run(() => switchPlan(tier))} className={primary}>
            {pending ? tr("Attendi…", "Please wait…") : tier === "premium" ? tr("Passa al Premium", "Upgrade to Premium") : tr("Torna al Pro", "Switch back to Pro")}
          </button>
          <p className="text-center text-xs text-[var(--label-2)]">
            {status === "trialing"
              ? tr("Durante la prova non paghi nulla.", "You pay nothing during the trial.")
              : tier === "premium"
                ? tr("Paghi oggi solo la differenza per i giorni che restano.", "Today you only pay the difference for the days left.")
                : tr("La differenza viene scalata dal prossimo rinnovo.", "The difference is taken off your next renewal.")}
          </p>
        </>
      )}

      {accessUntil && subscribed && !free && (
        <button type="button" disabled={pending} onClick={() => run(resumeSubscription)} className={primary}>
          {pending ? tr("Attendi…", "Please wait…") : tr("Riattiva l'abbonamento", "Resume subscription")}
        </button>
      )}

      {subscribed && hasCustomer && (
        <button type="button" disabled={pending} onClick={() => run(openBillingPortal)} className={status === "past_due" ? primary : secondary}>
          {status === "past_due" ? tr("Aggiorna la carta e paga", "Update card and pay") : tr("Carta e fatture", "Card and invoices")}
        </button>
      )}
    </div>
  );
}
