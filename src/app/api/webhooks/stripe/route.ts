/**
 * POST /api/webhooks/stripe — ciclo di vita dell'abbonamento.
 *
 * Verifica la firma sul body RAW, poi rilegge l'abbonamento da Stripe e ne
 * copia lo stato (vedi lib/billing/stripe). Eventi da abilitare nell'endpoint:
 *   checkout.session.completed, customer.subscription.created / updated /
 *   deleted, invoice.paid, invoice.payment_failed
 */

import type Stripe from "stripe";
import { refreshReferralCompForReferred } from "@/lib/billing/referrals";
import { syncFromStripe } from "@/lib/billing/stripe";
import { getStripe } from "@/lib/stripe/client";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const idOf = (ref: string | { id: string } | null | undefined): string | null =>
  !ref ? null : typeof ref === "string" ? ref : ref.id;

/** Abbonamento di una fattura (la posizione cambia tra versioni dell'API). */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const inv = invoice as unknown as {
    parent?: { subscription_details?: { subscription?: string | { id: string } } };
    subscription?: string | { id: string };
  };
  return idOf(inv.parent?.subscription_details?.subscription) ?? idOf(inv.subscription);
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "not_configured" }, { status: 503 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "missing_signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = await getStripe().webhooks.constructEventAsync(await request.text(), signature, secret);
  } catch (err) {
    console.error("stripe webhook signature error", err instanceof Error ? err.name : "unknown");
    return Response.json({ error: "invalid_signature" }, { status: 400 });
  }

  let subscriptionId: string | null = null;
  let paidNow = false;
  switch (event.type) {
    case "checkout.session.completed":
      if (event.data.object.mode === "subscription") subscriptionId = idOf(event.data.object.subscription);
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      subscriptionId = event.data.object.id;
      break;
    case "invoice.paid":
      subscriptionId = invoiceSubscriptionId(event.data.object);
      // La fattura da 0 € della prova non è un pagamento.
      paidNow = event.data.object.amount_paid > 0;
      break;
    case "invoice.payment_failed":
      subscriptionId = invoiceSubscriptionId(event.data.object);
      break;
  }
  if (!subscriptionId) return Response.json({ received: true });

  try {
    await syncFromStripe(subscriptionId, paidNow);
    // Amici attivi in più o in meno: aggiorna chi ha invitato questa attività.
    const { data } = await createSupabaseAdminClient()
      .from("subscriptions").select("business_id").eq("stripe_subscription_id", subscriptionId).maybeSingle();
    if (data) await refreshReferralCompForReferred(data.business_id);
  } catch (err) {
    // 500: Stripe riprova da solo.
    console.error("stripe webhook handler error", err instanceof Error ? err.message : "unknown");
    return Response.json({ error: "handler_error" }, { status: 500 });
  }
  return Response.json({ received: true });
}
