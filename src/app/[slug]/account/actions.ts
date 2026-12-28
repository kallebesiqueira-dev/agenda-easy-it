"use server";

/**
 * Login do portal do cliente por OTP de e-mail. Roda com service role (o
 * visitante é anônimo). Telefone + e-mail precisam conferir: com e-mail
 * vinculado, o digitado tem de ser o mesmo; sem e-mail vinculado, o digitado
 * tem de ter sido usado pelo cliente numa reserva JÁ ATENDIDA (concluída) deste
 * estabelecimento, e fica vinculado ao confirmar o código.
 */

import { cookies } from "next/headers";
import { z } from "zod";
import {
  generateOtpCode,
  hashOtpCode,
  maskEmail,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MIN,
  PORTAL_COOKIE,
  SESSION_TTL_DAYS,
} from "@/lib/customer-portal";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/notifications";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { phoneSchema, slugSchema } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

const DAY_MS = 86_400_000;

const requestSchema = z.object({
  slug: slugSchema,
  phone: phoneSchema,
  email: z.string().trim().email("E-mail non valida.").max(160),
});

const verifySchema = z.object({
  slug: slugSchema,
  phone: phoneSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Codice di 6 cifre."),
});

async function findBusinessAndCustomer(slug: string, phone: string) {
  const admin = createSupabaseAdminClient();
  const { data: business } = await admin
    .from("businesses")
    .select("id, name")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (!business) return { admin, business: null, customer: null };
  const { data: customer } = await admin
    .from("customers")
    .select("id, name, email")
    .eq("business_id", business.id)
    .eq("phone", phone)
    .maybeSingle();
  return { admin, business, customer };
}

export async function requestCustomerOtp(
  input: unknown
): Promise<{ ok?: boolean; email?: string; error?: string }> {
  const tr = await getT();
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
  const { admin, business, customer } = await findBusinessAndCustomer(
    parsed.data.slug,
    parsed.data.phone
  );
  // Mesma resposta para telefone inexistente e e-mail que não confere: não
  // revela quem é cliente deste estabelecimento.
  const notFound = {
    error: tr("Non troviamo un account con questo telefono e questa e-mail. Al primo accesso usa l'e-mail della prenotazione: l'account si attiva dopo il primo appuntamento concluso.", "We can't find an account with this phone and e-mail. The first time, use the e-mail from your booking: your account opens after your first completed appointment."),
  };
  if (!business || !customer) return notFound;

  // Sem e-mail vinculado, o código só vai para um e-mail informado numa reserva
  // que o estabelecimento concluiu, ou seja, de alguém que foi atendido. Só ter
  // reservado não prova nada: a reserva é pública, e quem soubesse o telefone
  // de alguém reservava com o próprio e-mail, entrava no portal dessa pessoa e
  // ainda vinculava o e-mail dele à conta (o dono real ficava fora).
  const typedEmail = parsed.data.email.toLowerCase();
  if (customer.email) {
    // Já vinculado: o e-mail digitado precisa ser o mesmo (sem isso, qualquer
    // telefone digitado confirmava ser cliente e disparava um e-mail).
    if (customer.email.toLowerCase() !== typedEmail) return notFound;
  } else {
    const { data: usedBefore } = await admin
      .from("appointments")
      .select("id")
      .eq("business_id", business.id)
      .eq("customer_id", customer.id)
      .eq("status", "completed")
      // ilike = comparação sem caixa; escapa os curingas % e _ do LIKE.
      .ilike("customer_email", typedEmail.replace(/[\\%_]/g, (c) => `\\${c}`))
      .limit(1);
    if (!usedBefore || usedBefore.length === 0) return notFound;
  }

  // Cooldown: evita reenvio em rajada (email-bombing / brute force).
  const { data: pending } = await admin
    .from("customer_otp")
    .select("created_at")
    .eq("customer_id", customer.id)
    .maybeSingle();
  if (pending && Date.now() - new Date(pending.created_at).getTime() < 60_000) {
    return { error: tr("Aspetta un minuto prima di chiedere un nuovo codice.", "Wait a minute before asking for a new code.") };
  }

  // Vinculado → sempre ao e-mail salvo; senão, ao digitado (TOFU).
  const target = customer.email ?? typedEmail;
  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + OTP_TTL_MIN * 60_000).toISOString();

  const { error } = await admin.from("customer_otp").upsert({
    customer_id: customer.id,
    business_id: business.id,
    code_hash: hashOtpCode(code),
    email: target,
    attempts: 0,
    expires_at: expiresAt,
    // O upsert não renova o default: sem isto o cooldown só valia no 1º pedido.
    created_at: new Date().toISOString(),
  });
  if (error) {
    console.error("requestCustomerOtp upsert error", error);
    return { error: tr("Non riesco a creare il codice. Riprova.", "Couldn't create the code. Please try again.") };
  }

  const sent = await sendEmail({
    to: target,
    subject: tr(`Il tuo codice di accesso — ${business.name}`, `Your access code — ${business.name}`),
    html: emailLayout(tr("Il tuo codice di accesso", "Your access code"), [
      { raw: tr(`Usa il codice qui sotto per entrare nel tuo account da <strong>${escapeHtml(business.name)}</strong>:`, `Use the code below to sign in to your account at <strong>${escapeHtml(business.name)}</strong>:`) },
      { raw: `<div style="font-size:28px;font-weight:700;letter-spacing:6px;margin:12px 0">${code}</div>` },
      tr(`Il codice scade tra ${OTP_TTL_MIN} minuti. Se non sei stato tu, ignora questa e-mail.`, `The code expires in ${OTP_TTL_MIN} minutes. If this wasn't you, ignore this e-mail.`),
    ]),
  });
  // Sem isto a pessoa esperaria um código que nunca chega.
  if (!sent) return { error: tr("Non riusciamo a inviare l'e-mail ora. Riprova tra un minuto.", "We can't send the e-mail right now. Try again in a minute.") };

  return { ok: true, email: maskEmail(target) };
}

export async function verifyCustomerOtp(
  input: unknown
): Promise<{ ok?: boolean; error?: string }> {
  const tr = await getT();
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }
  const { admin, business, customer } = await findBusinessAndCustomer(
    parsed.data.slug,
    parsed.data.phone
  );
  if (!business || !customer) return { error: tr("Codice errato o scaduto.", "Wrong or expired code.") };

  const { data: otp } = await admin
    .from("customer_otp")
    .select("*")
    .eq("customer_id", customer.id)
    .maybeSingle();
  if (!otp) return { error: tr("Chiedi un nuovo codice.", "Ask for a new code.") };
  if (new Date(otp.expires_at).getTime() < Date.now()) {
    return { error: tr("Il codice è scaduto. Chiedine uno nuovo.", "The code has expired. Ask for a new one.") };
  }
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    return { error: tr("Troppi tentativi. Chiedi un nuovo codice.", "Too many attempts. Ask for a new code.") };
  }
  if (hashOtpCode(parsed.data.code) !== otp.code_hash) {
    await admin
      .from("customer_otp")
      .update({ attempts: otp.attempts + 1 })
      .eq("customer_id", customer.id);
    return { error: tr("Codice errato.", "Wrong code.") };
  }

  // Sucesso: vincula o e-mail (se ainda não tinha) e abre sessão.
  if (!customer.email) {
    await admin.from("customers").update({ email: otp.email }).eq("id", customer.id);
  }
  await admin.from("customer_otp").delete().eq("customer_id", customer.id);

  const { data: session, error: sErr } = await admin
    .from("customer_sessions")
    .insert({
      business_id: business.id,
      customer_id: customer.id,
      expires_at: new Date(Date.now() + SESSION_TTL_DAYS * DAY_MS).toISOString(),
    })
    .select("token")
    .single();
  if (sErr || !session) {
    console.error("verifyCustomerOtp session error", sErr);
    return { error: tr("Accesso non riuscito. Riprova.", "Couldn't sign you in. Please try again.") };
  }

  const jar = await cookies();
  jar.set(PORTAL_COOKIE, session.token as string, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  });
  return { ok: true };
}

export async function customerLogout(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(PORTAL_COOKIE)?.value;
  if (token) {
    const admin = createSupabaseAdminClient();
    await admin.from("customer_sessions").delete().eq("token", token);
  }
  jar.delete(PORTAL_COOKIE);
}
