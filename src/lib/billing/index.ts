/**
 * Piani e politica di accesso ad Agenda Easy (abbonamento del TITOLARE).
 *
 *   PLANS       — Pro 9,90 €/mese; Premium 14,90 €/mese (cashback, VIP, automazioni).
 *   SEAT        — 2,90 €/mese per collaboratore con accesso proprio (solo nel Pro).
 *   TRIAL_DAYS  — prova gratuita alla creazione dell'attività.
 *   GRACE_DAYS  — tolleranza dopo un addebito non riuscito, prima del blocco.
 *
 * Chi era già iscritto prima dei due piani ha premium_grandfathered = true:
 * riceve le funzioni Premium senza che cambi quanto paga.
 */

import type { Subscription, SubscriptionStatus } from "@/types/database";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type PlanTier = "pro" | "premium";

export const PLANS = {
  pro: { name: "Pro", priceMinor: 990 },
  premium: { name: "Premium", priceMinor: 1490 },
} as const;

/** Collaboratore con accesso proprio (solo nel Pro). */
export const SEAT = { priceMinor: 290 } as const;

/** Totale mensile in centesimi per N collaboratori. */
export function monthlyTotalMinor(seats: number, tier: PlanTier = "pro"): number {
  if (tier === "premium") return PLANS.premium.priceMinor;
  return PLANS.pro.priceMinor + Math.max(0, seats) * SEAT.priceMinor;
}

/** Acesso aos recursos Premium (cashback, VIP, automações…). */
export function hasPremium(
  business: { comped: boolean; premium_grandfathered: boolean },
  subscription: { plan_tier?: PlanTier | null } | null
): boolean {
  return (
    business.comped ||
    business.premium_grandfathered ||
    subscription?.plan_tier === "premium"
  );
}

export const TRIAL_DAYS = 7;
export const GRACE_DAYS = 3;

/** Indique e ganhe: indicados ativos necessários para a cortesia por indicação. */
export const REFERRAL_GOAL = 10;

/** Cortesia efetiva: manual/fundador OU condicional por indicação. */
export function isComped(business: {
  comped: boolean;
  referral_comped: boolean;
}): boolean {
  return business.comped || business.referral_comped;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Fine della prova, con o senza riga in subscriptions. */
export function trialEndOf(sub: Pick<Subscription, "trial_ends_at"> | null, createdAt: string): Date {
  return sub ? new Date(sub.trial_ends_at) : new Date(new Date(createdAt).getTime() + TRIAL_DAYS * DAY_MS);
}

export interface SubscriptionAccess {
  allowed: boolean;
  status: SubscriptionStatus;
  /** Dias restantes de teste (apenas quando status = trialing). */
  trialDaysLeft: number | null;
  subscription: Subscription | null;
}

function computeAccess(
  sub: Subscription | null,
  businessCreatedAt: string,
  now: Date
): SubscriptionAccess {
  // Sem linha de assinatura: trial implícito contado da criação do negócio.
  const trialEnds = trialEndOf(sub, businessCreatedAt);
  const status: SubscriptionStatus = sub?.status ?? "trialing";

  switch (status) {
    case "active":
      return { allowed: true, status, trialDaysLeft: null, subscription: sub };
    case "trialing": {
      const msLeft = trialEnds.getTime() - now.getTime();
      return {
        // Con Stripe già collegato, un giorno in più: il webhook che segna il
        // primo pagamento può arrivare qualche minuto dopo la fine della prova.
        allowed: msLeft > (sub?.stripe_subscription_id ? -DAY_MS : 0),
        status,
        trialDaysLeft: Math.max(0, Math.ceil(msLeft / DAY_MS)),
        subscription: sub,
      };
    }
    case "past_due": {
      const overdueSince = sub?.overdue_since
        ? new Date(sub.overdue_since)
        : now;
      const allowed =
        now.getTime() - overdueSince.getTime() <= GRACE_DAYS * DAY_MS;
      return { allowed, status, trialDaysLeft: null, subscription: sub };
    }
    case "canceled": {
      // Cancelada pelo dono: vale até o fim do período pago. Estorno não tem prazo.
      const allowed = !!sub?.access_until && new Date(sub.access_until) > now;
      return { allowed, status, trialDaysLeft: null, subscription: sub };
    }
  }
}

/** Acesso permanente para contas cortesia (comped). */
const COMPED_ACCESS: SubscriptionAccess = {
  allowed: true,
  status: "active",
  trialDaysLeft: null,
  subscription: null,
};

/**
 * Lê a assinatura do negócio e aplica a política de acesso. Usa service role
 * porque o funcionário também depende desta checagem, mas não pode ler a linha
 * (contém dados do titular). O businessId deve vir da sessão (getCurrentBusiness)
 * e `subscription` não pode ir inteira para o navegador.
 */
export async function getSubscriptionAccess(
  businessId: string,
  businessCreatedAt: string,
  comped = false
): Promise<SubscriptionAccess> {
  if (comped) return COMPED_ACCESS;
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("business_id", businessId)
    .maybeSingle();

  return computeAccess(
    (data as Subscription | null) ?? null,
    businessCreatedAt,
    new Date()
  );
}

/**
 * Versão pública (sem sessão): decide se a PÁGINA do negócio fica no ar.
 * Trial vencido / assinatura inativa tiram a página pública do ar — exceto
 * negócios cortesia (comped).
 */
export async function isPublicBusinessAllowed(business: {
  id: string;
  created_at: string;
  comped: boolean;
  referral_comped: boolean;
}): Promise<boolean> {
  if (isComped(business)) return true;
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("business_id", business.id)
    .maybeSingle();
  return computeAccess(
    (data as Subscription | null) ?? null,
    business.created_at,
    new Date()
  ).allowed;
}

/** Funcionários com acesso próprio (vínculo 'professional' aceito). */
export async function countSeats(businessId: string): Promise<number> {
  const supabase = createSupabaseAdminClient();
  const { count, error } = await supabase
    .from("business_members")
    .select("user_id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("role", "professional")
    .eq("invite_status", "accepted");
  if (error) throw error;
  return count ?? 0;
}
