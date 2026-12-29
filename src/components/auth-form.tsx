"use client";

/**
 * Form unico di accesso/registrazione, bilingue (it/en). Auth fatta nel
 * browser (@supabase/ssr scrive i cookie); navigazione con reload completo
 * così il server renderizza già autenticato.
 */

import { IconEye, IconEyeOff, IconLock, IconMail } from "@/components/icons";
import { TurnstileField, turnstileRequired } from "@/components/turnstile-field";
import { useState } from "react";
import Link from "next/link";
import { signInWithEmail, signUpWithEmail } from "@/app/login/auth-actions";
import { safeNextPath } from "@/lib/safe-next";
import { trFor, type Lang } from "@/lib/i18n";
import { zodError } from "@/lib/i18n/messages";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { signInSchema } from "@/lib/validation";

const COPY: Record<
  Lang,
  {
    googleError: string;
    invalid: string;
    wrongCredentials: string;
    unavailable: string;
    callbackError: string;
    alreadyRegistered: string;
    cannotCreate: string;
    confirmationSent: string;
    google: string;
    orEmail: string;
    email: string;
    emailPh: string;
    password: string;
    passwordPh: string;
    hide: string;
    show: string;
    wait: string;
    signIn: string;
    signUp: string;
    forgot: string;
    bot: string;
  }
> = {
  it: {
    googleError: "Impossibile accedere con Google. Riprova.",
    invalid: "Dati non validi.",
    wrongCredentials: "E-mail o password errati. Hai creato l'account con Google? Usa “Continua con Google” oppure crea una password da “Ho dimenticato la password”.",
    unavailable: "Accesso non riuscito. Riprova tra poco.",
    callbackError: "L'accesso non è stato completato. Riprova in questo stesso browser.",
    alreadyRegistered: "Questa e-mail ha già un account. Accedi.",
    cannotCreate: "Impossibile creare l'account. Riprova.",
    confirmationSent: "Ti abbiamo inviato un link di conferma via e-mail.",
    google: "Continua con Google",
    orEmail: "oppure con e-mail",
    email: "E-mail",
    emailPh: "tu@esempio.com",
    password: "Password",
    passwordPh: "Minimo 8 caratteri",
    hide: "Nascondi password",
    show: "Mostra password",
    wait: "Attendi…",
    signIn: "Accedi",
    signUp: "Crea account",
    forgot: "Ho dimenticato la password",
    bot: "Verifica anti-bot non superata. Riprova.",
  },
  en: {
    googleError: "Couldn't sign in with Google. Please try again.",
    invalid: "Invalid data.",
    wrongCredentials: "Wrong e-mail or password. Did you sign up with Google? Use “Continue with Google” or create a password from “I forgot my password”.",
    unavailable: "Couldn't sign in. Try again in a moment.",
    callbackError: "Sign-in wasn't completed. Try again in this same browser.",
    alreadyRegistered: "This e-mail already has an account. Sign in instead.",
    cannotCreate: "Couldn't create the account. Please try again.",
    confirmationSent: "We've sent you a confirmation link by e-mail.",
    google: "Continue with Google",
    orEmail: "or with e-mail",
    email: "E-mail",
    emailPh: "you@example.com",
    password: "Password",
    passwordPh: "At least 8 characters",
    hide: "Hide password",
    show: "Show password",
    wait: "Please wait…",
    signIn: "Sign in",
    signUp: "Create account",
    forgot: "I forgot my password",
    bot: "Bot check failed. Please try again.",
  },
};

export function AuthForm({
  mode,
  lang = "it",
  callbackFailed = false,
}: {
  mode: "login" | "signup";
  lang?: Lang;
  callbackFailed?: boolean;
}) {
  const t = COPY[lang];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(callbackFailed ? t.callbackError : null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [turnstileOpen, setTurnstileOpen] = useState(false);
  const needsTurnstile = turnstileRequired() && !turnstileOpen;
  const invalid = Boolean(error) && error !== t.callbackError;
  const strength = passwordStrength(password);
  const strengthLabel =
    lang === "en"
      ? ["Weak", "Fair", "Good", "Strong"]
      : ["Debole", "Discreta", "Buona", "Forte"];

  async function signInWithGoogle() {
    setError(null);
    setLoading(true);
    let supabase: ReturnType<typeof createSupabaseBrowserClient>;
    try {
      supabase = createSupabaseBrowserClient();
    } catch {
      setError(t.googleError);
      setLoading(false);
      return;
    }
    const next = safeNextPath(new URLSearchParams(window.location.search).get("next"));
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        // Mostra sempre la scelta dell'account: evita di entrare con il Google sbagliato.
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setError(t.googleError);
      setTurnstileReset((value) => value + 1);
      setLoading(false);
    }
    // successo: il browser naviga verso Google — nient'altro da fare qui
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      // I messaggi degli schemi Zod sono in italiano: per l'inglese usa il
      // messaggio generico del dizionario.
      setError(
        zodError(parsed.error, trFor(lang))
      );
      return;
    }

    if (needsTurnstile && !turnstileToken) {
      setError(t.bot);
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const result = await signInWithEmail({
          email: parsed.data.email,
          password: parsed.data.password,
          turnstileToken,
        });
        if ("error" in result) {
          setError(result.error === "turnstile" ? t.bot : result.error === "invalid" ? t.invalid : result.error === "unavailable" ? t.unavailable : t.wrongCredentials);
          return;
        }
        const next = safeNextPath(new URLSearchParams(window.location.search).get("next"));
        window.location.assign(next);
      } else {
        const result = await signUpWithEmail({
          email: parsed.data.email,
          password: parsed.data.password,
          turnstileToken,
          next: safeNextPath(new URLSearchParams(window.location.search).get("next")),
        });
        if ("error" in result) {
          setError(
            result.error === "turnstile"
              ? t.bot
              : result.error === "exists"
                ? t.alreadyRegistered
                : result.error === "invalid"
                  ? t.invalid
                  : t.cannotCreate
          );
          return;
        }
        if (result.confirm) {
          setInfo(t.confirmationSent);
          return;
        }
        window.location.assign(safeNextPath(new URLSearchParams(window.location.search).get("next")));
      }
    } finally {
      setTurnstileReset((value) => value + 1);
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={signInWithGoogle}
        disabled={loading}
        className="ui-press flex min-h-12 w-full items-center justify-center gap-2 glass rounded-full py-3 font-medium hover:bg-[var(--fill)] active:scale-[0.98] disabled:opacity-60"
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
        </svg>
        {t.google}
      </button>

      <div className="my-4 flex items-center gap-3 text-xs text-zinc-400">
        <span className="h-px flex-1 bg-zinc-200" />
        {t.orEmail}
        <span className="h-px flex-1 bg-zinc-200" />
      </div>

      <form onSubmit={onSubmit} className="space-y-3">
      <label className={`auth-field block ${invalid ? "is-invalid" : ""}`}>
        <span className="mb-1 block text-sm font-medium">{t.email}</span>
        <span className="relative block">
        <IconMail size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--label-2)]" />
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={invalid || undefined}
          className="min-h-12 w-full rounded-[14px] pr-4 pl-11"
          placeholder={t.emailPh}
        />
        </span>
      </label>
      <label className={`auth-field block ${invalid ? "is-invalid" : ""}`}>
        <span className="mb-1 block text-sm font-medium">{t.password}</span>
        <div className="auth-password relative">
          <IconLock size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--label-2)]" />
          <input
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={invalid || undefined}
            className="min-h-12 w-full rounded-[14px] pr-12 pl-11"
            placeholder={t.passwordPh}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? t.hide : t.show}
            className="absolute top-1/2 right-1 grid min-h-11 min-w-11 -translate-y-1/2 place-items-center text-zinc-400 transition-colors hover:text-zinc-700"
          >
            {showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
          </button>
        </div>
      </label>
      {mode === "signup" && password.length > 0 && (
        <div className="auth-strength" data-level={strength} aria-hidden>
          {[1, 2, 3, 4].map((step) => (
            <i key={step} className={step <= strength ? "is-on" : ""} />
          ))}
          <span className="col-span-4 text-right text-[12px] font-semibold text-[var(--label-2)]">
            {strengthLabel[Math.max(0, strength - 1)]}
          </span>
        </div>
      )}

      <TurnstileField
        action={mode === "signup" ? "signup" : "login"}
        lang={lang}
        resetKey={turnstileReset}
        onToken={setTurnstileToken}
        onBypass={() => setTurnstileOpen(true)}
      />

      {error && (
        <p key={error} role="alert" className="auth-alert rounded-xl border border-red-700/15 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}
      {info && (
        <p role="status" className="rounded-xl border border-[var(--green)]/15 bg-[var(--green-bg)] px-4 py-3 text-sm text-[var(--green)]">
          {info}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || (needsTurnstile && !turnstileToken)}
        className="ui-press min-h-12 w-full rounded-full bg-tint py-3 font-semibold text-white disabled:opacity-60"
      >
        {loading ? t.wait : mode === "login" ? t.signIn : t.signUp}
      </button>

      {mode === "login" && (
        <p className="text-center text-sm">
          <Link href="/password-dimenticata" className="text-zinc-500 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900">
            {t.forgot}
          </Link>
        </p>
      )}
    </form>
    </div>
  );
}

function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(4, score);
}
