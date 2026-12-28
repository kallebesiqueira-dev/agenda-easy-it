/**
 * Abbonamento del titolare su Stripe: listino, sincronizzazione, collaboratori,
 * disdetta e pausa per "Porta un amico".
 *
 * Il piano sta in `subscriptions` solo come copia: comanda sempre Stripe.
 */

import "server-only";
import type Stripe from "stripe";
import { countSeats, type PlanTier, PLANS, SEAT } from "@/lib/billing";
import { emailLayout, getOwnerEmail, sendEmail } from "@/lib/notifications";
import { SITE_URL } from "@/lib/site";
import { getStripe } from "@/lib/stripe/client";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Subscription, SubscriptionStatus } from "@/types/database";

type PriceKind = PlanTier | "seat";

const CATALOG: Record<PriceKind, { lookup: string; env?: string; amount: number; name: string }> = {
  // STRIPE_PRICE_ID è il prezzo da 9,90 € già usato dalla versione precedente.
  pro: { lookup: "agenda_easy_it_pro_990", env: "STRIPE_PRICE_ID", amount: PLANS.pro.priceMinor, name: "Agenda Easy Pro" },
  premium: { lookup: "agenda_easy_it_premium_1490", env: "STRIPE_PRICE_PREMIUM", amount: PLANS.premium.priceMinor, name: "Agenda Easy Premium" },
  seat: { lookup: "agenda_easy_it_seat_290", env: "STRIPE_PRICE_SEAT", amount: SEAT.priceMinor, name: "Agenda Easy: collaboratore con accesso" },
};

/**
 * Id del prezzo: variabile d'ambiente, altrimenti lookup key; al primo uso lo
 * crea. Un prezzo che non corrisponde al listino mostrato non viene mai usato.
 */
async function priceId(kind: PriceKind): Promise<string> {
  const stripe = getStripe();
  const item = CATALOG[kind];
  const matches = (p: Stripe.Price) =>
    p.active && p.currency === "eur" && p.unit_amount === item.amount &&
    p.recurring?.interval === "month" && p.recurring.interval_count === 1;

  const fromEnv = item.env ? process.env[item.env] : undefined;
  if (fromEnv) {
    const price = await stripe.prices.retrieve(fromEnv);
    if (matches(price)) return price.id;
    console.error("stripe price does not match the price list", item.env);
  }
  const found = await stripe.prices.list({ lookup_keys: [item.lookup], active: true, limit: 1 });
  if (found.data[0] && matches(found.data[0])) return found.data[0].id;

  const created = await stripe.prices.create(
    {
      currency: "eur",
      unit_amount: item.amount,
      recurring: { interval: "month" },
      lookup_key: item.lookup,
      transfer_lookup_key: true,
      product_data: { name: item.name },
    },
    { idempotencyKey: `${item.lookup}_v1` }
  );
  return created.id;
}

export async function lineItems(
  tier: PlanTier,
  seats: number
): Promise<{ price: string; quantity: number }[]> {
  const items = [{ price: await priceId(tier), quantity: 1 }];
  if (tier === "pro" && seats > 0) items.push({ price: await priceId("seat"), quantity: seats });
  return items;
}

/** Porta gli articoli dell'abbonamento al piano e ai collaboratori indicati. */
async function itemsUpdate(
  sub: Stripe.Subscription,
  tier: PlanTier,
  seats: number
): Promise<Stripe.SubscriptionUpdateParams.Item[]> {
  const wanted = await lineItems(tier, seats);
  const updates: Stripe.SubscriptionUpdateParams.Item[] = [];
  const left = new Map(wanted.map((i) => [i.price, i.quantity]));
  for (const item of sub.items.data) {
    const quantity = left.get(item.price.id);
    if (quantity === undefined) updates.push({ id: item.id, deleted: true });
    else if (quantity !== item.quantity) updates.push({ id: item.id, quantity });
    left.delete(item.price.id);
  }
  for (const [price, quantity] of left) updates.push({ price, quantity });
  return updates;
}

function mapStatus(s: Stripe.Subscription.Status): SubscriptionStatus | null {
  switch (s) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return null; // incomplete / paused: non cambia l'accesso
  }
}

const periodEnd = (sub: Stripe.Subscription) =>
  new Date(Math.max(...sub.items.data.map((i) => i.current_period_end)) * 1000);

export const isOver = (s: Stripe.Subscription.Status) => s === "canceled" || s === "incomplete_expired";

/**
 * Copia lo stato ATTUALE dell'abbonamento da Stripe al database. Rilegge sempre
 * da Stripe: gli eventi possono arrivare in ritardo o in disordine.
 */
export async function syncFromStripe(stripeId: string, paidNow = false): Promise<void> {
  const sub = await getStripe().subscriptions.retrieve(stripeId);
  const admin = createSupabaseAdminClient();

  let businessId: string | null = sub.metadata?.business_id ?? null;
  if (!businessId) {
    const { data, error } = await admin
      .from("subscriptions").select("business_id").eq("stripe_subscription_id", sub.id).maybeSingle();
    if (error) throw new Error("db_read");
    businessId = data?.business_id ?? null;
  }
  const mapped = mapStatus(sub.status);
  if (!businessId || !mapped) return;

  const { data, error: readError } = await admin
    .from("subscriptions").select("*").eq("business_id", businessId).maybeSingle();
  if (readError) throw new Error("db_read");
  const current = data as Subscription | null;
  // Un vecchio abbonamento chiuso non può toccare quello nuovo.
  if (mapped === "canceled" && current?.stripe_subscription_id && current.stripe_subscription_id !== sub.id) return;

  // Disdetto dal titolare: resta l'accesso fino alla fine del periodo pagato
  // (o della prova), poi Stripe lo chiude da solo.
  const ending = (sub.cancel_at_period_end || !!sub.cancel_at) && !isOver(sub.status);
  const status: SubscriptionStatus = ending && mapped !== "past_due" ? "canceled" : mapped;
  const accessUntil =
    status !== "canceled" ? null
      : ending ? (sub.cancel_at ? new Date(sub.cancel_at * 1000) : periodEnd(sub))
        : sub.ended_at ? new Date(sub.ended_at * 1000) : new Date();
  const now = new Date().toISOString();

  const { error } = await admin.from("subscriptions").upsert({
    business_id: businessId,
    stripe_subscription_id: sub.id,
    stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    status,
    plan_tier: sub.metadata?.tier === "premium" ? "premium" : "pro",
    // La prova non si allunga mai: vale quella di Stripe, uguale a quella iniziale.
    trial_ends_at: sub.trial_end
      ? new Date(sub.trial_end * 1000).toISOString()
      : (current?.trial_ends_at ?? now),
    overdue_since: status === "past_due" ? (current?.overdue_since ?? now) : null,
    access_until: accessUntil?.toISOString() ?? null,
    billing_paused_at: sub.pause_collection ? (current?.billing_paused_at ?? now) : null,
    ...(paidNow ? { last_paid_at: now } : {}),
    updated_at: now,
  });
  if (error) throw new Error("db_write");
}

async function readSub(businessId: string): Promise<Subscription | null> {
  const { data, error } = await createSupabaseAdminClient()
    .from("subscriptions").select("*").eq("business_id", businessId).maybeSingle();
  if (error) throw new Error("db_read");
  return data as Subscription | null;
}

const logError = (where: string, businessId: string, err: unknown) =>
  // Mai il corpo della risposta: può contenere e-mail o dati del titolare.
  console.error(where, businessId, err instanceof Error ? err.name : "unknown");

/**
 * Il team è cambiato: aggiorna i collaboratori pagati, dal prossimo rinnovo.
 * Non lancia mai errori: non deve bloccare un invito.
 */
export async function syncSeatBilling(businessId: string): Promise<void> {
  try {
    const row = await readSub(businessId);
    if (!row?.stripe_subscription_id) return;
    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
    if (isOver(sub.status) || sub.cancel_at_period_end) return;
    const tier: PlanTier = sub.metadata?.tier === "premium" ? "premium" : "pro";
    const items = await itemsUpdate(sub, tier, await countSeats(businessId));
    if (items.length > 0) await stripe.subscriptions.update(sub.id, { items, proration_behavior: "none" });
  } catch (err) {
    logError("syncSeatBilling error", businessId, err);
  }
}

/**
 * Cambio di piano. Passare a Premium addebita subito la differenza (se la carta
 * viene rifiutata non cambia nulla); tornare a Pro lascia un credito.
 */
export async function changeTier(stripeId: string, businessId: string, tier: PlanTier): Promise<void> {
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(stripeId);
  const items = await itemsUpdate(sub, tier, await countSeats(businessId));
  await stripe.subscriptions.update(sub.id, {
    items,
    metadata: { ...sub.metadata, tier },
    proration_behavior: tier === "premium" ? "always_invoice" : "create_prorations",
    payment_behavior: "error_if_incomplete",
  });
  await syncFromStripe(sub.id);
}

/** Disdetta: accesso fino alla fine del periodo pagato. Con addebito scaduto, chiude subito. */
export async function cancelSubscriptionOnStripe(stripeId: string): Promise<void> {
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(stripeId);
  if (!isOver(sub.status)) {
    if (sub.status === "past_due" || sub.status === "unpaid") await stripe.subscriptions.cancel(sub.id);
    else await stripe.subscriptions.update(sub.id, { cancel_at_period_end: true });
  }
  await syncFromStripe(sub.id);
}

/** Ripensamento prima della fine del periodo: l'abbonamento continua com'era. */
export async function resumeSubscriptionOnStripe(stripeId: string): Promise<void> {
  await getStripe().subscriptions.update(stripeId, { cancel_at_period_end: false });
  await syncFromStripe(stripeId);
}

/** Mette in pausa o riprende gli addebiti secondo "Porta un amico". Non lancia mai errori. */
export async function syncReferralBilling(
  businessId: string
): Promise<"paused" | "resumed" | "unchanged" | "failed"> {
  try {
    const admin = createSupabaseAdminClient();
    const [{ data: business, error }, row] = await Promise.all([
      admin.from("businesses").select("comped, referral_comped").eq("id", businessId).maybeSingle(),
      readSub(businessId),
    ]);
    if (error) throw new Error("db_read");
    if (!business || !row?.stripe_subscription_id || row.status === "canceled") return "unchanged";

    const stripe = getStripe();
    if (business.referral_comped && !row.billing_paused_at) {
      await stripe.subscriptions.update(row.stripe_subscription_id, { pause_collection: { behavior: "void" } });
      await syncFromStripe(row.stripe_subscription_id);
      return "paused";
    }
    if (!business.referral_comped && !business.comped && row.billing_paused_at) {
      await stripe.subscriptions.update(row.stripe_subscription_id, { pause_collection: null });
      await syncFromStripe(row.stripe_subscription_id);
      const to = await getOwnerEmail(businessId);
      if (to) {
        await sendEmail({
          to,
          subject: "Il tuo abbonamento ad Agenda Easy riparte",
          html: emailLayout("È finito il periodo gratuito di Porta un amico", [
            "Gli amici con abbonamento attivo sono scesi sotto 10, quindi il canone torna a essere addebitato dal prossimo rinnovo.",
            "Se tornano a essere 10, il tuo account è di nuovo gratuito.",
            { raw: `<a href="${SITE_URL}/app/billing">Vedi il mio abbonamento</a>` },
          ]),
        });
      }
      return "resumed";
    }
    return "unchanged";
  } catch (err) {
    logError("syncReferralBilling error", businessId, err);
    return "failed";
  }
}

/** Riprova pause e riprese che il webhook non ha concluso (chiamata dal cron). */
export async function syncAllReferralBilling(): Promise<number> {
  const { data, error } = await createSupabaseAdminClient()
    .from("subscriptions")
    .select("business_id, billing_paused_at, business:businesses(referral_comped)")
    .not("stripe_subscription_id", "is", null)
    .neq("status", "canceled");
  if (error) return 0;
  let changed = 0;
  for (const row of (data ?? []) as unknown as {
    business_id: string; billing_paused_at: string | null; business: { referral_comped: boolean } | null;
  }[]) {
    if (!row.business || row.business.referral_comped === !!row.billing_paused_at) continue;
    const result = await syncReferralBilling(row.business_id);
    if (result === "paused" || result === "resumed") changed++;
  }
  return changed;
}
