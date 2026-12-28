/** Etichette condivise tra onboarding, pannello e pagina pubblica. */

import type { BusinessType, Weekday } from "@/types/database";
import type { Tr } from "@/lib/i18n";

export function businessTypeOptions(tr: Tr): { value: BusinessType; label: string }[] {
  return [
    { value: "barbershop", label: tr("Barbiere", "Barbershop") },
    { value: "hair_salon", label: tr("Parrucchiere", "Hair salon") },
    { value: "beauty", label: tr("Estetica / bellezza", "Beauty") },
    { value: "other", label: tr("Altro", "Other") },
  ];
}

export function weekdayNames(tr: Tr): Record<Weekday, string> {
  return {
    0: tr("Domenica", "Sunday"),
    1: tr("Lunedì", "Monday"),
    2: tr("Martedì", "Tuesday"),
    3: tr("Mercoledì", "Wednesday"),
    4: tr("Giovedì", "Thursday"),
    5: tr("Venerdì", "Friday"),
    6: tr("Sabato", "Saturday"),
  };
}

/** In Italia la settimana comincia di lunedì. */
export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
