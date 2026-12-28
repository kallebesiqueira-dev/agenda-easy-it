/**
 * Portal do cliente (FASE 11): utilitários de OTP e sessão.
 * Server-only — usa node:crypto e roda nas server actions/páginas do portal.
 */

import "server-only";
import { createHash, randomInt } from "crypto";

export const PORTAL_COOKIE = "ae_cliente";
export const OTP_TTL_MIN = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_TTL_DAYS = 30;

/** Código numérico de 6 dígitos (criptograficamente aleatório). */
export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Hash do código (nunca guardamos o código em claro). */
export function hashOtpCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/** Mascara o e-mail para exibir onde o código foi enviado (jo***@gmail.com). */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  const head = user.slice(0, 2);
  return `${head}${"*".repeat(Math.max(1, user.length - 2))}@${domain}`;
}
