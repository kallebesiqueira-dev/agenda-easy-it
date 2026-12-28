"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { rescheduleAppointment } from "./actions";
import { whatsappUrl } from "@/lib/phone";
import { useT } from "@/lib/i18n/use-lang";

export interface TeamOption {
  id: string;
  name: string;
}

/** Muda dia, hora e (para o dono) o profissional de um agendamento confirmado. */
export function RescheduleForm({
  appointmentId,
  customerName,
  customerPhone,
  dateISO,
  time,
  professionalId,
  team,
  onClose,
}: {
  appointmentId: string;
  customerName: string;
  customerPhone: string;
  dateISO: string;
  time: string;
  professionalId: string;
  team: TeamOption[];
  onClose: () => void;
}) {
  const tr = useT();
  const router = useRouter();
  const [date, setDate] = useState(dateISO);
  const [hour, setHour] = useState(time);
  const [pro, setPro] = useState(professionalId);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ when: string; emailed: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await rescheduleAppointment({ appointmentId, date, time: hour, professionalId: pro });
      if (result.error || !result.when) return setError(result.error ?? tr("Non riesco a spostarlo.", "Couldn't reschedule."));
      setDone({ when: result.when, emailed: !!result.emailed });
    });
  }

  function close() {
    onClose();
    router.refresh();
  }

  if (done) {
    const first = customerName.trim().split(/\s+/)[0];
    const text = tr(`Ciao ${first}! Il tuo appuntamento è stato spostato a ${done.when}. Per qualsiasi cosa scrivimi pure qui.`, `Hi ${first}! Your appointment has been moved to ${done.when}. Anything you need, just message me here.`);
    return (
      <div role="status" className="mt-3 space-y-3 rounded-[14px] bg-[var(--fill-2)] p-3">
        <p className="text-sm">
          {tr("Spostato a", "Moved to")} <strong>{done.when}</strong>.
          {done.emailed ? tr(" Abbiamo inviato un'e-mail al cliente.", " We've e-mailed the client.") : tr(" Avvisa il cliente:", " Let the client know:")}
        </p>
        <div className="flex flex-wrap gap-2">
          {customerPhone && (
            <a href={whatsappUrl(customerPhone, text)} target="_blank" rel="noopener noreferrer" className="bg-tint flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-white">
              {tr("Avvisa su WhatsApp", "Let them know on WhatsApp")}
            </a>
          )}
          <button type="button" onClick={close} className="min-h-10 rounded-full px-4 text-sm font-semibold">{tr("Chiudi", "Close")}</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-[14px] bg-[var(--fill-2)] p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs text-[var(--label-2)]">{tr("Nuovo giorno", "New day")}</span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-[var(--label-2)]">{tr("Nuovo orario", "New time")}</span>
          <input type="time" required value={hour} onChange={(e) => setHour(e.target.value)} className="w-full px-3" />
        </label>
        {team.length > 1 && (
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs text-[var(--label-2)]">{tr("Professionista", "Professional")}</span>
            <select value={pro} onChange={(e) => setPro(e.target.value)} className="w-full px-3">
              {team.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && <p role="alert" className="rounded-[10px] bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="bg-tint min-h-10 rounded-full px-5 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? tr("Salvataggio…", "Saving…") : tr("Sposta", "Reschedule")}
        </button>
        <button type="button" disabled={pending} onClick={onClose} className="min-h-10 rounded-full px-4 text-sm font-semibold">{tr("Indietro", "Back")}</button>
      </div>
    </form>
  );
}
