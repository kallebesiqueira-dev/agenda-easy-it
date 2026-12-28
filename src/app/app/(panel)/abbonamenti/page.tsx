import type {
  ClientMembership,
  MembershipPayment,
  MembershipPlan,
} from "@/types/database";
import { todayInTz } from "@/lib/dates";
import {
  membershipFinancialStatus,
  paymentIsOverdue,
} from "@/lib/memberships";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MembershipsManager } from "./memberships-manager";

/** Contrato + nome/telefone do cliente e nome do plano (para a tabela). */
export interface MembershipRow extends ClientMembership {
  customer: { name: string; phone: string } | null;
  plan: { name: string } | null;
}

export default async function MembershipsPage() {
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();
  const today = todayInTz(ctx.business.timezone);

  const [plansRes, membershipsRes, paymentsRes] = await Promise.all([
    supabase
      .from("membership_plans")
      .select("*")
      .eq("business_id", ctx.business.id)
      .order("sort_order")
      .order("name"),
    supabase
      .from("client_memberships")
      .select("*, customer:customers(name, phone), plan:membership_plans(name)")
      .eq("business_id", ctx.business.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("membership_payments")
      .select("*")
      .eq("business_id", ctx.business.id)
      .order("due_date", { ascending: false })
      .limit(1000),
  ]);

  const plans = (plansRes.data ?? []) as MembershipPlan[];
  const memberships = (membershipsRes.data ?? []) as MembershipRow[];
  const payments = (paymentsRes.data ?? []) as MembershipPayment[];

  // --- Resumo (6.6): separa contratado de recebido; não conta previsto. ---
  const monthPrefix = today.slice(0, 7); // AAAA-MM
  let activeCount = 0;
  let mrrContractedMinor = 0; // receita recorrente mensal contratada
  for (const m of memberships) {
    if (m.status !== "active") continue;
    activeCount++;
    // Normaliza para equivalente mensal; pacote avulso (period null) não entra na MRR.
    if (m.period_months) mrrContractedMinor += Math.round(m.price_minor / m.period_months);
  }

  let receivedThisMonthMinor = 0;
  let pendingMinor = 0;
  let overdueCount = 0;
  for (const p of payments) {
    if (p.paid_at && p.paid_at.slice(0, 7) === monthPrefix) {
      receivedThisMonthMinor += p.amount_paid_minor;
    }
    if (p.status === "pending" || p.status === "partial") {
      pendingMinor += p.amount_due_minor - p.amount_paid_minor;
      if (paymentIsOverdue(p, today)) overdueCount++;
    }
  }

  // Status financeiro derivado por contrato (para filtros/badges).
  const financialStatus = Object.fromEntries(
    memberships.map((m) => [m.id, membershipFinancialStatus(m, today)])
  );

  return (
    <MembershipsManager
      plans={plans}
      memberships={memberships}
      payments={payments}
      financialStatus={financialStatus}
      today={today}
      businessWhatsapp={ctx.business.whatsapp}
      summary={{
        activeCount,
        mrrContractedMinor,
        receivedThisMonthMinor,
        pendingMinor,
        overdueCount,
        dueSoonCount: Object.values(financialStatus).filter((f) => f === "a_vencer").length,
      }}
    />
  );
}
