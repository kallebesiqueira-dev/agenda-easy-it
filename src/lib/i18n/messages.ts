/**
 * Errori di validazione. Gli schemi Zod vivono fuori dalle funzioni, quindi i
 * loro messaggi sono scritti in italiano e tradotti qui per chi usa l'inglese.
 */

import type { ZodError } from "zod";
import type { Tr } from "./index";

const EN: Record<string, string> = {
  "Questo indirizzo è riservato. Scegline un altro.": "This address is reserved. Pick another one.",
  "Minimo 3 caratteri": "At least 3 characters",
  "Massimo 40 caratteri": "At most 40 characters",
  "Usa lettere minuscole, numeri e trattini": "Use lowercase letters, numbers and hyphens",
  "Orario non valido (HH:MM)": "Invalid time (HH:MM)",
  "Data non valida (AAAA-MM-GG)": "Invalid date (YYYY-MM-DD)",
  "Telefono incompleto": "Phone number is incomplete",
  "Telefono non valido": "Invalid phone number",
  "Colore non valido": "Invalid colour",
  "Inserisci il tuo nome": "Enter your name",
  "L'inizio deve essere prima della fine": "The start must be before the end",
  "L'apertura deve essere prima della chiusura": "Opening must be before closing",
  "E-mail non valida": "Invalid e-mail",
  "Minimo 8 caratteri": "At least 8 characters",
  "E-mail non valida.": "Invalid e-mail.",
  "Codice di 6 cifre.": "6-digit code.",
  "Orario non valido.": "Invalid time.",
  "Scrivi il nome del cliente.": "Enter the client's name.",
  "Nessun cliente da importare.": "No clients to import.",
  "Lista troppo lunga per un solo invio.": "The list is too long for one go.",
  "La data finale deve essere dopo quella iniziale.": "The end date must be after the start date.",
  "Blocca al massimo un anno alla volta.": "Block one year at most.",
  "Indica inizio e fine.": "Enter the start and end.",
  "La fine deve essere dopo l'inizio.": "The end must be after the start.",
  "Per bloccare alcune ore, scegli un solo giorno.": "To block hours, choose a single day.",
};

export function zodError(error: ZodError | undefined, tr: Tr): string {
  const message = error?.issues[0]?.message;
  // Senza un testo nostro, Zod risponde con un messaggio tecnico: non si mostra.
  if (!message || !(message in EN)) return tr("Controlla i dati inseriti.", "Check the details you entered.");
  return tr(message, EN[message]);
}
