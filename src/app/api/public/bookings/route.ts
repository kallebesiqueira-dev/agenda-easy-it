/**
 * POST /api/public/bookings — cria a reserva pública já confirmada.
 *
 * Fluxo: valida entrada (Zod) → recalcula disponibilidade no servidor →
 * escolhe o profissional ("qualquer disponível" quando null) → RPC atômica
 * create_booking (service role; a exclusion constraint do banco decide
 * corridas de último milissegundo). Pagamento é no local, direto com o negócio.
 */

import { after } from "next/server";
import type { BookingResult } from "@/types/database";
import { publicBookingSchema } from "@/lib/validation";
import { formatDateTimeInTz, zonedTimeToUtc } from "@/lib/dates";
import { AvailabilityError, getDayAvailability } from "@/lib/availability/query";
import { SITE_URL } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { emailLayout, escapeHtml, getOwnerEmail, sendEmail } from "@/lib/notifications";
import { getT } from "@/lib/i18n/server";
import { trFor } from "@/lib/i18n";

/** Reservas futuras confirmadas por telefone no mesmo negócio. */
const MAX_UPCOMING_PER_PHONE = 3;

// Limite por IP (melhor esforço: vale por instância serverless). Barra scripts
// que tentam lotar a agenda de um negócio em sequência.
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_ATTEMPTS = 10;
const ipAttempts = new Map<string, { count: number; reset: number }>();

function clientIp(request: Request): string {
  // Na Vercel, x-real-ip é definido pela borda (não vem do cliente).
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ??
    "unknown"
  );
}

function ipRateLimited(ip: string): boolean {
  const now = Date.now();
  if (ipAttempts.size > 5000) {
    for (const [key, entry] of ipAttempts) if (entry.reset < now) ipAttempts.delete(key);
  }
  const entry = ipAttempts.get(ip);
  if (!entry || entry.reset < now) {
    ipAttempts.set(ip, { count: 1, reset: now + IP_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > IP_MAX_ATTEMPTS;
}

const RPC_ERROR_STATUS: Record<string, number> = {
  business_not_found: 404,
  service_not_found: 404,
  professional_not_found: 404,
  slot_in_past: 409,
  slot_taken: 409,
};

/** Aviso de nova reserva ao dono. Falha aqui nunca afeta a reserva. */
async function notifyOwner(info: {
  businessId: string;
  timezone: string;
  serviceId: string;
  professionalId: string;
  startsAt: string;
  customerName: string;
}): Promise<void> {
  // Al titolare si scrive in italiano, qualunque sia la lingua del cliente.
  const tr = trFor("it");
  try {
    const supabase = createSupabaseAdminClient();
    const [to, service, professional] = await Promise.all([
      getOwnerEmail(info.businessId),
      supabase.from("services").select("name").eq("id", info.serviceId).maybeSingle(),
      supabase
        .from("professionals")
        .select("display_name")
        .eq("id", info.professionalId)
        .maybeSingle(),
    ]);
    if (!to) return;
    const when = formatDateTimeInTz(info.startsAt, info.timezone);
    await sendEmail({
      to,
      subject: tr(`Nuova prenotazione: ${when}`, `New booking: ${when}`),
      html: emailLayout(tr("Hai una nuova prenotazione", "You have a new booking"), [
        tr(`Cliente: ${info.customerName}`, `Client: ${info.customerName}`),
        tr(`Servizio: ${service.data?.name ?? "—"}`, `Service: ${service.data?.name ?? "—"}`),
        tr(`Professionista: ${professional.data?.display_name ?? "—"}`, `Professional: ${professional.data?.display_name ?? "—"}`),
        tr(`Quando: ${when}`, `When: ${when}`),
        { raw: `<a href="${SITE_URL}/app">Apri l'agenda</a>` },
      ]),
    });
  } catch (err) {
    console.error("notifyOwner error", err);
  }
}

export async function POST(request: Request) {
  const tr = await getT();
  if (ipRateLimited(clientIp(request))) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = publicBookingSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "invalid_input", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }
  const input = parsed.data;

  const supabase = createSupabaseAdminClient();

  const { data: business } = await supabase
    .from("businesses")
    .select("id, name, timezone")
    .eq("slug", input.business_slug)
    .eq("published", true)
    .maybeSingle();
  if (!business) {
    return Response.json({ error: "business_not_found" }, { status: 404 });
  }

  // Um mesmo telefone não pode acumular reservas futuras sem limite (antes,
  // um script lotava a agenda inteira de um negócio).
  const { data: existingCustomer } = await supabase
    .from("customers")
    .select("id")
    .eq("business_id", business.id)
    .eq("phone", input.customer_phone)
    .maybeSingle();
  if (existingCustomer) {
    const { count } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .eq("customer_id", existingCustomer.id)
      .eq("status", "confirmed")
      .gt("starts_at", new Date().toISOString());
    if ((count ?? 0) >= MAX_UPCOMING_PER_PHONE) {
      return Response.json({ error: "too_many_bookings" }, { status: 429 });
    }
  }

  // Revalidação no servidor: o horário pedido precisa estar entre os slots
  // que o motor oferece AGORA (cobre expediente, pausas, antecedência mínima).
  let slots;
  try {
    slots = await getDayAvailability({
      business_slug: input.business_slug,
      service_id: input.service_id,
      professional_id: input.professional_id,
      date: input.date,
    });
  } catch (err) {
    if (err instanceof AvailabilityError) {
      return Response.json({ error: err.code }, { status: 404 });
    }
    throw err;
  }

  const requestedStartIso = zonedTimeToUtc(
    input.date,
    input.start_time,
    business.timezone
  ).toISOString();

  const matching = slots.filter((s) => s.starts_at === requestedStartIso);
  if (matching.length === 0) {
    return Response.json({ error: "slot_unavailable" }, { status: 409 });
  }
  // "Qualquer disponível": primeiro profissional livre no horário.
  const professionalId = input.professional_id ?? matching[0].professional_id;

  const { data, error } = await supabase.rpc("create_booking", {
    p_business_slug: input.business_slug,
    p_service_id: input.service_id,
    p_professional_id: professionalId,
    p_starts_at: requestedStartIso,
    p_customer_name: input.customer_name,
    p_customer_phone: input.customer_phone,
  });

  if (error) {
    const code = Object.keys(RPC_ERROR_STATUS).find((c) =>
      error.message.includes(c)
    );
    if (code) {
      return Response.json({ error: code }, { status: RPC_ERROR_STATUS[code] });
    }
    console.error("create_booking error", error);
    return Response.json({ error: "internal_error" }, { status: 500 });
  }

  const booking = data as BookingResult;

  // Complementos pós-reserva (não podem falhar a resposta): cancel_token
  // para o link de cancelamento, confirmação por e-mail AO CLIENTE (quando
  // informado) e aviso ao dono (depois da resposta, sem atrasar o cliente).
  after(() =>
    notifyOwner({
      businessId: business.id,
      timezone: business.timezone,
      serviceId: input.service_id,
      professionalId,
      startsAt: booking.starts_at,
      customerName: input.customer_name,
    })
  );

  try {
    const { data: appt } = await supabase
      .from("appointments")
      .select("cancel_token")
      .eq("id", booking.appointment_id)
      .single();
    booking.cancel_token = appt?.cancel_token ?? "";

    // La lingua scelta dal cliente vale anche per i promemoria. SEC-001: l'e-mail
    // resta sulla PRENOTAZIONE, non sovrascrive la scheda del cliente.
    await supabase
      .from("appointments")
      .update({ lang: tr.lang, ...(input.customer_email && { customer_email: input.customer_email }) })
      .eq("id", booking.appointment_id);

    if (input.customer_email) {
      const { data: service } = await supabase
        .from("services")
        .select("name")
        .eq("id", input.service_id)
        .single();
      const when = formatDateTimeInTz(booking.starts_at, business.timezone, tr.lang);
      const cancelUrl = `${SITE_URL}/annulla/${encodeURIComponent(booking.appointment_id)}?t=${encodeURIComponent(booking.cancel_token)}`;
      await sendEmail({
        to: input.customer_email,
        subject: tr(`Prenotazione confermata: ${service?.name ?? tr("servizio", "service")} — ${business.name}`, `Booking confirmed: ${service?.name ?? tr("servizio", "service")} — ${business.name}`),
        html: emailLayout(tr(`Prenotazione confermata, ${input.customer_name}!`, `Booking confirmed, ${input.customer_name}!`), [
          { raw: tr(`<strong>${escapeHtml(service?.name ?? "")}</strong> da <strong>${escapeHtml(business.name)}</strong>: <strong>${when}</strong>.`, `<strong>${escapeHtml(service?.name ?? "")}</strong> at <strong>${escapeHtml(business.name)}</strong>: <strong>${when}</strong>.`) },
          tr("Paghi sul posto, direttamente all'attività.", "You pay on site, directly to the business."),
          { raw: tr(`Un imprevisto? <a href="${cancelUrl}">Annulla da qui</a> (fino a 2 ore prima).`, `Change of plans? <a href="${cancelUrl}">Cancel here</a> (up to 2 hours before).`) },
        ], tr.lang),
      });
    }
  } catch (err) {
    console.error("pos-booking extras error", err);
  }

  return Response.json({ booking }, { status: 201 });
}
