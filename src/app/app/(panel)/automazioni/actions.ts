"use server";

/**
 * Config das automações (radar). Premium + manager. Não dispara mensagens:
 * só guarda quais sinais ligar e os limiares usados pelo radar e pelo digest.
 */

import { revalidatePath } from "next/cache";
import { hasPremium } from "@/lib/billing";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { automationConfigSchema } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

export async function saveAutomationConfig(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = automationConfigSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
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

  const { error } = await supabase.from("automation_config").upsert({
    business_id: ctx.business.id,
    ...parsed.data,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("saveAutomationConfig error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }
  revalidatePath("/app/automazioni");
  return {};
}
