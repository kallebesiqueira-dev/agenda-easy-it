"use server";

/**
 * Abbonamento del titolare: checkout Stripe, cambio piano, disdetta e portale
 * clienti (carta e fatture).
 */

import { z } from "zod";
import { countSeats, isComped, type PlanTier, trialEndOf } from "@/lib/billing";
import {
  cancelSubscriptionOnStripe,
  changeTier,
  isOver,
  lineItems,
  resumeSubscriptionOnStripe,
  syncFromStripe,
} from "@/lib/billing/stripe";
import { getT } from "@/lib/i18n/server";
import { emailLayout, getOwnerEmail, sendEmail } from "@/lib/notifications";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { SITE_URL } from "@/lib/site";
import { getStripe } from "@/lib/stripe/client";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Subscription } from "@/types/database";

const DAY_MS = 24 * 60 * 60 * 1000;
const tierSchema = z.enum(["pro", "premium"]);

export interface BillingResult {
  /** Pagina di Stripe da aprire. */
  url?: string;
  error?: string;
}

/** Titolare/gestore + riga dell'abbonamento. */
async function manager() {
  const ctx = await getCurrentBusiness();
  if (!ctx || !ctx.isManager) return null;
  const { data, error } = await createSupabaseAdminClient()
    .from("subscriptions").select("*").eq("business_id", ctx.business.id).maybeSingle();
  if (error) throw new Error("db_read");
  return { ctx, sub: data as Subscription | null };
}

const log = (where: string, err: unknown) =>
  // Mai il corpo della risposta: può contenere e-mail o dati del titolare.
  console.error(where, err instanceof Error ? err.name : "unknown");

export async function startCheckout(tierInput: PlanTier): Promise<BillingResult> {
  const tr = await getT();
  const tier = tierSchema.safeParse(tierInput);
  if (!tier.success) return { error: tr("Piano non valido.", "Invalid plan.") };
  const m = await manager();
  if (!m) return { error: tr("Solo il titolare può abbonarsi.", "Only the owner can subscribe.") };
  const { ctx, sub } = m;
  if (isComped(ctx.business)) {
    return { error: tr("Il tuo account è gratuito: non serve abbonarsi.", "Your account is free: no subscription needed.") };
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    return { error: tr("I pagamenti non sono ancora attivi. Scrivi al supporto.", "Payments aren't active yet. Please contact support.") };
  }

  try {
    const stripe = getStripe();
    // Già abbonato: mai due abbonamenti insieme.
    if (sub?.stripe_subscription_id) {
      const live = await stripe.subscriptions.retrieve(sub.stripe_subscription_id).catch(() => null);
      if (live && !isOver(live.status)) {
        await syncFromStripe(live.id);
        return { error: tr("Hai già un abbonamento. Ricarica la pagina.", "You already have a subscription. Reload the page.") };
      }
    }

    let customerId = sub?.stripe_customer_id ?? null;
    if (customerId) {
      const customer = await stripe.customers.retrieve(customerId).catch(() => null);
      if (!customer || customer.deleted) customerId = null;
    }
    if (!customerId) {
      const customer = await stripe.customers.create({
        name: ctx.business.name,
        email: ctx.email || undefined,
        metadata: { business_id: ctx.business.id },
      });
      customerId = customer.id;
    }
    // Checkout lasciati a metà: chiusi, così non se ne può pagare due.
    const open = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 10 });
    for (const s of open.data) await stripe.checkout.sessions.expire(s.id);

    // Restano solo i giorni di prova non usati. Stripe vuole almeno 48 ore:
    // con meno, l'addebito parte subito.
    const trialEnd = trialEndOf(sub, ctx.business.created_at);
    const inTrial = !sub || (sub.status === "trialing" && !sub.stripe_subscription_id);
    const useTrial = inTrial && trialEnd.getTime() - Date.now() > 2 * DAY_MS + 60 * 60 * 1000;

    const metadata = { business_id: ctx.business.id, tier: tier.data };
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: await lineItems(tier.data, await countSeats(ctx.business.id)),
      subscription_data: {
        metadata,
        ...(useTrial ? { trial_end: Math.floor(trialEnd.getTime() / 1000) } : {}),
      },
      metadata,
      tax_id_collection: { enabled: true },
      customer_update: { name: "auto", address: "auto" },
      billing_address_collection: "required",
      locale: tr.lang,
      success_url: `${SITE_URL}/app/billing?sessione={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE_URL}/app/billing`,
    });
    if (!session.url) throw new Error("no_url");

    // Si salva solo il cliente Stripe: stato e fine della prova non cambiano.
    const { error } = await createSupabaseAdminClient().from("subscriptions").upsert({
      business_id: ctx.business.id,
      stripe_customer_id: customerId,
      status: sub?.status ?? "trialing",
      trial_ends_at: trialEnd.toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("db_write");
    return { url: session.url };
  } catch (err) {
    log("stripe checkout error", err);
    return { error: tr("Non riesco ad aprire il pagamento. Riprova tra poco.", "Couldn't open the payment page. Please try again shortly.") };
  }
}

/** Ritorno dal checkout: aggiorna subito, senza aspettare il webhook. */
export async function confirmCheckout(sessionId: string): Promise<void> {
  const m = await manager();
  if (!m || !sessionId.startsWith("cs_")) return;
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    if (session.metadata?.business_id !== m.ctx.business.id || !session.subscription) return;
    await syncFromStripe(typeof session.subscription === "string" ? session.subscription : session.subscription.id);
  } catch (err) {
    log("confirmCheckout error", err);
  }
}

export async function switchPlan(tierInput: PlanTier): Promise<BillingResult> {
  const tr = await getT();
  const tier = tierSchema.safeParse(tierInput);
  if (!tier.success) return { error: tr("Piano non valido.", "Invalid plan.") };
  const m = await manager();
  if (!m?.sub?.stripe_subscription_id || !["trialing", "active"].includes(m.sub.status)) {
    return { error: tr("Nessun abbonamento attivo da cambiare.", "No active subscription to change.") };
  }
  if (m.sub.plan_tier === tier.data) return {};
  try {
    await changeTier(m.sub.stripe_subscription_id, m.ctx.business.id, tier.data);
    return {};
  } catch (err) {
    log("switchPlan error", err);
    return {
      error: tr(
        "Il piano non è cambiato: il pagamento non è riuscito. Controlla la carta e riprova.",
        "Your plan hasn't changed: the payment didn't go through. Check your card and try again."
      ),
    };
  }
}

export async function cancelSubscription(): Promise<BillingResult> {
  const tr = await getT();
  const m = await manager();
  if (!m) return { error: tr("Solo il titolare può disdire.", "Only the owner can cancel.") };
  if (!m.sub?.stripe_subscription_id || m.sub.status === "canceled") return {};
  try {
    await cancelSubscriptionOnStripe(m.sub.stripe_subscription_id);
  } catch (err) {
    log("cancelSubscription error", err);
    return { error: tr("Disdetta non riuscita. Riprova tra qualche minuto o scrivi al supporto.", "Couldn't cancel. Try again in a few minutes or contact support.") };
  }
  try {
    const after = (await manager())?.sub;
    const to = await getOwnerEmail(m.ctx.business.id);
    if (to) {
      const until =
        after?.access_until && new Date(after.access_until) > new Date()
          ? new Date(after.access_until).toLocaleDateString(tr.locale, { timeZone: "Europe/Rome" })
          : null;
      await sendEmail({
        to,
        subject: tr("Il tuo abbonamento ad Agenda Easy è stato disdetto", "Your Agenda Easy subscription has been cancelled"),
        html: emailLayout(
          tr("Abbonamento disdetto", "Subscription cancelled"),
          [
            `${tr("Attività", "Business")}: ${m.ctx.business.name}`,
            tr("Non ti verrà addebitato altro.", "You won't be charged again."),
            until
              ? tr(`Puoi usare Agenda Easy fino al ${until}.`, `You can use Agenda Easy until ${until}.`)
              : tr("Il tuo accesso è terminato.", "Your access has ended."),
            tr("I tuoi dati restano salvati: per tornare basta abbonarsi di nuovo.", "Your data stays saved: to come back, just subscribe again."),
          ],
          tr.lang
        ),
      });
    }
  } catch (err) {
    log("cancel email error", err);
  }
  return {};
}

export async function resumeSubscription(): Promise<BillingResult> {
  const tr = await getT();
  const m = await manager();
  if (!m?.sub?.stripe_subscription_id) return { error: tr("Nessun abbonamento da riattivare.", "No subscription to resume.") };
  try {
    await resumeSubscriptionOnStripe(m.sub.stripe_subscription_id);
    return {};
  } catch (err) {
    log("resumeSubscription error", err);
    return { error: tr("Riattivazione non riuscita. Riprova tra poco.", "Couldn't resume. Please try again shortly.") };
  }
}

/** Portale di Stripe: carta, fatture, pagamento in sospeso. */
export async function openBillingPortal(): Promise<BillingResult> {
  const tr = await getT();
  const m = await manager();
  if (!m?.sub?.stripe_customer_id) return { error: tr("Nessun abbonamento da gestire.", "No subscription to manage.") };
  try {
    const session = await getStripe().billingPortal.sessions.create({
      customer: m.sub.stripe_customer_id,
      return_url: `${SITE_URL}/app/billing`,
      locale: tr.lang,
    });
    return { url: session.url };
  } catch (err) {
    log("stripe portal error", err);
    return { error: tr("Non riesco ad aprire il portale. Riprova tra poco.", "Couldn't open the portal. Please try again shortly.") };
  }
}
