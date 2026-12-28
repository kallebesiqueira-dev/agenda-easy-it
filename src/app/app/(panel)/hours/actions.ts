"use server";

/**
 * Horário de funcionamento (1 linha por dia, upsert) e pausas gerais do
 * negócio (professional_id null — valem para toda a equipe, ex.: almoço).
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { shiftDateISO, todayInTz, zonedTimeToUtc } from "@/lib/dates";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  businessHourInputSchema,
  dateISOSchema,
  shiftInputSchema,
  uuidSchema,
} from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

const weekSchema = z.array(businessHourInputSchema).length(7);

export async function saveBusinessHours(
  hours: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = weekSchema.safeParse(hours);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("business_hours").upsert(
    parsed.data.map((h) => ({ ...h, business_id: ctx.business.id })),
    { onConflict: "business_id,weekday" }
  );
  if (error) {
    console.error("saveBusinessHours error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }

  revalidatePath("/app/hours");
  return {};
}

export async function addBreak(input: {
  weekday: number;
  starts_at: string;
  ends_at: string;
  /** null/ausente = pausa geral (toda a equipe) */
  professional_id?: string | null;
}): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = shiftInputSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
  const professionalId = input.professional_id ?? null;
  if (professionalId !== null && !uuidSchema.safeParse(professionalId).success) {
    return { error: tr("Dati non validi.", "Invalid data.") };
  }

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();
  if (professionalId !== null) {
    const { data: pro } = await supabase
      .from("professionals")
      .select("id")
      .eq("id", professionalId)
      .eq("business_id", ctx.business.id)
      .maybeSingle();
    if (!pro) return { error: tr("Professionista non valido.", "Invalid professional.") };
  }
  const { error } = await supabase.from("breaks").insert({
    ...parsed.data,
    business_id: ctx.business.id,
    professional_id: professionalId,
  });
  if (error) {
    console.error("addBreak error", error);
    return { error: tr("Non riesco ad aggiungere la pausa.", "Couldn't add the break.") };
  }

  revalidatePath("/app/hours");
  return {};
}

export async function deleteBreak(
  breakId: string
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = uuidSchema.safeParse(breakId);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("breaks")
    .delete()
    .eq("id", parsed.data)
    .eq("business_id", ctx.business.id);
  if (error) {
    console.error("deleteBreak error", error);
    return { error: tr("Non riesco a togliere la pausa.", "Couldn't remove the break.") };
  }

  revalidatePath("/app/hours");
  return {};
}

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Orario non valido.");
const timeOffSchema = z
  .object({
    professional_id: uuidSchema.nullable(),
    starts_on: dateISOSchema,
    ends_on: dateISOSchema,
    starts_at: hhmm.nullable(),
    ends_at: hhmm.nullable(),
    reason: z.string().trim().min(1).max(60).nullable(),
  })
  .refine((v) => v.ends_on >= v.starts_on, "La data finale deve essere dopo quella iniziale.")
  .refine((v) => v.ends_on <= shiftDateISO(v.starts_on, 366), "Blocca al massimo un anno alla volta.")
  .refine((v) => (v.starts_at === null) === (v.ends_at === null), "Indica inizio e fine.")
  .refine((v) => !v.starts_at || !v.ends_at || v.starts_at < v.ends_at, "La fine deve essere dopo l'inizio.")
  .refine((v) => !v.starts_at || v.starts_on === v.ends_on, "Per bloccare alcune ore, scegli un solo giorno.");

/**
 * Bloqueia um período. Não cancela nada: devolve os dias que já têm cliente
 * confirmado, para o dono remarcar ou avisar.
 */
export async function addTimeOff(
  input: z.input<typeof timeOffSchema>
): Promise<{ error?: string; conflictDays?: string[] }> {
  const tr = await getT();
  const parsed = timeOffSchema.safeParse(input);
  if (!parsed.success) return { error: zodError(parsed.error, tr) };
  const ctx = await getCurrentBusiness();
  if (!ctx?.isManager) return { error: tr("Solo il responsabile può bloccare date.", "Only a manager can block dates.") };
  const { business } = ctx;
  const v = parsed.data;
  if (v.ends_on < todayInTz(business.timezone)) return { error: tr("Questa data è già passata.", "This date has already passed.") };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("time_off").insert({ ...v, business_id: business.id });
  if (error) {
    console.error("addTimeOff error", error.code);
    return { error: tr("Non riesco a bloccare. Riprova.", "Couldn't block it. Please try again.") };
  }

  const from = zonedTimeToUtc(v.starts_on, v.starts_at ?? "00:00", business.timezone);
  const to = v.ends_at
    ? zonedTimeToUtc(v.ends_on, v.ends_at, business.timezone)
    : zonedTimeToUtc(shiftDateISO(v.ends_on, 1), "00:00", business.timezone);
  let query = supabase
    .from("appointments")
    .select("starts_at")
    .eq("business_id", business.id)
    .eq("status", "confirmed")
    .gt("ends_at", from.toISOString())
    .gt("starts_at", new Date().toISOString())
    .lt("starts_at", to.toISOString())
    .order("starts_at");
  if (v.professional_id) query = query.eq("professional_id", v.professional_id);
  const { data } = await query;
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: business.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  revalidatePath("/app/hours");
  return {
    conflictDays: [...new Set((data ?? []).map((a) => day.format(new Date(a.starts_at))))],
  };
}

export async function deleteTimeOff(id: string): Promise<{ error?: string }> {
  const tr = await getT();
  if (!uuidSchema.safeParse(id).success) return { error: tr("Dati non validi.", "Invalid data.") };
  const ctx = await getCurrentBusiness();
  if (!ctx?.isManager) return { error: tr("Solo il responsabile può sbloccare date.", "Only a manager can unblock dates.") };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("time_off")
    .delete()
    .eq("id", id)
    .eq("business_id", ctx.business.id);
  if (error) {
    console.error("deleteTimeOff error", error.code);
    return { error: tr("Non riesco a sbloccare la data.", "Couldn't unblock the date.") };
  }
  revalidatePath("/app/hours");
  return {};
}
