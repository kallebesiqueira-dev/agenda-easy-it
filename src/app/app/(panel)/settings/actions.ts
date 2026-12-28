"use server";

import { revalidatePath } from "next/cache";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { businessSettingsSchema } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

async function missingToPublish(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  businessId: string
): Promise<string[]> {
  const tr = await getT();
  const head = { count: "exact", head: true } as const;
  const [services, professionals, hours] = await Promise.all([
    supabase.from("services").select("id", head).eq("business_id", businessId).eq("item_type", "service").eq("active", true),
    supabase.from("professionals").select("id", head).eq("business_id", businessId).eq("active", true),
    supabase.from("business_hours").select("id", head).eq("business_id", businessId).eq("is_closed", false),
  ]);
  // Falha de leitura não pode impedir a publicação: só conta o que foi lido.
  const empty = (r: { count: number | null; error: unknown }) => !r.error && r.count === 0;
  return [
    empty(services) && tr("aggiungere un servizio", "add a service"),
    empty(professionals) && tr("aggiungere un professionista", "add a professional"),
    empty(hours) && tr("salvare gli orari", "save your hours"),
  ].filter((m): m is string => !!m);
}

export async function saveSettings(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = businessSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  for (const path of [parsed.data.logo_path, parsed.data.cover_path]) {
    if (path && !path.startsWith(`${ctx.business.id}/`)) {
      return { error: tr("Immagine non valida.", "Invalid image.") };
    }
  }

  const supabase = await createSupabaseServerClient();

  // Só ao PUBLICAR: uma página sem serviço, equipe ou horário não recebe
  // reservas. Quem já está no ar continua salvando normalmente.
  if (parsed.data.published && !ctx.business.published) {
    const missing = await missingToPublish(supabase, ctx.business.id);
    if (missing.length > 0) {
      return {
        error: tr(`Prima di pubblicare manca: ${missing.join(", ")}. Togli la spunta a "Pagina pubblicata" per salvare il resto adesso.`, `Before publishing you still need to: ${missing.join(", ")}. Untick "Page published" to save the rest now.`),
      };
    }
  }

  const { error } = await supabase
    .from("businesses")
    .update(parsed.data)
    .eq("id", ctx.business.id);

  if (error) {
    console.error("saveSettings error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }

  revalidatePath("/app/settings");
  revalidatePath("/app");
  revalidatePath(`/${ctx.business.slug}`); // página pública (ISR)
  return {};
}
