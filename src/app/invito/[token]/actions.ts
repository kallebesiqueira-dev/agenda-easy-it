"use server";

import { syncSeatBilling } from "@/lib/billing/stripe";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

const MESSAGES = perLang((tr: Tr): Record<string, string> => ({
  not_authenticated: tr("La tua sessione è scaduta. Accedi di nuovo.", "Your session has expired. Please sign in again."),
  invite_invalid: tr("Questo invito non esiste o è stato annullato.", "This invite doesn't exist or was cancelled."),
  invite_used: tr("Questo invito è già stato usato da un altro account.", "This invite was already used by another account."),
  invite_expired: tr("Questo invito è scaduto. Chiedi un nuovo link al responsabile.", "This invite has expired. Ask the manager for a new link."),
  already_member:
    tr("Questo account è già collegato a un'attività su Agenda Easy. Usa un'altra e-mail per entrare nel team.", "This account is already linked to a business on Agenda Easy. Use another e-mail to join the team."),
  professional_taken: tr("Questo collaboratore ha già un account collegato.", "This team member already has a linked account."),
}));

/** Aceita o convite com a sessão do próprio convidado e ajusta a cobrança. */
export async function acceptInvite(token: string): Promise<{ error?: string }> {
  const tr = await getT();
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) return { error: MESSAGES(tr).invite_invalid };

  const supabase = await createSupabaseServerClient();
  const { data: businessId, error } = await supabase.rpc("accept_team_invite", {
    p_token: token,
  });
  if (error) {
    const key = Object.keys(MESSAGES(tr)).find((k) => error.message.includes(k));
    if (!key) console.error("acceptInvite error", error.code);
    return { error: key ? MESSAGES(tr)[key] : tr("Non riesco ad accettare l'invito. Riprova.", "Couldn't accept the invite. Please try again.") };
  }

  // Novo funcionário com acesso: +R$ 10,00 na assinatura do negócio
  if (typeof businessId === "string") await syncSeatBilling(businessId);
  return {};
}
