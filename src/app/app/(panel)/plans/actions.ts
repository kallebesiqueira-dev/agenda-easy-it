"use server";

/**
 * CRUD de planos e promoções. São cards informativos da página pública
 * (sem cobrança automática) — o fechamento acontece pelo WhatsApp/no local,
 * então exclusão definitiva é permitida.
 */

import { revalidatePath } from "next/cache";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { planInputSchema, uuidSchema } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

export interface SavePlanInput {
  id?: string;
  name: string;
  description: string | null;
  price_minor: number | null;
  price_suffix: string | null;
  badge: string | null;
  features: string[];
  active: boolean;
  sort_order: number;
}

export async function savePlan(
  input: SavePlanInput
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = planInputSchema
    .extend({ id: uuidSchema.optional() })
    .safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();
  const { id, name, ...fields } = parsed.data;
  const row = { ...fields, title: name }; // nel database la colonna è "title"

  const { error } = id
    ? await supabase
        .from("plans")
        .update(row)
        .eq("id", id)
        .eq("business_id", ctx.business.id)
    : await supabase
        .from("plans")
        .insert({ ...row, business_id: ctx.business.id });

  if (error) {
    console.error("savePlan error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }

  revalidatePath("/app/plans");
  revalidatePath(`/${ctx.business.slug}`); // página pública (ISR)
  return {};
}

export async function deletePlan(id: string): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("plans")
    .delete()
    .eq("id", parsed.data)
    .eq("business_id", ctx.business.id);

  if (error) {
    console.error("deletePlan error", error);
    return { error: tr("Eliminazione non riuscita. Riprova.", "Couldn't delete. Please try again.") };
  }

  revalidatePath("/app/plans");
  revalidatePath(`/${ctx.business.slug}`); // página pública (ISR)
  return {};
}
