"use server";

/**
 * Cancelamento pelo próprio cliente, autenticado pelo cancel_token (link
 * secreto entregue na reserva). Regra: até 2h antes do início.
 */

import { z } from "zod";
import { formatDateTimeInTz } from "@/lib/dates";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  emailLayout,
  escapeHtml,
  getOwnerEmail,
  sendEmail,
} from "@/lib/notifications";
import { uuidSchema } from "@/lib/validation";
import { trFor } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";

const MIN_CANCEL_HOURS = 2;

const inputSchema = z.object({ id: uuidSchema, token: uuidSchema });

export async function cancelBookingPublic(
  id: string,
  token: string
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = inputSchema.safeParse({ id, token });
  if (!parsed.success) return { error: tr("Link non valido.", "Invalid link.") };

  const supabase = createSupabaseAdminClient();
  const cutoff = new Date(
    Date.now() + MIN_CANCEL_HOURS * 60 * 60 * 1000
  ).toISOString();

  const { data: cancelled, error } = await supabase
    .from("appointments")
    .update({ status: "cancelled" })
    .eq("id", parsed.data.id)
    .eq("cancel_token", parsed.data.token)
    .eq("status", "confirmed")
    .gt("starts_at", cutoff)
    .select(
      "starts_at, business:businesses(id, name, timezone), service:services(name), customer:customers(name, phone)"
    )
    .maybeSingle();

  if (error) {
    console.error("cancelBookingPublic error", error);
    return { error: tr("Annullamento non riuscito. Riprova.", "Couldn't cancel. Please try again.") };
  }
  if (!cancelled) {
    return {
      error: tr(`Annullamento non riuscito: si può annullare fino a ${MIN_CANCEL_HOURS}h prima (oppure la prenotazione è già chiusa).`, `Couldn't cancel: you can cancel up to ${MIN_CANCEL_HOURS}h before (or the booking is already closed).`),
    };
  }

  // Avisa o dono (best-effort)
  try {
    const rec = cancelled as unknown as {
      starts_at: string;
      business: { id: string; name: string; timezone: string } | null;
      service: { name: string } | null;
      customer: { name: string; phone: string } | null;
    };
    const ownerEmail = rec.business ? await getOwnerEmail(rec.business.id) : null;
    if (ownerEmail && rec.business) {
      // Al titolare si scrive in italiano, qualunque sia la lingua del cliente.
      const tr = trFor("it");
      const when = formatDateTimeInTz(rec.starts_at, rec.business.timezone);
      await sendEmail({
        to: ownerEmail,
        subject: tr(`Prenotazione annullata dal cliente — ${when}`, `Booking cancelled by client — ${when}`),
        html: emailLayout(tr(`Annullamento da ${rec.business.name}`, `Cancellation at ${rec.business.name}`), [
          { raw: tr(`<strong>${escapeHtml(rec.customer?.name ?? tr("Cliente", "Client"))}</strong> (${escapeHtml(rec.customer?.phone ?? "")}) ha annullato <strong>${escapeHtml(rec.service?.name ?? "")}</strong> di ${when}.`, `<strong>${escapeHtml(rec.customer?.name ?? tr("Cliente", "Client"))}</strong> (${escapeHtml(rec.customer?.phone ?? "")}) cancelled <strong>${escapeHtml(rec.service?.name ?? "")}</strong> on ${when}.`) },
          tr("L'orario è di nuovo libero sulla tua pagina.", "The time is free again on your page."),
        ]),
      });
    }
  } catch (err) {
    console.error("cancel notify error", err);
  }

  return {};
}
