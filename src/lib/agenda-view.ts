/** Contas da tela Agenda: período mostrado, cores e ocupação da equipe. */

import { toMinutes, weekDays } from "@/lib/agenda-week";
import { shiftDateISO } from "@/lib/dates";

export type AgendaView = "giorno" | "settimana" | "mese";

/** Primeiro dia do período e o dia seguinte ao último, mais as âncoras de navegação. */
export function agendaRange(view: AgendaView, dateISO: string) {
  if (view === "giorno") {
    return { from: dateISO, to: shiftDateISO(dateISO, 1), prev: shiftDateISO(dateISO, -1), next: shiftDateISO(dateISO, 1) };
  }
  if (view === "settimana") {
    const [from] = weekDays(dateISO);
    return { from, to: shiftDateISO(from, 7), prev: shiftDateISO(dateISO, -7), next: shiftDateISO(dateISO, 7) };
  }
  const from = `${dateISO.slice(0, 7)}-01`;
  const to = `${shiftDateISO(from, 32).slice(0, 7)}-01`;
  return { from, to, prev: `${shiftDateISO(from, -1).slice(0, 7)}-01`, next: to };
}

/** Todos os dias de [from, to). */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d < to; d = shiftDateISO(d, 1)) days.push(d);
  return days;
}

/**
 * Quanto dos turnos da equipe está ocupado no período, em % (null sem turnos).
 * Não desconta pausas nem folgas: é uma referência, não um cálculo de vagas.
 */
export function occupancyPercent(
  shifts: { weekday: number; starts_at: string; ends_at: string }[],
  days: string[],
  bookedMinutes: number
): number | null {
  const perWeekday = Array<number>(7).fill(0);
  for (const s of shifts) perWeekday[s.weekday] += Math.max(0, toMinutes(s.ends_at) - toMinutes(s.starts_at));
  const total = days.reduce((sum, d) => sum + perWeekday[new Date(`${d}T12:00:00Z`).getUTCDay()], 0);
  return total > 0 ? Math.min(100, Math.round((bookedMinutes / total) * 100)) : null;
}

/** Fundo e barra dos blocos da agenda. A cor segue a pessoa (ou o serviço, se há uma só). */
export const AGENDA_COLORS = [
  { bg: "#ece4ff", bar: "#7c3aed" },
  { bg: "#dff1ff", bar: "#0b7bc1" },
  { bg: "#dcf7e3", bar: "#15803d" },
  { bg: "#ffe3e6", bar: "#d1365a" },
  { bg: "#fff0cc", bar: "#b87503" },
  { bg: "#d8f6f2", bar: "#0f8579" },
];

/** Atribui cores em ordem fixa, para não mudarem ao filtrar. */
export function colorIndex(keys: string[]): Map<string, number> {
  return new Map([...new Set(keys)].map((k, i) => [k, i % AGENDA_COLORS.length]));
}
