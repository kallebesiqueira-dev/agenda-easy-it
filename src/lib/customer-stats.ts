/** Situação, última visita e total gasto de cada cliente, para a tela Clientes. */

import type { VipConfig, VipTier } from "@/types/database";
import { computeVipTier } from "@/lib/vip";

/** Sem vir há mais que isso (e sem horário marcado) = inativo. */
export const INACTIVE_DAYS = 60;
const DAY_MS = 86_400_000;

export type CustomerStatus = "ativo" | "inativo" | "novo";

export interface CustomerStats {
  lastVisit: string | null;
  spentMinor: number;
  status: CustomerStatus;
  /** Tem mensalidade ativa. */
  member: boolean;
  vip: VipTier | null;
}

export interface StatsInput {
  customerIds: string[];
  appointments: { customer_id: string; status: string; starts_at: string; service_price_minor: number | null }[];
  sales: { customer_id: string | null; qty: number; unit_price_minor: number; discount_minor: number | null; sold_at: string }[];
  memberships: { id: string; customer_id: string; status: string }[];
  payments: { membership_id: string; amount_paid_minor: number }[];
  /** null quando o negócio não usa o VIP. */
  vip: VipConfig | null;
  now: number;
}

export function customerStats(input: StatsInput): Map<string, CustomerStats> {
  const nowISO = new Date(input.now).toISOString();
  const since = input.vip ? input.now - input.vip.window_days * DAY_MS : 0;
  const acc = new Map(
    input.customerIds.map((id) => [
      id,
      { last: null as string | null, future: false, spent: 0, member: false, visits: 0, windowSpent: 0 },
    ])
  );

  for (const a of input.appointments) {
    const c = acc.get(a.customer_id);
    if (!c) continue;
    if (a.status === "confirmed" && a.starts_at > nowISO) c.future = true;
    if (a.status !== "completed") continue;
    const price = a.service_price_minor ?? 0;
    c.spent += price;
    if (!c.last || new Date(a.starts_at) > new Date(c.last)) c.last = a.starts_at;
    if (new Date(a.starts_at).getTime() >= since) {
      c.visits += 1;
      c.windowSpent += price;
    }
  }
  for (const s of input.sales) {
    const c = s.customer_id ? acc.get(s.customer_id) : undefined;
    if (!c) continue;
    const total = s.qty * s.unit_price_minor - (s.discount_minor ?? 0);
    c.spent += total;
    if (new Date(s.sold_at).getTime() >= since) c.windowSpent += total;
  }
  const owner = new Map<string, string>();
  for (const m of input.memberships) {
    owner.set(m.id, m.customer_id);
    const c = acc.get(m.customer_id);
    if (c && m.status === "active") c.member = true;
  }
  for (const p of input.payments) {
    const c = acc.get(owner.get(p.membership_id) ?? "");
    if (c) c.spent += p.amount_paid_minor;
  }

  const cutoff = input.now - INACTIVE_DAYS * DAY_MS;
  return new Map(
    [...acc].map(([id, c]) => {
      const active = c.future || c.member || (c.last != null && new Date(c.last).getTime() >= cutoff);
      return [
        id,
        {
          lastVisit: c.last,
          spentMinor: c.spent,
          status: active ? "ativo" : c.last ? "inativo" : "novo",
          member: c.member,
          vip: computeVipTier(input.vip?.metric === "visits" ? c.visits : c.windowSpent, input.vip),
        },
      ] as const;
    })
  );
}
