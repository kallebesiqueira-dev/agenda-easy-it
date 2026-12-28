"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BTN_PRIMARY } from "@/components/panel/ui";
import { saveAutomationConfig } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

interface Config {
  inactive_enabled: boolean;
  inactive_days: number;
  cashback_expiring_enabled: boolean;
  cashback_expiring_days: number;
}

export function AutomationConfigForm({ config }: { config: Config }) {
  const tr = useT();
  const router = useRouter();
  const [inactiveEnabled, setInactiveEnabled] = useState(config.inactive_enabled);
  const [inactiveDays, setInactiveDays] = useState(String(config.inactive_days));
  const [cbEnabled, setCbEnabled] = useState(config.cashback_expiring_enabled);
  const [cbDays, setCbDays] = useState(String(config.cashback_expiring_days));
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(false);
    const d = Number(inactiveDays);
    const c = Number(cbDays);
    if (!Number.isInteger(d) || d < 7 || d > 3650) {
      return setError(tr("Giorni di inattività: numero intero da 7 a 3650.", "Days of inactivity: whole number from 7 to 3650."));
    }
    if (!Number.isInteger(c) || c < 1 || c > 365) {
      return setError(tr("Giorni prima della scadenza: numero intero da 1 a 365.", "Days before expiry: whole number from 1 to 365."));
    }
    startTransition(async () => {
      const r = await saveAutomationConfig({
        inactive_enabled: inactiveEnabled,
        inactive_days: d,
        cashback_expiring_enabled: cbEnabled,
        cashback_expiring_days: c,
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
      <p className="ios-headline">{tr("Configura avvisi", "Set up alerts")}</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{tr("Clienti inattivi", "Inactive clients")}</span>
            <input type="checkbox" checked={inactiveEnabled} onChange={(e) => setInactiveEnabled(e.target.checked)} className="size-5" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--label-2)]">{tr("Inattivo dopo (giorni)", "Inactive after (days)")}</span>
            <input inputMode="numeric" value={inactiveDays} onChange={(e) => setInactiveDays(e.target.value)} className="w-full" placeholder="60" />
          </label>
        </div>

        <div className="space-y-2">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{tr("Cashback in scadenza", "Cashback about to expire")}</span>
            <input type="checkbox" checked={cbEnabled} onChange={(e) => setCbEnabled(e.target.checked)} className="size-5" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--label-2)]">{tr("Avvisa con (giorni) di anticipo", "Warn (days) ahead")}</span>
            <input inputMode="numeric" value={cbDays} onChange={(e) => setCbDays(e.target.value)} className="w-full" placeholder="7" />
          </label>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {savedMsg && !error && (
        <p className="rounded-lg bg-[var(--ok-bg)] px-3 py-2 text-sm text-[var(--ok)]">{tr("Impostazioni salvate.", "Settings saved.")}</p>
      )}

      <button type="submit" disabled={pending} className={BTN_PRIMARY}>
        {pending ? tr("Salvataggio…", "Saving…") : tr("Salva", "Save")}
      </button>
    </form>
  );
}
