/**
 * Easy Rewards (cashback) — FASE 9. Recurso PREMIUM.
 *
 * Saldo = soma do `remaining_minor` dos créditos não expirados. A concessão é
 * feita por trigger no banco (ao concluir o atendimento); aqui ficam os
 * utilitários de leitura/formatação usados pela UI e pelas actions.
 */

import type { CashbackCredit } from "@/types/database";

/** Um crédito ainda vale se não expirou (ou não tem validade). */
export function creditIsLive(
  c: Pick<CashbackCredit, "expires_at">,
  now: Date = new Date()
): boolean {
  return !c.expires_at || new Date(c.expires_at) > now;
}

/** Saldo disponível (centavos) a partir dos créditos vivos. */
export function liveBalanceMinor(
  credits: Pick<CashbackCredit, "remaining_minor" | "expires_at">[],
  now: Date = new Date()
): number {
  return credits.reduce(
    (sum, c) => (creditIsLive(c, now) ? sum + c.remaining_minor : sum),
    0
  );
}
