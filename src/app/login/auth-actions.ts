"use server";

/**
 * Login, cadastro e recuperação passam daqui antes do Supabase.
 * O Turnstile, quando as duas chaves existem, é conferido no siteverify.
 */

import { headers } from "next/headers";
import { z } from "zod";
import { trFor } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/notifications";
import { safeNextPath } from "@/lib/safe-next";
import { SITE_URL } from "@/lib/site";
import { verifyTurnstile, type TurnstileAction } from "@/lib/turnstile";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signInSchema } from "@/lib/validation";

type Gate = { error: "turnstile" | "invalid" | "credentials" | "unavailable" | "exists" | "create" | "send" | "wait" };

async function gate(token: string | undefined, action: TurnstileAction): Promise<Gate | null> {
  const check = await verifyTurnstile(token, action);
  if (check === "fail") return { error: "turnstile" };
  return null;
}

export async function signInWithEmail(input: {
  email: string;
  password: string;
  turnstileToken?: string;
}): Promise<Gate | { ok: true }> {
  const blocked = await gate(input.turnstileToken, "login");
  if (blocked) return blocked;

  const parsed = signInSchema.safeParse({ email: input.email, password: input.password });
  if (!parsed.success) return { error: "invalid" };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.code === "invalid_credentials" ? "credentials" : "unavailable" };
  return { ok: true };
}

export async function signUpWithEmail(input: {
  email: string;
  password: string;
  turnstileToken?: string;
  /** Dove tornare dopo la conferma via e-mail (es. l'invito nel team). */
  next?: string;
}): Promise<Gate | { ok: true; confirm: boolean }> {
  const blocked = await gate(input.turnstileToken, "signup");
  if (blocked) return blocked;

  const parsed = signInSchema.safeParse({ email: input.email, password: input.password });
  if (!parsed.success) return { error: "invalid" };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${SITE_URL}/auth/callback?next=${encodeURIComponent(safeNextPath(input.next))}` },
  });
  if (error) {
    return { error: error.message.includes("already registered") ? "exists" : "create" };
  }
  return { ok: true, confirm: !data.session };
}

const EMAIL_WAIT_MS = 60_000;
const IP_WINDOW_MS = 10 * 60_000;
const IP_MAX = 8;
// Por instância do servidor: segura rajadas sem precisar de tabela.
const lastByEmail = new Map<string, number>();
const hitsByIp = new Map<string, number[]>();

function tooMany(ip: string, now: number): boolean {
  if (hitsByIp.size > 5000) hitsByIp.clear();
  const hits = (hitsByIp.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS);
  hits.push(now);
  hitsByIp.set(ip, hits);
  return hits.length > IP_MAX;
}

/**
 * Recuperação de senha. O link sai pelo Resend, como os outros e-mails do app:
 * o envio padrão do Supabase não entrega a quem está fora da equipe do projeto.
 * O token é de uso único e não depende de cookie, então abre em qualquer
 * aparelho. Vale também para contas criadas com o Google, ainda sem senha.
 */
export async function requestPasswordReset(input: {
  email: string;
  turnstileToken?: string;
}): Promise<Gate | { ok: true }> {
  const blocked = await gate(input.turnstileToken, "recover");
  if (blocked) return blocked;

  const parsed = z.string().trim().toLowerCase().email().max(200).safeParse(input.email);
  if (!parsed.success) return { error: "invalid" };
  const email = parsed.data;

  const now = Date.now();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "?";
  if (tooMany(ip, now) || now - (lastByEmail.get(email) ?? 0) < EMAIL_WAIT_MS) return { error: "wait" };
  if (lastByEmail.size > 5000) lastByEmail.clear();
  lastByEmail.set(email, now);

  const { data, error } = await createSupabaseAdminClient().auth.admin.generateLink({ type: "recovery", email });
  if (error) {
    // Conta inexistente: mesma resposta de sucesso, para não revelar quem tem conta.
    if (error.status === 404 || error.code === "user_not_found") return { ok: true };
    console.error("requestPasswordReset generateLink", error.code, error.status);
    lastByEmail.delete(email);
    return { error: "send" };
  }

  const lang = await getLang();
  const tr = trFor(lang);
  // O token vai depois do #: não chega aos registros do servidor, e abrir o link não o gasta.
  const link = `${SITE_URL}/reimposta-password#token=${encodeURIComponent(data.properties.hashed_token)}`;
  const title = tr("Crea una nuova password", "Create a new password");
  const sent = await sendEmail({
    to: email,
    subject: `${title} — Agenda Easy`,
    html: emailLayout(
      title,
      [
        tr(
          "Abbiamo ricevuto una richiesta per creare una nuova password del tuo account Agenda Easy.",
          "We received a request to create a new password for your Agenda Easy account."
        ),
        {
          raw: `<a href="${escapeHtml(link)}" style="display:inline-block;margin:12px 0;padding:12px 22px;border-radius:99px;background:#6a2bf2;color:#fff;font-weight:700;text-decoration:none">${escapeHtml(tr("Crea nuova password", "Create new password"))}</a>`,
        },
        tr(
          "Il link funziona una sola volta e scade in poco tempo. Se non sei stato tu, ignora questa e-mail: il tuo account non cambia.",
          "The link works once and expires soon. If it wasn't you, ignore this e-mail: nothing changes in your account."
        ),
      ],
      lang
    ),
  });
  if (!sent) {
    console.error("requestPasswordReset: e-mail não enviado (conferir RESEND_API_KEY e EMAIL_FROM)");
    lastByEmail.delete(email);
    return { error: "send" };
  }
  return { ok: true };
}

/** Só a checagem, para o OAuth do Google continuar no browser. A demo não passa aqui. */
export async function assertTurnstile(input: {
  action: TurnstileAction;
  turnstileToken?: string;
}): Promise<{ ok: true } | { error: "turnstile" }> {
  const blocked = await gate(input.turnstileToken, input.action);
  if (blocked) return { error: "turnstile" };
  return { ok: true };
}
