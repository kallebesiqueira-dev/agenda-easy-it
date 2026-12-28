"use server";

/**
 * Server Actions do painel. Toda action é um endpoint público: valida a
 * entrada com Zod e deixa a RLS decidir o acesso (client do servidor com a
 * sessão do membro — nunca o admin).
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AppointmentStatus } from "@/types/database";
import { dateISOSchema, phoneSchema, uuidSchema } from "@/lib/validation";
import { formatDateTimeInTz, zonedTimeToUtc } from "@/lib/dates";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/notifications";
import { SITE_URL } from "@/lib/site";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { normalizeLang, trFor } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

export interface ActionResult {
  error?: string;
}

/** Transições permitidas por status atual — qualquer outra é rejeitada. */
const ALLOWED_FROM: Record<string, AppointmentStatus[]> = {
  cancelled: ["confirmed"],
  completed: ["confirmed"],
  no_show: ["confirmed"],
};

export async function setAppointmentStatus(
  appointmentId: string,
  target: string
): Promise<ActionResult> {
  const tr = await getT();
  const parsed = z
    .object({
      id: uuidSchema,
      target: z.enum(["cancelled", "completed", "no_show"]),
    })
    .safeParse({ id: appointmentId, target });
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status: parsed.data.target })
    .eq("id", parsed.data.id)
    .in("status", ALLOWED_FROM[parsed.data.target])
    .select("id");

  if (error) {
    console.error("setAppointmentStatus error", error);
    return { error: tr("Aggiornamento non riuscito. Riprova.", "Couldn't update. Please try again.") };
  }
  if (!data || data.length === 0) {
    return { error: tr("Lo stato di questo appuntamento è cambiato. Ricarica la pagina.", "This appointment's status has changed. Reload the page.") };
  }

  revalidatePath("/app");
  return {};
}

/**
 * Só o responsável (owner/manager): devolve um agendamento cancelado,
 * concluído ou com falta para "confirmado" (desfaz um clique errado).
 */
export async function reopenAppointment(appointmentId: string): Promise<ActionResult> {
  const tr = await getT();
  if (!uuidSchema.safeParse(appointmentId).success) return { error: tr("Dati non validi.", "Invalid data.") };
  const ctx = await getCurrentBusiness();
  if (!ctx?.isManager) return { error: tr("Solo il responsabile può riaprire gli appuntamenti.", "Only a manager can reopen appointments.") };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status: "confirmed" })
    .eq("id", appointmentId)
    .eq("business_id", ctx.business.id)
    .in("status", ["cancelled", "completed", "no_show"])
    .select("id");
  if (error) {
    if (error.code === "23P01") {
      return { error: tr("Questo orario è già occupato da un altro appuntamento del professionista.", "This time is already taken by another appointment.") };
    }
    console.error("reopenAppointment error", error.code);
    return { error: tr("Non riesco a riaprirlo. Riprova.", "Couldn't reopen it. Please try again.") };
  }
  if (!data || data.length === 0) return { error: tr("Lo stato di questo appuntamento è cambiato. Ricarica la pagina.", "This appointment's status has changed. Reload the page.") };

  revalidatePath("/app");
  return {};
}

/**
 * Marca que o lembrete foi aberto no WhatsApp (dono, ou o próprio
 * profissional: a RLS decide). Quem envia é a pessoa, no WhatsApp dela.
 */
export async function markWhatsappReminder(appointmentId: string): Promise<ActionResult> {
  const tr = await getT();
  if (!uuidSchema.safeParse(appointmentId).success) return { error: tr("Dati non validi.", "Invalid data.") };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ whatsapp_reminded_at: new Date().toISOString() })
    .eq("id", appointmentId)
    .eq("status", "confirmed")
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("markWhatsappReminder error", error.code);
    return { error: tr("Non riesco a segnarlo.", "Couldn't mark it.") };
  }
  return {};
}

const rescheduleSchema = z.object({
  appointmentId: uuidSchema,
  professionalId: uuidSchema,
  date: dateISOSchema,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Orario non valido."),
});

/**
 * Remarca um confirmado mantendo serviço, valor e duração. O dono pode trocar
 * o profissional; o funcionário só remarca os próprios. Como no lançamento
 * manual, ignora expediente e bloqueios, mas nunca sobrepõe outro confirmado.
 */
export async function rescheduleAppointment(input: {
  appointmentId: string;
  professionalId: string;
  date: string;
  time: string;
}): Promise<ActionResult & { when?: string; emailed?: boolean }> {
  const tr = await getT();
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) return { error: zodError(parsed.error, tr) };
  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta. Accedi di nuovo.", "Session expired. Please sign in again.") };
  const { business } = ctx;
  const v = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("appointments")
    .select(
      "id, starts_at, ends_at, professional_id, customer_email, lang, cancel_token, customer:customers(name), service:services(name)"
    )
    .eq("id", v.appointmentId)
    .eq("business_id", business.id)
    .eq("status", "confirmed")
    .maybeSingle();
  const current = data as unknown as {
    id: string;
    starts_at: string;
    ends_at: string;
    professional_id: string;
    customer_email: string | null;
    lang: string | null;
    cancel_token: string;
    customer: { name: string } | null;
    service: { name: string } | null;
  } | null;
  if (!current) return { error: tr("Lo stato di questo appuntamento è cambiato. Ricarica la pagina.", "This appointment's status has changed. Reload the page.") };

  if (v.professionalId !== current.professional_id) {
    if (!ctx.isManager) return { error: tr("Solo il responsabile può cambiare professionista.", "Only a manager can change the professional.") };
    const { data: professional } = await supabase
      .from("professionals")
      .select("id")
      .eq("id", v.professionalId)
      .eq("business_id", business.id)
      .is("archived_at", null)
      .maybeSingle();
    if (!professional) return { error: tr("Professionista non trovato.", "Professional not found.") };
  }

  const startsAt = zonedTimeToUtc(v.date, v.time, business.timezone);
  if (startsAt.getTime() <= Date.now()) return { error: tr("Scegli un orario non ancora passato.", "Choose a time that hasn't passed.") };
  const duration = new Date(current.ends_at).getTime() - new Date(current.starts_at).getTime();
  const moved = startsAt.getTime() !== new Date(current.starts_at).getTime();
  if (!moved && v.professionalId === current.professional_id) {
    return { error: tr("Scegli un giorno, un orario o un professionista diverso.", "Choose a different day, time or professional.") };
  }

  const { data: updated, error } = await supabase
    .from("appointments")
    .update({
      starts_at: startsAt.toISOString(),
      ends_at: new Date(startsAt.getTime() + duration).toISOString(),
      professional_id: v.professionalId,
      // Horário novo, lembretes novos.
      ...(moved && { reminded_at: null, reminded_2h_at: null, whatsapp_reminded_at: null }),
    })
    .eq("id", current.id)
    .eq("status", "confirmed")
    .select("id");
  if (error) {
    if (error.code === "23P01") {
      return { error: tr("Questo professionista ha già un appuntamento a quest'ora.", "This professional already has an appointment at that time.") };
    }
    console.error("rescheduleAppointment error", error.code);
    return { error: tr("Non riesco a spostarlo. Riprova.", "Couldn't reschedule. Please try again.") };
  }
  if (!updated?.length) return { error: tr("Lo stato di questo appuntamento è cambiato. Ricarica la pagina.", "This appointment's status has changed. Reload the page.") };

  const when = formatDateTimeInTz(startsAt.toISOString(), business.timezone, tr.lang);
  let emailed = false;
  if (moved && current.customer_email) {
    // Nella lingua che il cliente ha usato per prenotare.
    const tr = trFor(normalizeLang(current.lang));
    const when = formatDateTimeInTz(startsAt.toISOString(), business.timezone, tr.lang);
    emailed = await sendEmail({
        to: current.customer_email,
        subject: tr(`Appuntamento spostato: ${current.service?.name ?? "il tuo orario"} — ${business.name}`, `Appointment moved: ${current.service?.name ?? "your appointment"} — ${business.name}`),
        html: emailLayout(tr(`Ciao ${current.customer?.name ?? ""}! Il tuo orario è cambiato`, `Hi ${current.customer?.name ?? ""}! Your time has changed`), [
          { raw: tr(`<strong>${escapeHtml(current.service?.name ?? tr("Il tuo appuntamento", "Your appointment"))}</strong> da <strong>${escapeHtml(business.name)}</strong> ora è <strong>${when}</strong>.`, `<strong>${escapeHtml(current.service?.name ?? tr("Il tuo appuntamento", "Your appointment"))}</strong> at <strong>${escapeHtml(business.name)}</strong> is now <strong>${when}</strong>.`) },
          { raw: tr(`Non puoi a quest'ora? <a href="${SITE_URL}/annulla/${encodeURIComponent(current.id)}?t=${encodeURIComponent(current.cancel_token)}">Annulla da qui</a> (fino a 2 ore prima).`, `Can't make it? <a href="${SITE_URL}/annulla/${encodeURIComponent(current.id)}?t=${encodeURIComponent(current.cancel_token)}">Cancel here</a> (up to 2 hours before).`) },
        ], tr.lang),
      });
  }
  // Sem revalidatePath: o card precisa continuar na tela para avisar o cliente;
  // a página é atualizada ao fechar.
  return { when, emailed };
}

const manualSchema = z.object({
  professionalId: uuidSchema,
  serviceId: uuidSchema,
  date: dateISOSchema,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Orario non valido."),
  customerName: z.string().trim().min(2, "Scrivi il nome del cliente.").max(80),
  customerPhone: phoneSchema,
});

/**
 * Só o responsável: lança um agendamento na agenda de qualquer profissional
 * (cliente no balcão, por telefone, encaixe). Ignora o expediente de
 * propósito — quem manda é o dono —, mas nunca sobrepõe outro confirmado do
 * mesmo profissional (a exclusion constraint do banco decide).
 */
export async function createManualAppointment(input: {
  professionalId: string;
  serviceId: string;
  date: string;
  time: string;
  customerName: string;
  customerPhone: string;
}): Promise<ActionResult> {
  const tr = await getT();
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return { error: zodError(parsed.error, tr) };
  const ctx = await getCurrentBusiness();
  if (!ctx?.isManager) return { error: tr("Solo il responsabile può creare appuntamenti da qui.", "Only a manager can create appointments here.") };
  const { business } = ctx;
  const v = parsed.data;

  const supabase = await createSupabaseServerClient();
  const [{ data: service }, { data: professional }] = await Promise.all([
    supabase
      .from("services")
      .select("id, price_minor, duration_minutes")
      .eq("id", v.serviceId)
      .eq("business_id", business.id)
      .eq("item_type", "service")
      .maybeSingle(),
    supabase
      .from("professionals")
      .select("id")
      .eq("id", v.professionalId)
      .eq("business_id", business.id)
      .is("archived_at", null)
      .maybeSingle(),
  ]);
  if (!service) return { error: tr("Servizio non trovato.", "Service not found.") };
  if (!professional) return { error: tr("Professionista non trovato.", "Professional not found.") };

  const startsAt = zonedTimeToUtc(v.date, v.time, business.timezone);
  const endsAt = new Date(startsAt.getTime() + service.duration_minutes * 60_000);

  // Cliente identificado pelo telefone; se já existe, mantém o cadastro.
  let customerId: string | null = null;
  const { data: existing } = await supabase
    .from("customers")
    .select("id")
    .eq("business_id", business.id)
    .eq("phone", v.customerPhone)
    .maybeSingle();
  if (existing) {
    customerId = existing.id;
  } else {
    const { data: created, error: custError } = await supabase
      .from("customers")
      .insert({ business_id: business.id, name: v.customerName, phone: v.customerPhone })
      .select("id")
      .single();
    if (custError || !created) {
      console.error("createManualAppointment customer error", custError?.code);
      return { error: tr("Non riesco a salvare il cliente.", "Couldn't save the client.") };
    }
    customerId = created.id;
  }

  const { error } = await supabase.from("appointments").insert({
    business_id: business.id,
    customer_id: customerId,
    professional_id: v.professionalId,
    service_id: v.serviceId,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status: "confirmed",
    service_price_minor: service.price_minor,
  });
  if (error) {
    if (error.code === "23P01") {
      return { error: tr("Questo professionista ha già un appuntamento a quest'ora.", "This professional already has an appointment at that time.") };
    }
    console.error("createManualAppointment error", error.code);
    return { error: tr("Non riesco a creare l'appuntamento.", "Couldn't create the appointment.") };
  }

  revalidatePath("/app");
  revalidatePath("/app/admin");
  return {};
}
