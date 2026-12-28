"use client";

import { useState } from "react";
import { IconSparkle } from "@/components/icons";
import { Panel } from "@/components/panel/ui";
import type { ReferralSummary } from "@/lib/billing/referrals";
import { useT } from "@/lib/i18n/use-lang";

/**
 * Indique e ganhe: link do dono + progresso rumo às 10 indicações ativas.
 * A cortesia é condicional — some se os ativos caírem abaixo da meta —, então
 * o texto deixa claro que vale "enquanto" houver 10 ativos.
 */
export function ReferralCard({ summary }: { summary: ReferralSummary }) {
  const tr = useT();
  const [copied, setCopied] = useState(false);
  const { link, total, active, goal, comped } = summary;
  const pct = Math.min(100, Math.round((active / goal) * 100));
  const missing = Math.max(0, goal - active);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard bloqueado: o usuário copia manualmente do campo */
    }
  }

  return (
    <Panel icon={IconSparkle} title={tr("Porta un amico", "Refer a friend")}>
      <p className="text-sm text-[var(--label-2)]">
        {tr("Con", "With")} <strong>{goal} {tr("amici attivi", "active referrals")}</strong> {tr("(che si sono abbonati), il tuo abbonamento è", "(who became subscribers), your subscription is")} <strong>{tr("gratis", "free")}</strong> {tr("finché restano attivi.", "as long as they stay active.")}
      </p>

      {comped ? (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {tr("🎉 Hai", "🎉 You have")} {active} {tr("amici attivi: il tuo account è", "active referrals: your account is")}{" "}
          <strong>{tr("gratuito", "free")}</strong>{tr(". Se scendi sotto", ". If you drop below")} {goal}{tr(", il canone torna.", ", the fee comes back.")}
        </p>
      ) : (
        <p className="mt-3 text-sm text-[var(--label-2)]">
          {active} {tr("di", "of")} {goal} {tr("amici attivi", "active referrals")}
          {missing > 0 && (
            <>
              {" "}
              {tr("· ne mancano", "·")} <strong>{missing}</strong> {tr("per non pagare più.", "to go for a free account.")}
            </>
          )}
        </p>
      )}

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--fill-2)]">
        <div
          className="h-full rounded-full bg-[var(--tint)] transition-[width]"
          style={{ width: `${pct}%` }}
        />
      </div>
      {total > active && (
        <p className="mt-1 text-xs text-[var(--label-3)]">
          {total} {tr("iscritti dal tuo link;", "signed up from your link;")} {active} {tr("hanno un abbonamento attivo.", "have an active subscription.")}
        </p>
      )}

      <div className="mt-4 flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full border-0 bg-transparent px-0 text-sm shadow-none outline-none focus:shadow-none"
        />
        <button
          type="button"
          onClick={copy}
          className="bg-tint shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold text-white"
        >
          {copied ? tr("Copiato!", "Copied!") : tr("Copia", "Copy")}
        </button>
      </div>
    </Panel>
  );
}
