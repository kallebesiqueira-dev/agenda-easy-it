/**
 * URL canonica del sito: fonte unica per metadati e link assoluti nelle e-mail.
 */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.NODE_ENV === "production" ? "https://agendaeasy.it" : "http://localhost:7778");

/** Dominio mostrato nei testi (senza protocollo). */
export const SITE_DOMAIN = "agendaeasy.it";
