"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelSubscription } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

/** Cancelar a assinatura (ou desativar a cobrança automática durante o teste). */
export function CancelSection({ trialOnly }: { trialOnly: boolean }) {
  const tr = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await cancelSubscription();
      if (result.error) return setError(result.error);
      setOpen(false);
      router.refresh();
    });
  }

  const label = trialOnly ? tr("Disdici prima della fine della prova", "Cancel before the trial ends") : tr("Disdici l'abbonamento", "Cancel subscription");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 min-h-11 w-full text-center text-sm text-[var(--label-2)] underline underline-offset-4"
      >
        {label}
      </button>
    );
  }

  return (
    <div role="group" aria-label={label} className="mt-4 rounded-[16px] border border-[var(--border)] p-4">
      <p className="text-sm font-semibold">{label}?</p>
      <p className="mt-1 text-sm text-[var(--label-2)]">
        {trialOnly
          ? tr("Non ti verrà addebitato nulla. Puoi usare tutto fino all'ultimo giorno di prova e abbonarti quando vuoi.", "You won't be charged. You can keep using everything until the last trial day and subscribe whenever you like.")
          : tr("Non pagherai altro. Se il mese in corso è già pagato, lo usi fino alla fine. Poi il pannello e la tua pagina vanno offline, ma i tuoi dati restano salvati.", "You won't be charged again. If the current month is paid, you keep it until it ends. After that the dashboard and your page go offline, but your data stays saved.")}
      </p>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => setOpen(false)}
          className="min-h-11 flex-1 rounded-full bg-[var(--fill)] px-3 text-sm font-semibold disabled:opacity-60"
        >
          {tr("Indietro", "Back")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={confirm}
          className="min-h-11 flex-1 rounded-full bg-red-50 px-3 text-sm font-semibold text-red-700 disabled:opacity-60"
        >
          {pending ? tr("Attendi…", "Please wait…") : trialOnly ? tr("Disdici", "Cancel it") : tr("Conferma", "Confirm")}
        </button>
      </div>
    </div>
  );
}
