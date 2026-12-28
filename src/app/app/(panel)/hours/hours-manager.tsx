"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Weekday } from "@/types/database";
import { weekdayNames, WEEKDAYS } from "@/lib/labels";
import { IconClock, IconTrash } from "@/components/icons";
import { ErrorNote } from "@/components/panel/client";
import { BTN_PRIMARY, Panel } from "@/components/panel/ui";
import { addBreak, deleteBreak, saveBusinessHours } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

interface HourRow {
  weekday: number;
  opens_at: string;
  closes_at: string;
  is_closed: boolean;
}

interface BreakRow {
  id: string;
  weekday: number;
  starts_at: string;
  ends_at: string;
  professional_id: string | null;
}

interface ProfessionalOption {
  id: string;
  display_name: string;
}

const hhmm = (t: string) => t.slice(0, 5);

/** Padrão inicial: seg–sáb 09:00–18:00, domingo fechado. */
function defaultWeek(saved: HourRow[]): HourRow[] {
  return WEEKDAYS.map((weekday) => {
    const row = saved.find((h) => h.weekday === weekday);
    if (row) return { ...row, opens_at: hhmm(row.opens_at), closes_at: hhmm(row.closes_at) };
    return {
      weekday,
      opens_at: "09:00",
      closes_at: "18:00",
      is_closed: weekday === 0,
    };
  });
}

/** Salvar e recarregar, com o erro à mão. */
function useRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<{ error?: string }>, onOk?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) return setError(result.error);
      onOk?.();
      router.refresh();
    });
  }
  return { error, pending, run };
}

export function HoursManager({ hours }: { hours: HourRow[] }) {
  const tr = useT();
  const [week, setWeek] = useState<HourRow[]>(() => defaultWeek(hours));
  const [saved, setSaved] = useState(false);
  const { error, pending, run } = useRun();

  function updateDay(weekday: number, patch: Partial<HourRow>) {
    setSaved(false);
    setWeek((w) => w.map((row) => (row.weekday === weekday ? { ...row, ...patch } : row)));
  }

  return (
    <Panel icon={IconClock} title={tr("Orari di apertura", "Opening hours")} subtitle={tr("Valgono per tutta l'attività. I turni di ogni persona sono in Team.", "They apply to the whole business. Each person's shifts are in Team.")}>
      {hours.length === 0 && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {tr("Questi orari sono solo un suggerimento e non valgono ancora. Modificali se serve e tocca Salva: solo così i clienti possono prenotare.", "These hours are only a suggestion and don't apply yet. Adjust them if needed and tap save so clients can book.")}
        </p>
      )}
      <ul className="divide-y divide-[var(--separator,rgba(0,0,0,0.06))]">
        {week.map((row) => {
          const name = weekdayNames(tr)[row.weekday as Weekday];
          return (
            <li
              key={row.weekday}
              className="flex items-center gap-2 py-2 sm:gap-3"
            >
              <span className="w-9 shrink-0 text-[14px] font-medium sm:w-20 sm:text-[15px]">
                <span className="sm:hidden">{name.slice(0, 3)}</span>
                <span className="hidden sm:inline">{name}</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-label={`${name}: ${row.is_closed ? tr("chiuso", "closed") : tr("aperto", "open")}`}
                checked={!row.is_closed}
                onChange={(e) =>
                  updateDay(row.weekday, { is_closed: !e.target.checked })
                }
              />
              {row.is_closed ? (
                <span className="ml-auto text-[14px] text-[var(--label-2)] sm:ml-1">{tr("Chiuso", "Closed")}</span>
              ) : (
                <div className="ml-auto flex min-w-0 items-center gap-1 sm:ml-1 sm:gap-2">
                  <input
                    type="time"
                    aria-label={tr(`${name}: apre alle`, `${name}: opens at`)}
                    value={row.opens_at}
                    onChange={(e) =>
                      updateDay(row.weekday, { opens_at: e.target.value })
                    }
                    className="time-compact"
                  />
                  <span className="text-[13px] text-[var(--label-3)]">{tr("alle", "to")}</span>
                  <input
                    type="time"
                    aria-label={tr(`${name}: chiude alle`, `${name}: closes at`)}
                    value={row.closes_at}
                    onChange={(e) =>
                      updateDay(row.weekday, { closes_at: e.target.value })
                    }
                    className="time-compact"
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(
              () => saveBusinessHours(week),
              () => setSaved(true)
            )
          }
          className={BTN_PRIMARY}
        >
          {pending ? tr("Salvataggio…", "Saving…") : tr("Salva orari", "Save hours")}
        </button>
        {saved && <span className="text-sm font-semibold text-[var(--ok)]">{tr("Salvato ✓", "Saved ✓")}</span>}
      </div>
    </Panel>
  );
}

export function BreaksManager({ breaks, professionals }: { breaks: BreakRow[]; professionals: ProfessionalOption[] }) {
  const tr = useT();
  const { error, pending, run } = useRun();
  const [breakWeekday, setBreakWeekday] = useState<Weekday>(1);
  const [breakStart, setBreakStart] = useState("12:00");
  const [breakEnd, setBreakEnd] = useState("13:00");
  /** "" = toda a equipe; senão id do profissional */
  const [breakProfessional, setBreakProfessional] = useState("");
  const proName = (id: string | null) =>
    id ? (professionals.find((p) => p.id === id)?.display_name ?? "—") : tr("Tutto il team", "Whole team");

  return (
    <Panel icon={IconClock} title={tr("Pause", "Breaks")} subtitle={tr("Intervalli senza appuntamenti (es. pranzo), per tutti o per una persona.", "Time without appointments (e.g. lunch), for everyone or one person.")}>
      <div className="space-y-4">
        {breaks.length === 0 ? (
          <p className="text-sm text-[var(--label-2)]">{tr("Nessuna pausa inserita.", "No breaks added.")}</p>
        ) : (
          <ul className="divide-y divide-[var(--separator)] rounded-[14px] border border-[var(--border)]">
            {breaks.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-1 pr-1.5 pl-4 text-sm">
                <span className="min-w-0 py-1">
                  <span className="block font-semibold">{weekdayNames(tr)[b.weekday as Weekday]}</span>
                  <span className="block text-[13px] text-[var(--label-2)] [overflow-wrap:anywhere]">{proName(b.professional_id)}</span>
                </span>
                <span className="ml-auto tabular-nums">{hhmm(b.starts_at)} {tr("alle", "to")} {hhmm(b.ends_at)}</span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => deleteBreak(b.id))}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--label-2)] hover:bg-[var(--bad-bg)] hover:text-[var(--bad)]"
                  aria-label={tr(`Togli la pausa di ${weekdayNames(tr)[b.weekday as Weekday]}`, `Remove ${weekdayNames(tr)[b.weekday as Weekday]}'s break`)}
                >
                  <IconTrash size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="grid grid-cols-2 items-end gap-3 rounded-[14px] bg-[var(--fill-2)] p-3.5 sm:flex sm:flex-wrap"
          onSubmit={(e) => {
            e.preventDefault();
            run(() =>
              addBreak({
                weekday: breakWeekday,
                starts_at: breakStart,
                ends_at: breakEnd,
                professional_id: breakProfessional || null,
              })
            );
          }}
        >
          <label className="col-span-2 block sm:col-auto">
            <span className="mb-1 block text-[13px] font-medium">{tr("Chi", "Who")}</span>
            <select
              value={breakProfessional}
              onChange={(e) => setBreakProfessional(e.target.value)}
              className="w-full px-3 text-sm sm:w-auto"
            >
              <option value="">{tr("Tutto il team", "Whole team")}</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 block sm:col-auto">
            <span className="mb-1 block text-[13px] font-medium">{tr("Giorno", "Day")}</span>
            <select
              value={breakWeekday}
              onChange={(e) => setBreakWeekday(Number(e.target.value) as Weekday)}
              className="w-full px-3 text-sm sm:w-auto"
            >
              {WEEKDAYS.map((d) => (
                <option key={d} value={d}>
                  {weekdayNames(tr)[d]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium">{tr("Inizio", "Start")}</span>
            <input
              type="time"
              required
              value={breakStart}
              onChange={(e) => setBreakStart(e.target.value)}
              className="w-full px-3 text-[15px] sm:w-32"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium">{tr("Fine", "End")}</span>
            <input
              type="time"
              required
              value={breakEnd}
              onChange={(e) => setBreakEnd(e.target.value)}
              className="w-full px-3 text-[15px] sm:w-32"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className={`${BTN_PRIMARY} col-span-2 sm:col-auto`}
          >
            {tr("Aggiungi pausa", "Add break")}
          </button>
        </form>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Panel>
  );
}
