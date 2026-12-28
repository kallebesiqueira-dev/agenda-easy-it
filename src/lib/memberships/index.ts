/**
 * Regras das mensalidades dos clientes (FASE 3).
 *
 * Centraliza a POLÍTICA — mude os valores/limiar aqui, não a lógica espalhada:
 *   NEAR_DUE_DAYS       — janela em que uma mensalidade conta como "a vencer".
 *   PAYMENT_METHOD_*    — formas de pagamento aceitas e seus rótulos.
 *
 * O status financeiro (em dia / a vencer / atrasado) é DERIVADO de
 * `next_due_date` contra a data de hoje no fuso do negócio — nunca gravado,
 * para não "envelhecer" errado. Só active/suspended/canceled fica no banco.
 */

import type {
  ClientMembership,
  MembershipPayment,
  MembershipPaymentMethod,
} from "@/types/database";
import { shiftDateISO } from "@/lib/dates";
import { perLang, type Tr } from "@/lib/i18n";

/**
 * Quantos dias antes do vencimento a mensalidade entra em "a vencer".
 * Ajuste conforme a régua de cobrança do negócio (5 dias é um bom padrão BR).
 */
export const NEAR_DUE_DAYS = 5;

export const PAYMENT_METHODS: readonly MembershipPaymentMethod[] = [
  "contanti",
  "carta",
  "bonifico",
  "altro",
] as const;

export const PAYMENT_METHOD_LABELS = perLang((tr: Tr): Record<MembershipPaymentMethod, string> => ({
  contanti: tr("Contanti", "Cash"),
  carta: tr("Carta", "Card"),
  bonifico: tr("Bonifico", "Bank transfer"),
  altro: tr("Altro", "Other"),
}));

/** Status exibido na tabela/filtros de mensalidades. */
export type MembershipFinancialStatus =
  | "em_dia"
  | "a_vencer"
  | "atrasado"
  | "suspenso"
  | "cancelado";

export const FINANCIAL_STATUS_LABELS = perLang((tr: Tr): Record<
  MembershipFinancialStatus,
  string
> => ({
  em_dia: tr("In regola", "Up to date"),
  a_vencer: tr("In scadenza", "Due soon"),
  atrasado: tr("In ritardo", "Overdue"),
  suspenso: tr("Sospeso", "Paused"),
  cancelado: tr("Annullato", "Cancelled"),
}));

/**
 * Deriva o status financeiro de um contrato comparando o próximo vencimento
 * com `todayISO` (AAAA-MM-DD no fuso do negócio).
 *
 * - canceled/suspended vencem qualquer coisa (o contrato não está cobrando).
 * - sem next_due_date (pacote avulso quitado) → em dia.
 * - vencimento no passado → atrasado.
 * - dentro da janela NEAR_DUE_DAYS → a vencer.
 * - caso contrário → em dia.
 */
export function membershipFinancialStatus(
  m: Pick<ClientMembership, "status" | "next_due_date">,
  todayISO: string
): MembershipFinancialStatus {
  if (m.status === "canceled") return "cancelado";
  if (m.status === "suspended") return "suspenso";
  if (!m.next_due_date) return "em_dia";

  if (todayISO > m.next_due_date) return "atrasado";
  if (todayISO >= shiftDateISO(m.next_due_date, -NEAR_DUE_DAYS)) return "a_vencer";
  return "em_dia";
}

/** Uma cobrança está atrasada quando ainda não foi quitada e já venceu. */
export function paymentIsOverdue(
  p: Pick<MembershipPayment, "status" | "due_date">,
  todayISO: string
): boolean {
  return (
    (p.status === "pending" || p.status === "partial") &&
    todayISO > p.due_date
  );
}

/**
 * Próximo vencimento após `fromISO` para uma recorrência de `periodMonths`.
 * Pacote avulso (periodMonths null) não renova → devolve null.
 * Preserva o dia do mês, com clamp para meses mais curtos (31→30/28).
 */
export function addMonthsISO(fromISO: string, periodMonths: number): string {
  const [y, m, d] = fromISO.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + periodMonths, 1));
  const ty = target.getUTCFullYear();
  const tm = target.getUTCMonth(); // 0-based
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${ty}-${pad(tm + 1)}-${pad(day)}`;
}

export function nextDueAfter(
  fromISO: string,
  periodMonths: number | null
): string | null {
  return periodMonths ? addMonthsISO(fromISO, periodMonths) : null;
}
