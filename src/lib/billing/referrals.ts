/**
 * Indique e ganhe. Cada negócio tem um referral_code; quem se cadastra pelo
 * link entra em `referrals` como indicado. A cortesia é CONDICIONAL: vale só
 * enquanto houver REFERRAL_GOAL (10) indicados com assinatura ativa. A conta
 * real vive no banco (refresh_referral_comp); aqui ficam os helpers de leitura
 * (painel) e o gatilho de recálculo (webhook).
 */

import "server-only";
import { REFERRAL_GOAL } from "@/lib/billing";
import { syncReferralBilling } from "@/lib/billing/stripe";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { SITE_URL } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface ReferralSummary {
  code: string;
  link: string;
  /** Total de indicados que se cadastraram pelo link. */
  total: number;
  /** Indicados com assinatura ATIVA agora (os que contam para a meta). */
  active: number;
  goal: number;
  /** Cortesia por indicação ligada (active >= goal). */
  comped: boolean;
}

/** Resumo para o painel do dono. null = sem sessão/negócio ou não é gestor. */
export async function getReferralSummary(): Promise<ReferralSummary | null> {
  const ctx = await getCurrentBusiness();
  if (!ctx || !ctx.isManager) return null;

  const admin = createSupabaseAdminClient();
  const { data: refs } = await admin
    .from("referrals")
    .select("referred_business_id")
    .eq("referrer_business_id", ctx.business.id);
  const ids = (refs ?? []).map((r) => r.referred_business_id as string);

  let active = 0;
  if (ids.length > 0) {
    const { count } = await admin
      .from("subscriptions")
      .select("business_id", { count: "exact", head: true })
      .in("business_id", ids)
      .eq("status", "active");
    active = count ?? 0;
  }

  return {
    code: ctx.business.referral_code,
    link: `${SITE_URL}/?ref=${ctx.business.referral_code}`,
    total: ids.length,
    active,
    goal: REFERRAL_GOAL,
    comped: ctx.business.referral_comped,
  };
}

/**
 * Recalcula a cortesia do INDICADOR quando a assinatura de um indicado muda de
 * status e ajusta a cobrança dele (chamado pelo webhook da Stripe). Sem indicador, não faz nada.
 */
export async function refreshReferralCompForReferred(
  referredBusinessId: string
): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data: ref } = await admin
    .from("referrals")
    .select("referrer_business_id")
    .eq("referred_business_id", referredBusinessId)
    .maybeSingle();
  if (!ref) return;

  const { error } = await admin.rpc("refresh_referral_comp", {
    p_referrer: ref.referrer_business_id,
  });
  if (error) {
    console.error("refresh_referral_comp error", error.message);
    return;
  }
  // Ganhou ou perdeu a gratuidade: pausa ou retoma a cobrança na Stripe.
  await syncReferralBilling(ref.referrer_business_id as string);
}
