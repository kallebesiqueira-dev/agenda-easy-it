"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { IconCalendarEmpty } from "@/components/icons";
import { Panel } from "@/components/panel/ui";
import { addTimeOff, deleteTimeOff } from "./actions";
import { useT } from "@/lib/i18n/use-lang";
import type { Tr } from "@/lib/i18n";

export interface TimeOffRow {
  id: string;
  professional_id: string | null;
  starts_on: string;
  ends_on: string;
  starts_at: string | null;
  ends_at: string | null;
  reason: string | null;
}

const br = (iso: string) => iso.split("-").reverse().join("/");
const short = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;

function periodLabel(t: Pick<TimeOffRow, "starts_on" | "ends_on" | "starts_at" | "ends_at">, tr: Tr) {
  if (t.starts_on !== t.ends_on) return tr(`${br(t.starts_on)} – ${br(t.ends_on)}`, `${br(t.starts_on)} – ${br(t.ends_on)}`);
  return t.starts_at && t.ends_at
    ? tr(`${br(t.starts_on)}, dalle ${t.starts_at.slice(0, 5)} alle ${t.ends_at.slice(0, 5)}`, `${br(t.starts_on)}, ${t.starts_at.slice(0, 5)} to ${t.ends_at.slice(0, 5)}`)
    : tr(`${br(t.starts_on)}, tutto il giorno`, `${br(t.starts_on)}, all day`);
}

export function TimeOffSection({
  items,
  professionals,
  holidays,
  todayISO,
}: {
  items: TimeOffRow[];
  professionals: { id: string; display_name: string }[];
  holidays: { dateISO: string; name: string }[];
  todayISO: string;
}) {
  const tr = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [who, setWho] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [partial, setPartial] = useState(false);
  const [startsAt, setStartsAt] = useState("14:00");
  const [endsAt, setEndsAt] = useState("18:00");
  const [reason, setReason] = useState("");

  const blocked = new Set(
    items.filter((t) => !t.professional_id && !t.starts_at && t.starts_on === t.ends_on).map((t) => t.starts_on)
  );

  function add(input: Parameters<typeof addTimeOff>[0], onOk?: () => void) {
    setError(null);
    setConflicts([]);
    startTransition(async () => {
      const result = await addTimeOff(input);
      if (result.error) return setError(result.error);
      setConflicts(result.conflictDays ?? []);
      onOk?.();
      router.refresh();
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    add(
      {
        professional_id: who || null,
        starts_on: from,
        ends_on: partial ? from : to || from,
        starts_at: partial ? startsAt : null,
        ends_at: partial ? endsAt : null,
        reason: reason.trim() || null,
      },
      () => {
        setFrom("");
        setTo("");
        setReason("");
        setPartial(false);
      }
    );
  }

  return (
    <Panel
      icon={IconCalendarEmpty}
      title={tr("Festività, ferie e giorni liberi", "Holidays, vacations and days off")}
      subtitle={tr("Nelle date bloccate la tua pagina non offre orari. Puoi comunque inserire un appuntamento dal pannello.", "On blocked dates your page offers no times. You can still add an appointment from the dashboard.")}
    >

      <div className="mb-4 flex flex-wrap gap-2">
        {holidays.map((h) => (
          <button
            key={h.dateISO}
            type="button"
            disabled={pending || blocked.has(h.dateISO)}
            onClick={() =>
              add({
                professional_id: null,
                starts_on: h.dateISO,
                ends_on: h.dateISO,
                starts_at: null,
                ends_at: null,
                reason: h.name,
              })
            }
            className="ui-press min-h-10 rounded-full bg-[var(--fill-2)] px-3.5 text-[13px] font-semibold text-[var(--tint)] disabled:text-[var(--label-2)]"
          >
            {blocked.has(h.dateISO) ? "✓ " : tr("Chiudi il ", "Close ")}
            {short(h.dateISO)} · {h.name}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      {conflicts.length > 0 && (
        <div role="alert" className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {tr("Bloccato. Ci sono però clienti già prenotati in questo periodo e restano in agenda. Spostali o annulla:", "Blocked. But there are clients already booked in this period, and they stay in the calendar. Move or cancel them:")}{" "}
          {conflicts.map((d, i) => (
            <span key={d}>
              {i > 0 && ", "}
              <Link href={`/app?date=${d}`} className="font-semibold underline">{short(d)}</Link>
            </span>
          ))}
          .
        </div>
      )}

      <ul className="mb-4 space-y-1">
        {items.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0">
              <span className="font-medium">{periodLabel(t, tr)}</span>
              {t.reason && <span className="text-[var(--label-2)]"> · {t.reason}</span>}
              <span className="mt-1 block w-fit max-w-full rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-500 [overflow-wrap:anywhere] sm:mt-0 sm:ml-2 sm:inline-block">
                {t.professional_id
                  ? (professionals.find((p) => p.id === t.professional_id)?.display_name ?? tr("Professionista non attivo", "Inactive professional"))
                  : tr("Tutto il team", "Whole team")}
              </span>
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setError(null);
                setConflicts([]);
                startTransition(async () => {
                  const result = await deleteTimeOff(t.id);
                  if (result.error) setError(result.error);
                  else router.refresh();
                });
              }}
              className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-red-50 hover:text-red-600"
              aria-label={tr(`Sblocca ${periodLabel(t, tr)}`, `Unblock ${periodLabel(t, tr)}`)}
            >
              ✕
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-zinc-400">{tr("Nessuna data bloccata.", "No blocked dates.")}</li>}
      </ul>

      <form onSubmit={submit} className="space-y-3 rounded-[14px] bg-[var(--fill-2)] p-3.5">
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 block">
            <span className="mb-1 block text-xs text-zinc-500">{tr("Chi", "Who")}</span>
            <select value={who} onChange={(e) => setWho(e.target.value)} className="w-full px-3 text-sm">
              <option value="">{tr("Tutto il team", "Whole team")}</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>{p.display_name}</option>
              ))}
            </select>
          </label>
          <label className={`block ${partial ? "col-span-2" : ""}`}>
            <span className="mb-1 block text-xs text-zinc-500">{partial ? tr("Giorno", "Day") : tr("Dal", "From")}</span>
            <input type="date" required min={todayISO} value={from} onChange={(e) => setFrom(e.target.value)} className="w-full px-3" />
          </label>
          {!partial && (
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-500">{tr("Al (facoltativo)", "To (optional)")}</span>
              <input type="date" min={from || todayISO} value={to} onChange={(e) => setTo(e.target.value)} className="w-full px-3" />
            </label>
          )}
          {partial && (
            <>
              <label className="block">
                <span className="mb-1 block text-xs text-zinc-500">{tr("Dalle", "From")}</span>
                <input type="time" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="w-full px-3" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-zinc-500">{tr("Alle", "To")}</span>
                <input type="time" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="w-full px-3" />
              </label>
            </>
          )}
          <label className="col-span-2 block">
            <span className="mb-1 block text-xs text-zinc-500">{tr("Motivo (facoltativo, lo vede solo il team)", "Reason (optional, only the team sees it)")}</span>
            <input maxLength={60} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr("Es.: ferie", "E.g. holiday")} className="w-full px-3" />
          </label>
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} />
          {tr("Blocca solo alcune ore del giorno", "Block only some hours of the day")}
        </label>
        <button type="submit" disabled={pending} className="bg-tint min-h-11 w-full rounded-full px-5 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto">
          {pending ? tr("Salvataggio…", "Saving…") : tr("Blocca", "Block")}
        </button>
      </form>
    </Panel>
  );
}
