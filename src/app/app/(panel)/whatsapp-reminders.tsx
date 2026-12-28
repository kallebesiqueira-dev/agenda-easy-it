import { formatTimeInTz, shiftDateISO, zonedTimeToUtc } from "@/lib/dates";
import { SITE_URL } from "@/lib/site";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { reminderDayLabel, reminderTarget, whatsappReminderLink } from "@/lib/whatsapp-reminder";
import { RemindersList } from "./reminders-list";
import { getT } from "@/lib/i18n/server";

/** Confirmados do dia a lembrar, com a mensagem pronta. A RLS limita ao que a pessoa pode ver. */
export async function WhatsappReminders({
  business,
  viewingISO,
  todayISO,
  professionalId,
}: {
  business: { id: string; name: string; timezone: string; address: string | null };
  viewingISO: string;
  todayISO: string;
  professionalId: string | null;
}) {
  const tr = await getT();
  const target = reminderTarget(viewingISO, todayISO);
  if (!target) return null;

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("appointments")
    .select(
      `id, starts_at, cancel_token, customer_email, whatsapp_reminded_at,
       customer:customers(name, phone), service:services(name),
       professional:professionals(display_name)`
    )
    .eq("business_id", business.id)
    .eq("status", "confirmed")
    .gte("starts_at", zonedTimeToUtc(target, "00:00", business.timezone).toISOString())
    .lt("starts_at", zonedTimeToUtc(shiftDateISO(target, 1), "00:00", business.timezone).toISOString())
    .order("starts_at");
  if (professionalId) query = query.eq("professional_id", professionalId);
  const { data, error } = await query;
  if (error) {
    console.error("whatsapp reminders error", error.code);
    return null;
  }

  const dayLabel = reminderDayLabel(target, todayISO, tr);
  const items = ((data ?? []) as unknown as {
    id: string;
    starts_at: string;
    cancel_token: string;
    customer_email: string | null;
    whatsapp_reminded_at: string | null;
    customer: { name: string; phone: string } | null;
    service: { name: string } | null;
    professional: { display_name: string } | null;
  }[]).flatMap((a) => {
    if (!a.customer || a.customer.phone.replace(/\D/g, "").length < 10) return [];
    const time = formatTimeInTz(a.starts_at, business.timezone);
    return [
      {
        id: a.id,
        time,
        customerName: a.customer.name,
        serviceName: a.service?.name ?? "—",
        hasEmail: !!a.customer_email,
        sent: !!a.whatsapp_reminded_at,
        href: whatsappReminderLink({
          phone: a.customer.phone,
          customerName: a.customer.name,
          businessName: business.name,
          serviceName: a.service?.name ?? tr("il tuo appuntamento", "your appointment"),
          professionalName: a.professional?.display_name ?? null,
          dayLabel,
          time,
          address: business.address,
          cancelUrl: `${SITE_URL}/annulla/${a.id}?t=${a.cancel_token}`,
        }, tr),
      },
    ];
  });
  if (items.length === 0) return null;

  return <RemindersList key={`${target}-${professionalId ?? "all"}`} dayLabel={dayLabel} items={items} />;
}
