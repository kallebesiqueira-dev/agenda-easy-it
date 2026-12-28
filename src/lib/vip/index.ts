/**
 * Clientes VIP — FASE 10. Recurso PREMIUM.
 *
 * A categoria é DERIVADA do valor da métrica (gasto em centavos ou nº de
 * visitas) numa janela, comparado aos limiares da empresa. Calculada na
 * leitura; nunca gravada.
 */

import type { VipConfig, VipTier } from "@/types/database";
import { perLang, type Tr } from "@/lib/i18n";

export const VIP_LABELS = perLang((tr: Tr): Record<VipTier, string> => ({
  bronzo: tr("Bronzo", "Bronze"),
  argento: tr("Argento", "Silver"),
  oro: tr("Oro", "Gold"),
  diamante: tr("Diamante", "Diamond"),
}));

export const VIP_STYLE: Record<VipTier, string> = {
  bronzo: "bg-amber-100 text-amber-800",
  argento: "bg-zinc-200 text-zinc-700",
  oro: "bg-yellow-100 text-yellow-800",
  diamante: "bg-sky-100 text-sky-700",
};

export const VIP_TIERS: readonly VipTier[] = [
  "bronzo",
  "argento",
  "oro",
  "diamante",
] as const;

/**
 * Nível do cliente a partir do valor da métrica. Retorna null quando o VIP
 * está desligado ou o cliente não tem atividade (valor 0). Bronze = tem
 * atividade mas ainda abaixo do limiar de argento.
 */
export function computeVipTier(
  value: number,
  cfg: Pick<
    VipConfig,
    "enabled" | "threshold_argento" | "threshold_oro" | "threshold_diamante"
  > | null
): VipTier | null {
  if (!cfg || !cfg.enabled || value <= 0) return null;
  if (value >= cfg.threshold_diamante) return "diamante";
  if (value >= cfg.threshold_oro) return "oro";
  if (value >= cfg.threshold_argento) return "argento";
  return "bronzo";
}

export function vipBenefit(cfg: VipConfig | null, tier: VipTier | null): string | null {
  if (!cfg || !tier) return null;
  return cfg[`benefit_${tier}` as const] ?? null;
}
