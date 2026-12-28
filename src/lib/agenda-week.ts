/** Contas da grade semanal: semana do dia, faixa de horas e colunas lado a lado. */

import { shiftDateISO } from "@/lib/dates";

/** Segunda a domingo da semana que contém a data. */
export function weekDays(dateISO: string): string[] {
  const [y, m, d] = dateISO.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay(); // 0 = domingo
  const monday = shiftDateISO(dateISO, -((weekday + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDateISO(monday, i));
}

/** Minutos desde a meia-noite de "HH:MM". */
export const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Faixa de horas cheias que cobre tudo; vazia, mostra 9h–18h. */
export function hourRange(ranges: { start: number; end: number }[]): { from: number; to: number } {
  if (ranges.length === 0) return { from: 9, to: 18 };
  return {
    from: Math.floor(Math.min(...ranges.map((r) => r.start)) / 60),
    to: Math.min(24, Math.ceil(Math.max(...ranges.map((r) => r.end)) / 60)),
  };
}

/** Distribui horários sobrepostos (vários profissionais) em colunas. */
export function assignLanes<T extends { start: number; end: number }>(
  items: T[]
): (T & { lane: number; lanes: number })[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: (T & { lane: number; lanes: number })[] = [];
  let group: (T & { lane: number; lanes: number })[] = [];
  let laneEnds: number[] = [];

  const flush = () => {
    for (const item of group) item.lanes = laneEnds.length;
    out.push(...group);
    group = [];
    laneEnds = [];
  };

  for (const item of sorted) {
    // Ninguém do grupo continua em andamento: começa um grupo novo.
    if (laneEnds.length > 0 && laneEnds.every((end) => end <= item.start)) flush();
    let lane = laneEnds.findIndex((end) => end <= item.start);
    if (lane === -1) lane = laneEnds.push(item.end) - 1;
    else laneEnds[lane] = item.end;
    group.push({ ...item, lane, lanes: 1 });
  }
  flush();
  return out;
}
