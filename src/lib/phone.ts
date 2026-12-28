/** Numeri di telefono italiani: salvati come sole cifre, senza prefisso +39. */

/** Sole cifre, senza 0039/39 quando dietro c'è un cellulare. */
export function normalizePhone(raw: string): string {
  let d = raw.replace(/\D/g, "").replace(/^00/, "");
  if (/^39(3\d{8,9}|0\d{5,10})$/.test(d)) d = d.slice(2);
  return d;
}

/** "3331234567" → "333 123 4567"; gli altri numeri restano come sono. */
export function formatPhone(phone: string): string {
  const d = normalizePhone(phone);
  return /^3\d{8,9}$/.test(d) ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
}

/** Link che apre WhatsApp con quel numero (e, se c'è, il messaggio pronto). */
export function whatsappUrl(phone: string, text?: string): string {
  return `https://wa.me/39${normalizePhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
