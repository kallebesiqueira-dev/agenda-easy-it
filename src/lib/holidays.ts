/** Festività nazionali italiane, da proporre come giorno di chiusura. */

import { shiftDateISO } from "@/lib/dates";
import type { Tr } from "@/lib/i18n";

const FIXED: [string, string, string][] = [
  ["01-01", "Capodanno", "New Year's Day"],
  ["01-06", "Epifania", "Epiphany"],
  ["04-25", "Festa della Liberazione", "Liberation Day"],
  ["05-01", "Festa dei Lavoratori", "Labour Day"],
  ["06-02", "Festa della Repubblica", "Republic Day"],
  ["08-15", "Ferragosto", "Ferragosto"],
  ["10-04", "San Francesco", "Saint Francis"],
  ["11-01", "Ognissanti", "All Saints' Day"],
  ["12-08", "Immacolata Concezione", "Immaculate Conception"],
  ["12-25", "Natale", "Christmas Day"],
  ["12-26", "Santo Stefano", "St Stephen's Day"],
];

/** Domenica di Pasqua (algoritmo di Meeus/Butcher). */
function easterISO(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function nextHolidays(todayISO: string, count: number, tr: Tr): { dateISO: string; name: string }[] {
  const year = Number(todayISO.slice(0, 4));
  return [year, year + 1]
    .flatMap((y) => [
      ...FIXED.map(([md, it, en]) => ({ dateISO: `${y}-${md}`, name: tr(it, en) })),
      { dateISO: easterISO(y), name: tr("Pasqua", "Easter Sunday") },
      { dateISO: shiftDateISO(easterISO(y), 1), name: tr("Pasquetta", "Easter Monday") },
    ])
    .filter((h) => h.dateISO >= todayISO)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
    .slice(0, count);
}
