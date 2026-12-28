"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setCommission } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

/** Percentual de comissão de um profissional. */
export function CommissionForm({
  professionalId,
  name,
  percent,
  onDone,
}: {
  professionalId: string;
  name: string;
  percent: number | null;
  /** Já dentro de uma janela: mostra o formulário direto e avisa ao salvar. */
  onDone?: () => void;
}) {
  const tr = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(percent?.toString() ?? "");
  const [applyMonth, setApplyMonth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const text = value.trim();
    if (text !== "" && (!/^\d{1,3}$/.test(text) || Number(text) > 100)) {
      return setError(tr("Usa un numero intero da 0 a 100, oppure lascia vuoto per nessuna provvigione.", "Use a whole number from 0 to 100, or leave it blank for no commission."));
    }
    startTransition(async () => {
      const result = await setCommission({
        professionalId,
        percent: text === "" ? null : Number(text),
        applyToCurrentMonth: applyMonth,
      });
      if (result.error) return setError(result.error);
      setOpen(false);
      setApplyMonth(false);
      router.refresh();
      onDone?.();
    });
  }

  if (!open && !onDone) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(percent?.toString() ?? "");
          setOpen(true);
        }}
        className="min-h-10 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium"
      >
        {percent == null ? tr("Imposta provvigione", "Set commission") : tr(`Provvigione: ${percent}%`, `Commission: ${percent}%`)}
      </button>
    );
  }

  return (
    <form onSubmit={submit} className={onDone ? "space-y-4" : "w-full space-y-3 rounded-[16px] bg-[var(--fill-2)] p-3.5"}>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Provvigione di", "Commission for")} {name} (%)</span>
        <input
          autoFocus
          inputMode="numeric"
          maxLength={3}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={tr("Es.: 40", "E.g. 40")}
          className="w-28 px-3"
        />
        <span className="mt-1 block text-xs text-[var(--label-2)]">
          {tr("Sul valore dei servizi conclusi. Vale per i prossimi; vuoto, nessuna provvigione.", "On the value of completed services. Applies from now on; blank means no commission.")}
        </span>
      </label>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" checked={applyMonth} onChange={(e) => setApplyMonth(e.target.checked)} />
        {tr("Applica anche a quelli già conclusi questo mese", "Also apply to those already completed this month")}
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="bg-tint min-h-10 rounded-full px-5 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? tr("Salvataggio…", "Saving…") : tr("Salva", "Save")}
        </button>
        <button type="button" disabled={pending} onClick={() => (onDone ? onDone() : setOpen(false))} className="min-h-10 rounded-full px-4 text-sm font-medium">
          {tr("Annulla", "Cancel")}
        </button>
      </div>
    </form>
  );
}
