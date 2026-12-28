"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { phoneSchema } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

const importSchema = z
  .array(z.object({ name: z.string().trim().min(2).max(80), phone: phoneSchema }))
  .min(1, "Nessun cliente da importare.")
  .max(500, "Lista troppo lunga per un solo invio.");

/**
 * Importa um lote de clientes. Quem já está cadastrado (mesmo telefone) é
 * ignorado: a importação nunca altera nem apaga um cadastro existente.
 */
export async function importCustomers(
  contacts: { name: string; phone: string }[]
): Promise<{ error?: string; created?: number }> {
  const tr = await getT();
  const parsed = importSchema.safeParse(contacts);
  if (!parsed.success) return { error: zodError(parsed.error, tr) };
  const ctx = await getCurrentBusiness();
  if (!ctx?.isManager) return { error: tr("Solo il responsabile può importare clienti.", "Only a manager can import clients.") };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customers")
    .upsert(
      parsed.data.map((c) => ({ ...c, business_id: ctx.business.id })),
      { onConflict: "business_id,phone", ignoreDuplicates: true }
    )
    .select("id");
  if (error) {
    console.error("importCustomers error", error.code);
    return { error: tr("Importazione non riuscita. Riprova.", "Couldn't import. Please try again.") };
  }
  revalidatePath("/app/clienti");
  return { created: data?.length ?? 0 };
}
