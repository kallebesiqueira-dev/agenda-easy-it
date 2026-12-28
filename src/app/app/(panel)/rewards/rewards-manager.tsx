"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { parseEURToMinor } from "@/lib/money";
import { BTN_PRIMARY } from "@/components/panel/ui";
import { saveCashbackConfig } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

interface Config {
  enabled: boolean;
  percent: number;
  min_spend_minor: number;
  validity_days: number | null;
}

export function RewardsManager({ config }: { config: Config }) {
  const tr = useT();
  const router = useRouter();
  const [enabled, setEnabled] = useState(config.enabled);
  const [percent, setPercent] = useState(String(config.percent));
  const [minSpend, setMinSpend] = useState(
    config.min_spend_minor > 0
      ? (config.min_spend_minor / 100).toFixed(2).replace(".", ",")
      : ""
  );
  const [validity, setValidity] = useState(
    config.validity_days ? String(config.validity_days) : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(false);

    const pct = Number(percent);
    if (!Number.isInteger(pct) || pct < 1 || pct > 90) {
      return setError(tr("La percentuale deve essere un numero intero da 1 a 90.", "The percentage must be a whole number from 1 to 90."));
    }
    const minMinor = minSpend.trim() === "" ? 0 : parseEURToMinor(minSpend);
    if (minMinor === null || minMinor < 0) {
      return setError(tr("Importo minimo non valido.", "Invalid minimum amount."));
    }
    let validityDays: number | null = null;
    if (validity.trim() !== "") {
      const v = Number(validity);
      if (!Number.isInteger(v) || v < 1 || v > 3650) {
        return setError(tr("La validità deve essere un numero intero di giorni (o vuota).", "Validity must be a whole number of days (or blank)."));
      }
      validityDays = v;
    }

    startTransition(async () => {
      const r = await saveCashbackConfig({
        enabled,
        percent: pct,
        min_spend_minor: minMinor,
        validity_days: validityDays,
      });
      if (r.error) setError(r.error);
      else {
        setSavedMsg(true);
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} data-still className="space-y-4 rounded-[20px] bg-card p-4 sm:p-5">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="ios-headline block">{tr("Cashback attivo", "Cashback on")}</span>
          <span className="text-sm text-[var(--label-2)]">
            {tr("Genera credito a ogni appuntamento concluso.", "Earns credit on every completed appointment.")}
          </span>
        </span>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="size-5"
        />
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Percentuale (%)", "Percentage (%)")}</span>
          <input
            inputMode="numeric"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            className="w-full"
            placeholder="5"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">
            {tr("Spesa minima (€)", "Minimum spend (€)")} <span className="font-normal text-zinc-400">{tr("— facoltativo", "— optional")}</span>
          </span>
          <input
            inputMode="decimal"
            value={minSpend}
            onChange={(e) => setMinSpend(e.target.value)}
            className="w-full"
            placeholder="0,00"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">
            {tr("Validità (giorni)", "Validity (days)")} <span className="font-normal text-zinc-400">{tr("— vuoto = non scade", "— blank = never expires")}</span>
          </span>
          <input
            inputMode="numeric"
            value={validity}
            onChange={(e) => setValidity(e.target.value)}
            className="w-full"
            placeholder="90"
          />
        </label>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      {savedMsg && !error && (
        <p className="rounded-lg bg-[var(--ok-bg)] px-3 py-2 text-sm text-[var(--ok)]">
          {tr("Impostazioni salvate.", "Settings saved.")}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={BTN_PRIMARY}
      >
        {pending ? tr("Salvataggio…", "Saving…") : tr("Salva", "Save")}
      </button>
    </form>
  );
}
