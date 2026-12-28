"use server";

/**
 * Painel administrativo — convites e acesso dos funcionários.
 *
 * Toda action exige owner/manager e usa o client com a sessão do gestor:
 * a RLS (team_invites/professionals/business_members só para gestores)
 * é a autoridade final. O admin client entra só para recalcular a cobrança.
 */

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { syncSeatBilling } from "@/lib/billing/stripe";
import { todayInTz, zonedTimeToUtc } from "@/lib/dates";
import { addMonthsISO } from "@/lib/memberships";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation";
import { saveProfessional } from "../professionals/actions";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

export interface InviteResult {
  error?: string;
  /** Token do convite; o link é montado no cliente: {origin}/invito/{token}. */
  token?: string;
}

async function managerContext() {
  const tr = await getT();
  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta. Accedi di nuovo.", "Session expired. Please sign in again.") } as const;
  if (!ctx.isManager) return { error: tr("Solo il responsabile dell'attività può farlo.", "Only a manager can do this.") } as const;
  return { ctx } as const;
}

/**
 * Define a comissão de um profissional (null = sem comissão). Vale para o que
 * for concluído daqui em diante; opcionalmente, para os concluídos deste mês.
 */
export async function setCommission(input: {
  professionalId: string;
  percent: number | null;
  applyToCurrentMonth: boolean;
}): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = z
    .object({
      professionalId: uuidSchema,
      percent: z.number().int().min(0).max(100).nullable(),
      applyToCurrentMonth: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return { error: tr("Provvigione non valida: usa un numero intero da 0 a 100.", "Invalid commission: use a whole number from 0 to 100.") };

  const m = await managerContext();
  if ("error" in m) return { error: m.error };
  const { business } = m.ctx;
  const { professionalId, percent, applyToCurrentMonth } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { error } =
    percent === null
      ? await supabase
          .from("professional_commissions")
          .delete()
          .eq("professional_id", professionalId)
          .eq("business_id", business.id)
      : await supabase.from("professional_commissions").upsert({
          professional_id: professionalId,
          business_id: business.id,
          percent,
          updated_at: new Date().toISOString(),
        });
  if (error) {
    console.error("setCommission error", error.code);
    return { error: tr("Non riesco a salvare la provvigione. Riprova.", "Couldn't save the commission. Please try again.") };
  }

  if (applyToCurrentMonth) {
    const first = `${todayInTz(business.timezone).slice(0, 7)}-01`;
    const { error: applyError } = await supabase
      .from("appointments")
      .update({ commission_percent: percent })
      .eq("business_id", business.id)
      .eq("professional_id", professionalId)
      .eq("status", "completed")
      .gte("starts_at", zonedTimeToUtc(first, "00:00", business.timezone).toISOString())
      .lt("starts_at", zonedTimeToUtc(addMonthsISO(first, 1), "00:00", business.timezone).toISOString());
    if (applyError) {
      console.error("setCommission apply error", applyError.code);
      return { error: tr("La provvigione è salvata, ma non è stata applicata agli appuntamenti già conclusi del mese. Riprova.", "The commission was saved but not applied to this month's completed appointments. Please try again.") };
    }
  }

  revalidatePath("/app/admin");
  revalidatePath("/app/report");
  return {};
}

/**
 * Gera (ou renova) o convite de um profissional. Sem professionalId, cria
 * antes o profissional com o nome informado (com turnos padrão).
 */
export async function createInvite(input: {
  professionalId?: string;
  name?: string;
}): Promise<InviteResult> {
  const tr = await getT();
  const parsed = z
    .object({
      professionalId: uuidSchema.optional(),
      name: z.string().trim().min(2, tr("Scrivi il nome del collaboratore.", "Enter the team member's name.")).max(60).optional(),
    })
    .refine((v) => v.professionalId || v.name, tr("Indica il collaboratore.", "Choose the team member."))
    .safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }

  const m = await managerContext();
  if ("error" in m) return { error: m.error };
  const { ctx } = m;
  const supabase = await createSupabaseServerClient();

  let professionalId = parsed.data.professionalId;
  if (!professionalId) {
    const created = await saveProfessional({ display_name: parsed.data.name!, active: true });
    if (created.error || !created.id) {
      return { error: created.error ?? tr("Non riesco a creare il collaboratore.", "Couldn't create the team member.") };
    }
    professionalId = created.id;
  }

  const { data: prof } = await supabase
    .from("professionals")
    .select("id, user_id")
    .eq("id", professionalId)
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  if (!prof) return { error: tr("Collaboratore non trovato.", "Team member not found.") };
  if (prof.user_id) return { error: tr("Questo collaboratore ha già un accesso proprio.", "This team member already has their own login.") };

  // Um convite pendente por vez: o anterior deixa de valer.
  await supabase
    .from("team_invites")
    .update({ status: "revoked" })
    .eq("business_id", ctx.business.id)
    .eq("professional_id", professionalId)
    .eq("status", "pending");

  const token = randomBytes(24).toString("base64url"); // 32 caracteres
  const { error } = await supabase.from("team_invites").insert({
    business_id: ctx.business.id,
    professional_id: professionalId,
    token,
    created_by: ctx.userId,
  });
  if (error) {
    console.error("createInvite error", error.code);
    return { error: tr("Non riesco a creare l'invito. Riprova.", "Couldn't create the invite. Please try again.") };
  }

  revalidatePath("/app/admin");
  return { token };
}

export async function revokeInvite(inviteId: string): Promise<{ error?: string }> {
  const tr = await getT();
  if (!uuidSchema.safeParse(inviteId).success) return { error: tr("Dati non validi.", "Invalid data.") };
  const m = await managerContext();
  if ("error" in m) return { error: m.error };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("team_invites")
    .update({ status: "revoked" })
    .eq("id", inviteId)
    .eq("business_id", m.ctx.business.id)
    .eq("status", "pending");
  if (error) {
    console.error("revokeInvite error", error.code);
    return { error: tr("Non riesco ad annullare l'invito.", "Couldn't cancel the invite.") };
  }
  revalidatePath("/app/admin");
  return {};
}

/**
 * Tira o acesso próprio do funcionário: ele perde o login no negócio e a
 * cobrança de R$ 10,00 deixa de existir. O profissional continua na agenda
 * (histórico e link de agendamento preservados).
 */
export async function removeAccess(professionalId: string): Promise<{ error?: string }> {
  const tr = await getT();
  if (!uuidSchema.safeParse(professionalId).success) return { error: tr("Dati non validi.", "Invalid data.") };
  const m = await managerContext();
  if ("error" in m) return { error: m.error };
  const { ctx } = m;

  const supabase = await createSupabaseServerClient();
  const { data: prof } = await supabase
    .from("professionals")
    .select("id, user_id")
    .eq("id", professionalId)
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  if (!prof?.user_id) return { error: tr("Questo collaboratore non ha un accesso proprio.", "This team member doesn't have their own login.") };
  if (prof.user_id === ctx.userId) return { error: tr("Non puoi togliere il tuo stesso accesso.", "You can't remove your own access.") };

  const { error: memberError } = await supabase
    .from("business_members")
    .delete()
    .eq("business_id", ctx.business.id)
    .eq("user_id", prof.user_id)
    .eq("role", "professional"); // nunca remove owner/manager por aqui
  if (memberError) {
    console.error("removeAccess member error", memberError.code);
    return { error: tr("Non riesco a togliere l'accesso.", "Couldn't remove access.") };
  }

  const { error: profError } = await supabase
    .from("professionals")
    .update({ user_id: null })
    .eq("id", professionalId)
    .eq("business_id", ctx.business.id);
  if (profError) console.error("removeAccess professional error", profError.code);

  await syncSeatBilling(ctx.business.id);
  revalidatePath("/app/admin");
  return {};
}

/**
 * Lixeira: tira da equipe quem não está mais no negócio (teste, demitido,
 * convite que não vingou). Se tinha login, perde o acesso na hora. Sem agendamentos, o cadastro é apagado de vez; com
 * histórico, é arquivado (inativo e fora das listas), para não distorcer
 * relatórios antigos.
 */
export async function deleteMember(
  professionalId: string
): Promise<{ error?: string; archived?: boolean }> {
  const tr = await getT();
  if (!uuidSchema.safeParse(professionalId).success) return { error: tr("Dati non validi.", "Invalid data.") };
  const m = await managerContext();
  if ("error" in m) return { error: m.error };
  const { ctx } = m;

  const supabase = await createSupabaseServerClient();
  const { data: prof } = await supabase
    .from("professionals")
    .select("id, user_id")
    .eq("id", professionalId)
    .eq("business_id", ctx.business.id)
    .is("archived_at", null)
    .maybeSingle();
  if (!prof) return { error: tr("Collaboratore non trovato.", "Team member not found.") };
  if (prof.user_id === ctx.userId) return { error: tr("Non puoi eliminare te stesso.", "You can't delete yourself.") };

  // Demitido com login: corta o acesso primeiro (só papel professional —
  // nunca remove owner/manager por aqui) e recalcula a cobrança no fim.
  const hadAccess = Boolean(prof.user_id);
  if (hadAccess) {
    const { error: memberError } = await supabase
      .from("business_members")
      .delete()
      .eq("business_id", ctx.business.id)
      .eq("user_id", prof.user_id!)
      .eq("role", "professional");
    if (memberError) {
      console.error("deleteMember member error", memberError.code);
      return { error: tr("Non riesco a togliere l'accesso. Riprova.", "Couldn't remove access. Please try again.") };
    }
    await supabase
      .from("professionals")
      .update({ user_id: null })
      .eq("id", professionalId)
      .eq("business_id", ctx.business.id);
  }

  // Convites (pendentes ou antigos) não servem mais para nada.
  await supabase
    .from("team_invites")
    .delete()
    .eq("business_id", ctx.business.id)
    .eq("professional_id", professionalId);

  const { count } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("business_id", ctx.business.id)
    .eq("professional_id", professionalId);

  if (!count) {
    const { error } = await supabase
      .from("professionals")
      .delete()
      .eq("id", professionalId)
      .eq("business_id", ctx.business.id);
    if (!error) {
      if (hadAccess) await syncSeatBilling(ctx.business.id);
      revalidatePath("/app/admin");
      revalidatePath("/app/professionals");
      return {};
    }
    if (error.code !== "23503") {
      console.error("deleteMember delete error", error.code);
      return { error: tr("Eliminazione non riuscita. Riprova.", "Couldn't delete. Please try again.") };
    }
    // Corrida: ganhou um agendamento no meio do caminho → arquiva.
  }

  const { error } = await supabase
    .from("professionals")
    .update({ active: false, archived_at: new Date().toISOString() })
    .eq("id", professionalId)
    .eq("business_id", ctx.business.id);
  if (error) {
    console.error("deleteMember archive error", error.code);
    return { error: tr("Eliminazione non riuscita. Riprova.", "Couldn't delete. Please try again.") };
  }
  if (hadAccess) await syncSeatBilling(ctx.business.id);
  revalidatePath("/app/admin");
  revalidatePath("/app/professionals");
  return { archived: true };
}
