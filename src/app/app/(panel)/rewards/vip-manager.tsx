"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { VipTier } from "@/types/database";
import { VIP_LABELS, VIP_STYLE } from "@/lib/vip";
import { formatEUR, parseEURToMinor } from "@/lib/money";
import { BTN_PRIMARY } from "@/components/panel/ui";
import { saveVipConfig } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

interface Config {
  enabled: boolean;
  metric: "spend" | "visits";
  window_days: number;
  threshold_argento: number;
  threshold_oro: number;
  threshold_diamante: number;
  benefit_bronzo: string | null;
  benefit_argento: string | null;
  benefit_oro: string | null;
  benefit_diamante: string | null;
}

const PAID_TIERS: VipTier[] = ["argento", "oro", "diamante"];

export function VipManager({ config }: { config: Config }) {
  const tr = useT();
  const router = useRouter();
  const [enabled, setEnabled] = useState(config.enabled);
  const [metric, setMetric] = useState<"spend" | "visits">(config.metric);
  const [windowDays, setWindowDays] = useState(String(config.window_days));

  // Limiares exibidos conforme a métrica: R$ (spend) ou contagem (visits).
  const fromStored = (v: number) =>
    config.metric === "spend" ? (v / 100).toFixed(2).replace(".", ",") : String(v);
  const [thr, setThr] = useState({
    argento: fromStored(config.threshold_argento),
    oro: fromStored(config.threshold_oro),
    diamante: fromStored(config.threshold_diamante),
  });
  const [benefits, setBenefits] = useState({
    bronzo: config.benefit_bronzo ?? "",
    argento: config.benefit_argento ?? "",
    oro: config.benefit_oro ?? "",
    diamante: config.benefit_diamante ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [pending, startTransition] = useTransition();

  function parseThreshold(s: string): number | null {
    if (metric === "spend") return parseEURToMinor(s || "0");
    const n = Number(s || "0");
    return Number.isInteger(n) && n >= 0 ? n : null;
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(false);

    const win = Number(windowDays);
    if (!Number.isInteger(win) || win < 30 || win > 3650) {
      return setError(tr("Il periodo deve essere tra 30 e 3650 giorni.", "The window must be 30 to 3650 days."));
    }
    const p = parseThreshold(thr.argento);
    const o = parseThreshold(thr.oro);
    const d = parseThreshold(thr.diamante);
    if (p === null || o === null || d === null) {
      return setError(tr("Soglie non valide.", "Invalid thresholds."));
    }
    if (!(p <= o && o <= d)) {
      return setError(tr("Le soglie devono crescere: Argento ≤ Oro ≤ Diamante.", "Thresholds must go up: Silver ≤ Gold ≤ Diamond."));
    }

    startTransition(async () => {
      const r = await saveVipConfig({
        enabled,
        metric,
        window_days: win,
        threshold_argento: p,
        threshold_oro: o,
        threshold_diamante: d,
        benefit_bronzo: benefits.bronzo.trim() || null,
        benefit_argento: benefits.argento.trim() || null,
        benefit_oro: benefits.oro.trim() || null,
        benefit_diamante: benefits.diamante.trim() || null,
      });
      if (r.error) setError(r.error);
      else {
        setSavedMsg(true);
        router.refresh();
      }
    });
  }

  const unit = metric === "spend" ? "€" : tr("visite", "visits");

  return (
    <form onSubmit={onSubmit} data-still className="space-y-4 rounded-[20px] bg-card p-4 sm:p-5">
      <div>
        <p className="ios-headline">{tr("Clienti VIP", "VIP clients")}</p>
        <p className="text-sm text-[var(--label-2)]">
          {tr("Classifica ogni cliente in base a", "Ranks each client by")} {metric === "spend" ? tr("quanto ha speso", "how much they spent") : tr("quante volte è venuto", "how often they came")} {tr("nel periodo.", "in the window.")}
        </p>
      </div>

      <label className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{tr("VIP attivo", "VIP on")}</span>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-5" />
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Criterio", "Criterion")}</span>
          <select value={metric} onChange={(e) => setMetric(e.target.value as "spend" | "visits")} className="w-full">
            <option value="spend">{tr("Spesa (€)", "Spend (€)")}</option>
            <option value="visits">{tr("Visite (appuntamenti)", "Visits (appointments)")}</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Periodo (giorni)", "Window (days)")}</span>
          <input inputMode="numeric" value={windowDays} onChange={(e) => setWindowDays(e.target.value)} className="w-full" placeholder="365" />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(["argento", "oro", "diamante"] as const).map((t) => (
          <label key={t} className="block">
            <span className="mb-1 block text-sm font-medium capitalize">
              {VIP_LABELS(tr)[t]} <span className="font-normal text-zinc-400">({unit})</span>
            </span>
            <input
              inputMode={metric === "spend" ? "decimal" : "numeric"}
              value={thr[t]}
              onChange={(e) => setThr((s) => ({ ...s, [t]: e.target.value }))}
              className="w-full"
            />
          </label>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{tr("Vantaggi per livello (facoltativi)", "Benefits by level (optional)")}</p>
        {(["bronzo", ...PAID_TIERS] as VipTier[]).map((t) => (
          <div key={t} className="flex items-center gap-2">
            <span className={`w-20 shrink-0 rounded-full px-2 py-1 text-center text-xs font-medium ${VIP_STYLE[t]}`}>
              {VIP_LABELS(tr)[t]}
            </span>
            <input
              maxLength={200}
              value={benefits[t]}
              onChange={(e) => setBenefits((s) => ({ ...s, [t]: e.target.value }))}
              className="w-full"
              placeholder={tr("es.: 10% di sconto", "e.g. 10% off")}
            />
          </div>
        ))}
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {savedMsg && !error && (
        <p className="rounded-lg bg-[var(--ok-bg)] px-3 py-2 text-sm text-[var(--ok)]">{tr("Impostazioni salvate.", "Settings saved.")}</p>
      )}

      <button type="submit" disabled={pending} className={BTN_PRIMARY}>
        {pending ? tr("Salvataggio…", "Saving…") : tr("Salva", "Save")}
      </button>

      {metric === "spend" && (
        <p className="text-xs text-[var(--label-3)]">
          {tr("Soglie attuali: Argento da", "Current thresholds: Silver from")} {formatEUR(parseThreshold(thr.argento) ?? 0)}{tr(", Oro", ", Gold")} {formatEUR(parseThreshold(thr.oro) ?? 0)}{tr(", Diamante", ", Diamond")} {formatEUR(parseThreshold(thr.diamante) ?? 0)}.
        </p>
      )}
    </form>
  );
}
