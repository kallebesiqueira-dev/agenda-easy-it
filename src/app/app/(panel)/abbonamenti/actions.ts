"use server";

/**
 * Mensalidades dos clientes (FASE 3). Toda regra financeira roda aqui no
 * servidor: preço/período vêm SEMPRE do plano no banco, nunca do browser.
 * Só managers (owner/manager) gerenciam — a RLS reforça, mas barramos antes.
 */

import { revalidatePath } from "next/cache";
import type { ClientMembership, MembershipPlan } from "@/types/database";
import { nextDueAfter } from "@/lib/memberships";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  enrollMembershipSchema,
  membershipActionSchema,
  membershipMessageSchema,
  membershipPlanInputSchema,
  membershipUsageSchema,
  recordMembershipPaymentSchema,
  uuidSchema,
} from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

const PATH = "/app/abbonamenti";

async function managerCtx() {
  const tr = await getT();
  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };
  if (!ctx.isManager) return { error: tr("Solo per chi gestisce l'attività.", "Managers only.") };
  return { ctx };
}

// --- Planos de mensalidade (modelos) ---------------------------------------

export async function saveMembershipPlan(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = membershipPlanInputSchema
    .safeParse(
      typeof input === "object" && input && "id" in input
        ? (input as Record<string, unknown>)
        : input
    );
  // id vem separado para não poluir o schema do formulário
  const id =
    typeof input === "object" && input && "id" in input
      ? uuidSchema.safeParse((input as { id?: unknown }).id).data
      : undefined;
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }

  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;

  const supabase = await createSupabaseServerClient();
  const { error } = id
    ? await supabase
        .from("membership_plans")
        .update(parsed.data)
        .eq("id", id)
        .eq("business_id", ctx.business.id)
    : await supabase
        .from("membership_plans")
        .insert({ ...parsed.data, business_id: ctx.business.id });

  if (error) {
    console.error("saveMembershipPlan error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }
  revalidatePath(PATH);
  return {};
}

export async function deleteMembershipPlan(
  id: string
): Promise<{ error?: string }> {
  const tr = await getT();
  if (!uuidSchema.safeParse(id).success) return { error: tr("Dati non validi.", "Invalid data.") };
  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("membership_plans")
    .delete()
    .eq("id", id)
    .eq("business_id", ctx.business.id);

  if (error) {
    if (error.code === "23503") {
      return {
        error:
          tr("Questo piano ha clienti collegati: disattivalo invece di eliminarlo (così restano contratti e storico).", "This plan has linked clients: turn it off instead of deleting it (contracts and history are kept)."),
      };
    }
    console.error("deleteMembershipPlan error", error);
    return { error: tr("Eliminazione non riuscita. Riprova.", "Couldn't delete. Please try again.") };
  }
  revalidatePath(PATH);
  return {};
}

// --- Contratos (vincular cliente ao plano) ---------------------------------

export async function enrollMembership(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = enrollMembershipSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;
  const supabase = await createSupabaseServerClient();

  // Plano: fonte da verdade de preço/período (nunca confiar no browser).
  const { data: plan } = await supabase
    .from("membership_plans")
    .select(
      "id, price_minor, period_months, included_services, auto_renew, default_duration_months, active"
    )
    .eq("id", parsed.data.plan_id)
    .eq("business_id", ctx.business.id)
    .maybeSingle<
      Pick<
        MembershipPlan,
        | "id"
        | "price_minor"
        | "period_months"
        | "included_services"
        | "auto_renew"
        | "default_duration_months"
        | "active"
      >
    >();
  if (!plan) return { error: tr("Piano non trovato.", "Plan not found.") };
  if (!plan.active) return { error: tr("Questo piano non è attivo.", "This plan is inactive.") };

  // Cliente por telefone normalizado: reusa se já existe (não duplica),
  // preservando o nome já cadastrado; só cria quando é novo.
  const phone = parsed.data.customer_phone;
  const { data: existing } = await supabase
    .from("customers")
    .select("id")
    .eq("business_id", ctx.business.id)
    .eq("phone", phone)
    .maybeSingle();

  let customerId = existing?.id;
  if (!customerId) {
    const { data: created, error: custErr } = await supabase
      .from("customers")
      .insert({
        business_id: ctx.business.id,
        name: parsed.data.customer_name,
        phone,
      })
      .select("id")
      .single();
    if (custErr || !created) {
      console.error("enrollMembership customer error", custErr);
      return { error: tr("Non riesco a salvare il cliente.", "Couldn't save the client.") };
    }
    customerId = created.id;
  }

  const startedAt = parsed.data.started_at;
  const endsAt = plan.default_duration_months
    ? nextDueAfter(startedAt, plan.default_duration_months)
    : null;

  // Primeira parcela vence na data de início; next_due_date = esse vencimento.
  const { data: membership, error: memErr } = await supabase
    .from("client_memberships")
    .insert({
      business_id: ctx.business.id,
      customer_id: customerId,
      plan_id: plan.id,
      price_minor: plan.price_minor,
      period_months: plan.period_months,
      included_services: plan.included_services,
      auto_renew: plan.auto_renew,
      started_at: startedAt,
      next_due_date: startedAt,
      ends_at: endsAt,
      status: "active",
      notes: parsed.data.notes,
      recorded_by: ctx.userId,
    })
    .select("id")
    .single();
  if (memErr || !membership) {
    console.error("enrollMembership error", memErr);
    return { error: tr("Non riesco a creare l'abbonamento.", "Couldn't create the membership.") };
  }

  const { error: payErr } = await supabase.from("membership_payments").insert({
    business_id: ctx.business.id,
    membership_id: membership.id,
    due_date: startedAt,
    amount_due_minor: plan.price_minor,
    status: "pending",
    recorded_by: ctx.userId,
  });
  if (payErr) console.error("enrollMembership first charge error", payErr);

  revalidatePath(PATH);
  revalidatePath("/app/report");
  return {};
}

// --- Pagamentos -------------------------------------------------------------

/**
 * Liquida uma parcela. "Pago" só nasce aqui (registro manual autorizado) —
 * nunca por ter mandado mensagem. Ao QUITAR a parcela vigente de um contrato
 * recorrente, avança o próximo vencimento e gera a parcela seguinte.
 */
export async function recordMembershipPayment(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = recordMembershipPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;
  const supabase = await createSupabaseServerClient();

  // Parcela + valor devido (fonte da verdade no banco).
  const { data: payment } = await supabase
    .from("membership_payments")
    .select("id, membership_id, due_date, amount_due_minor, status")
    .eq("id", parsed.data.payment_id)
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  if (!payment) return { error: tr("Rata non trovata.", "Payment not found.") };
  if (payment.status === "paid" || payment.status === "canceled") {
    return { error: tr("Questa rata è già chiusa.", "This payment is already closed.") };
  }

  const received = parsed.data.amount_paid_minor;
  const full = received >= payment.amount_due_minor;
  const status = full ? "paid" : "partial";

  const { error: updErr } = await supabase
    .from("membership_payments")
    .update({
      amount_paid_minor: received,
      paid_at: new Date().toISOString(),
      method: parsed.data.method,
      transaction_ref: parsed.data.transaction_ref,
      notes: parsed.data.notes,
      status,
    })
    .eq("id", payment.id)
    .eq("business_id", ctx.business.id);
  if (updErr) {
    console.error("recordMembershipPayment error", updErr);
    return { error: tr("Registrazione non riuscita. Riprova.", "Couldn't record it. Please try again.") };
  }

  // Quitação total → roll-forward do ciclo (só contratos recorrentes ativos).
  if (full) {
    const { data: m } = await supabase
      .from("client_memberships")
      .select("id, period_months, next_due_date, ends_at, status")
      .eq("id", payment.membership_id)
      .eq("business_id", ctx.business.id)
      .maybeSingle<
        Pick<
          ClientMembership,
          "id" | "period_months" | "next_due_date" | "ends_at" | "status"
        >
      >();

    if (m && m.status === "active" && m.period_months) {
      const upcoming = nextDueAfter(payment.due_date, m.period_months);
      const withinContract = upcoming && (!m.ends_at || upcoming <= m.ends_at);

      await supabase
        .from("client_memberships")
        .update({ next_due_date: withinContract ? upcoming : null })
        .eq("id", m.id)
        .eq("business_id", ctx.business.id);

      if (withinContract) {
        await supabase.from("membership_payments").insert({
          business_id: ctx.business.id,
          membership_id: m.id,
          due_date: upcoming,
          amount_due_minor: payment.amount_due_minor,
          status: "pending",
          recorded_by: ctx.userId,
        });
      }
    }
  }

  revalidatePath(PATH);
  revalidatePath("/app/report");
  return {};
}

// --- Suspender / reativar / cancelar / renovar / trocar plano --------------

export async function membershipAction(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = membershipActionSchema.safeParse(input);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };
  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;
  const supabase = await createSupabaseServerClient();

  const { data: m } = await supabase
    .from("client_memberships")
    .select("id, period_months, next_due_date, ends_at, price_minor, status")
    .eq("id", parsed.data.membership_id)
    .eq("business_id", ctx.business.id)
    .maybeSingle<
      Pick<
        ClientMembership,
        | "id"
        | "period_months"
        | "next_due_date"
        | "ends_at"
        | "price_minor"
        | "status"
      >
    >();
  if (!m) return { error: tr("Abbonamento non trovato.", "Membership not found.") };

  const patch: Partial<ClientMembership> = {};
  switch (parsed.data.action) {
    case "suspend":
      patch.status = "suspended";
      break;
    case "reactivate":
      patch.status = "active";
      break;
    case "cancel":
      patch.status = "canceled";
      patch.canceled_at = new Date().toISOString();
      break;
    case "change_plan": {
      if (!parsed.data.new_plan_id) return { error: tr("Scegli il nuovo piano.", "Choose the new plan.") };
      const { data: plan } = await supabase
        .from("membership_plans")
        .select("id, price_minor, period_months, included_services, active")
        .eq("id", parsed.data.new_plan_id)
        .eq("business_id", ctx.business.id)
        .maybeSingle<
          Pick<
            MembershipPlan,
            "id" | "price_minor" | "period_months" | "included_services" | "active"
          >
        >();
      if (!plan || !plan.active) return { error: tr("Il nuovo piano non è valido.", "The new plan isn't valid.") };
      // Vale a partir do próximo ciclo: re-snapshot sem mexer no histórico.
      patch.plan_id = plan.id;
      patch.price_minor = plan.price_minor;
      patch.period_months = plan.period_months;
      patch.included_services = plan.included_services;
      break;
    }
    case "renew": {
      // Reabre um contrato encerrado: volta a ativo e gera cobrança para hoje.
      patch.status = "active";
      patch.canceled_at = null;
      break;
    }
  }

  const { error } = await supabase
    .from("client_memberships")
    .update(patch)
    .eq("id", m.id)
    .eq("business_id", ctx.business.id);
  if (error) {
    console.error("membershipAction error", error);
    return { error: tr("Operazione non riuscita.", "Couldn't complete the action.") };
  }
  revalidatePath(PATH);
  revalidatePath("/app/report");
  return {};
}

// --- Cobrança manual (gera uma parcela pendente para hoje) ------------------

export async function generateMembershipCharge(
  membershipId: string
): Promise<{ error?: string }> {
  const tr = await getT();
  if (!uuidSchema.safeParse(membershipId).success)
    return { error: tr("Dati non validi.", "Invalid data.") };
  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;
  const supabase = await createSupabaseServerClient();

  const { data: m } = await supabase
    .from("client_memberships")
    .select("id, price_minor, next_due_date, status")
    .eq("id", membershipId)
    .eq("business_id", ctx.business.id)
    .maybeSingle<
      Pick<ClientMembership, "id" | "price_minor" | "next_due_date" | "status">
    >();
  if (!m) return { error: tr("Abbonamento non trovato.", "Membership not found.") };
  if (m.status !== "active") return { error: tr("Il contratto non è attivo.", "The contract isn't active.") };

  const due =
    m.next_due_date ?? new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from("membership_payments").insert({
    business_id: ctx.business.id,
    membership_id: m.id,
    due_date: due,
    amount_due_minor: m.price_minor,
    status: "pending",
    recorded_by: ctx.userId,
  });
  if (error) {
    console.error("generateMembershipCharge error", error);
    return { error: tr("Non riesco a creare la rata.", "Couldn't create the payment.") };
  }
  revalidatePath(PATH);
  return {};
}

// --- Uso de benefício incluído ---------------------------------------------

export async function recordMembershipUsage(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = membershipUsageSchema.safeParse(input);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };
  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.from("membership_usage").insert({
    business_id: ctx.business.id,
    membership_id: parsed.data.membership_id,
    appointment_id: parsed.data.appointment_id,
    note: parsed.data.note,
    recorded_by: ctx.userId,
  });
  if (error) {
    // unique parcial: atendimento já contabilizado
    if (error.code === "23505") {
      return { error: tr("Questo appuntamento è già collegato a un servizio incluso.", "This appointment is already linked to an included service.") };
    }
    console.error("recordMembershipUsage error", error);
    return { error: tr("Non riesco a registrare l'utilizzo.", "Couldn't record the usage.") };
  }
  revalidatePath(PATH);
  return {};
}

// --- Log de comunicação de cobrança ----------------------------------------

export async function logMembershipMessage(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = membershipMessageSchema.safeParse(input);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };
  const guard = await managerCtx();
  if ("error" in guard) return guard;
  const { ctx } = guard;
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.from("membership_messages").insert({
    business_id: ctx.business.id,
    membership_id: parsed.data.membership_id,
    channel: parsed.data.channel,
    body: parsed.data.body,
    recorded_by: ctx.userId,
  });
  if (error) {
    console.error("logMembershipMessage error", error);
    return { error: tr("Non riesco a registrare il messaggio.", "Couldn't record the message.") };
  }
  revalidatePath(PATH);
  return {};
}
