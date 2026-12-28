"use server";

/**
 * Easy Rewards (cashback) — FASE 9, recurso Premium. Config da empresa e
 * resgate manual (FIFO sobre os créditos vivos). Só managers; além disso o
 * negócio precisa ter Premium (hasPremium).
 */

import { revalidatePath } from "next/cache";
import type { CashbackCredit } from "@/types/database";
import { hasPremium } from "@/lib/billing";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  cashbackConfigSchema,
  cashbackRedeemSchema,
  vipConfigSchema,
} from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

/** Manager + Premium (grandfathered/comped/assinatura premium). */
async function premiumManager() {
  const tr = await getT();
  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };
  if (!ctx.isManager) return { error: tr("Solo per chi gestisce l'attività.", "Managers only.") };
  const supabase = await createSupabaseServerClient();
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_tier")
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  if (!hasPremium(ctx.business, sub)) {
    return { error: tr("Funzione disponibile nel piano Premium.", "Available on the Premium plan.") };
  }
  return { ctx, supabase };
}

export async function saveCashbackConfig(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = cashbackConfigSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
  const guard = await premiumManager();
  if ("error" in guard) return guard;
  const { ctx, supabase } = guard;

  const { error } = await supabase.from("cashback_config").upsert({
    business_id: ctx.business.id,
    ...parsed.data,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("saveCashbackConfig error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }
  revalidatePath("/app/rewards");
  return {};
}

export async function saveVipConfig(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = vipConfigSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
  const guard = await premiumManager();
  if ("error" in guard) return guard;
  const { ctx, supabase } = guard;

  const { error } = await supabase.from("vip_config").upsert({
    business_id: ctx.business.id,
    ...parsed.data,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("saveVipConfig error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }
  revalidatePath("/app/rewards");
  return {};
}

export async function redeemCashback(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = cashbackRedeemSchema.safeParse(input);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };
  const guard = await premiumManager();
  if ("error" in guard) return guard;
  const { ctx, supabase } = guard;

  const nowISO = new Date().toISOString();
  // Créditos vivos, mais antigos / que expiram antes primeiro (FIFO).
  const { data: creditsData } = await supabase
    .from("cashback_credits")
    .select("id, remaining_minor, expires_at, earned_at")
    .eq("business_id", ctx.business.id)
    .eq("customer_id", parsed.data.customer_id)
    .gt("remaining_minor", 0)
    .or(`expires_at.is.null,expires_at.gt.${nowISO}`)
    .order("expires_at", { ascending: true, nullsFirst: false })
    .order("earned_at", { ascending: true });

  const credits = (creditsData ?? []) as Pick<
    CashbackCredit,
    "id" | "remaining_minor" | "expires_at" | "earned_at"
  >[];
  const balance = credits.reduce((s, c) => s + c.remaining_minor, 0);
  if (parsed.data.amount_minor > balance) {
    return { error: tr("Saldo cashback insufficiente.", "Not enough cashback balance.") };
  }

  // Consome FIFO, debitando remaining_minor de cada crédito.
  let left = parsed.data.amount_minor;
  for (const c of credits) {
    if (left <= 0) break;
    const take = Math.min(c.remaining_minor, left);
    const { error: updErr } = await supabase
      .from("cashback_credits")
      .update({ remaining_minor: c.remaining_minor - take })
      .eq("id", c.id)
      .eq("business_id", ctx.business.id);
    if (updErr) {
      console.error("redeemCashback debit error", updErr);
      return { error: tr("Non riesco a usarlo. Riprova.", "Couldn't redeem it. Please try again.") };
    }
    left -= take;
  }

  const { error: redErr } = await supabase.from("cashback_redemptions").insert({
    business_id: ctx.business.id,
    customer_id: parsed.data.customer_id,
    amount_minor: parsed.data.amount_minor,
    note: parsed.data.note,
    recorded_by: ctx.userId,
  });
  if (redErr) {
    console.error("redeemCashback insert error", redErr);
    return { error: tr("Utilizzo registrato solo in parte: controlla il saldo.", "Only partly recorded: check the balance.") };
  }

  revalidatePath("/app/rewards");
  revalidatePath(`/app/clienti/${parsed.data.customer_id}`);
  return {};
}
