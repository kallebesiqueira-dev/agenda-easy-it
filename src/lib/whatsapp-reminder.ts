import { shiftDateISO } from "@/lib/dates";
import { whatsappUrl } from "@/lib/phone";
import type { Tr } from "@/lib/i18n";

/** Dia a lembrar: quem olha hoje lembra os de amanhã; num dia futuro, os dele. */
export function reminderTarget(viewingISO: string, todayISO: string): string | null {
  if (viewingISO === todayISO) return shiftDateISO(todayISO, 1);
  return viewingISO > todayISO ? viewingISO : null;
}

/** "amanhã (28/12)" ou "terça-feira (29/12)". */
export function reminderDayLabel(dateISO: string, todayISO: string, tr: Tr): string {
  const short = `${dateISO.slice(8)}/${dateISO.slice(5, 7)}`;
  if (dateISO === shiftDateISO(todayISO, 1)) return tr(`domani (${short})`, `tomorrow (${short})`);
  const weekday = new Intl.DateTimeFormat(tr.locale, { weekday: "long", timeZone: "UTC" }).format(
    new Date(`${dateISO}T12:00:00Z`)
  );
  return `${weekday} (${short})`;
}

/** Link que abre o WhatsApp de quem tocou, com a mensagem pronta para enviar. */
export function whatsappReminderLink(r: {
  phone: string;
  customerName: string;
  businessName: string;
  serviceName: string;
  professionalName: string | null;
  dayLabel: string;
  time: string;
  address: string | null;
  cancelUrl: string;
}, tr: Tr): string {
  const first = r.customerName.trim().split(/\s+/)[0];
  const message = [
    tr(`Ciao ${first}! Ti ricordiamo il tuo appuntamento da ${r.businessName}:`, `Hi ${first}! A reminder of your appointment at ${r.businessName}:`),
    tr(`${r.dayLabel} alle ${r.time}, ${r.serviceName}${r.professionalName ? tr(` con ${r.professionalName}`, ` with ${r.professionalName}`) : ""}.`, `${r.dayLabel} at ${r.time}, ${r.serviceName}${r.professionalName ? tr(` con ${r.professionalName}`, ` with ${r.professionalName}`) : ""}.`),
    r.address ? tr(`Indirizzo: ${r.address}`, `Address: ${r.address}`) : null,
    tr(`Se non puoi venire, annulla da qui (fino a 2 ore prima): ${r.cancelUrl}`, `If you can't make it, cancel here (up to 2 hours before): ${r.cancelUrl}`),
  ]
    .filter(Boolean)
    .join("\n");
  return whatsappUrl(r.phone, message);
}
