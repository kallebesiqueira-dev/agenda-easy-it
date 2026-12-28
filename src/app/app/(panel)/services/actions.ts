"use server";

/**
 * CRUD de serviços. Exclusão não existe: agendamentos passados referenciam o
 * serviço (FK restrict) — desativar tira da página pública e preserva o
 * histórico.
 */

import { revalidatePath } from "next/cache";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { serviceInputSchema, uuidSchema } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

export interface SaveServiceInput {
  id?: string;
  name: string;
  description: string | null;
  price_minor: number | null;
  duration_minutes: number;
  active: boolean;
  image_path: string | null;
}

export async function saveService(
  input: SaveServiceInput
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = serviceInputSchema
    .extend({ id: uuidSchema.optional() })
    .safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  // Imagem precisa estar na pasta deste negócio no Storage
  if (
    parsed.data.image_path &&
    !parsed.data.image_path.startsWith(`${ctx.business.id}/`)
  ) {
    return { error: tr("Immagine non valida.", "Invalid image.") };
  }

  const supabase = await createSupabaseServerClient();
  const { id, ...fields } = parsed.data;

  const { error } = id
    ? await supabase
        .from("services")
        .update(fields)
        .eq("id", id)
        .eq("business_id", ctx.business.id)
    : await supabase
        .from("services")
        .insert({ ...fields, business_id: ctx.business.id });

  if (error) {
    console.error("saveService error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }

  revalidatePath("/app/services");
  revalidatePath(`/${ctx.business.slug}`); // página pública (ISR)
  return {};
}
