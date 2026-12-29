"use client";

/**
 * Destinazione del link di recupero. Il token sta dopo il # e si usa solo al
 * salvataggio: i lettori di posta che aprono i link da soli non lo consumano.
 */

import { IconEye, IconEyeOff } from "@/components/icons";
import { useRef, useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Lang } from "@/lib/i18n";
import { useLang } from "@/lib/i18n/use-lang";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const COPY: Record<
  Lang,
  {
    title: string;
    sub: string;
    label: string;
    ph: string;
    hide: string;
    show: string;
    saveError: string;
    saving: string;
    save: string;
    used: string;
    same: string;
    weak: string;
    again: string;
  }
> = {
  it: {
    title: "Nuova password",
    sub: "Scegli la nuova password del tuo account.",
    label: "Nuova password",
    ph: "Minimo 8 caratteri",
    hide: "Nascondi password",
    show: "Mostra password",
    saveError:
      "Salvataggio non riuscito. Il link potrebbe essere scaduto — richiedine uno nuovo.",
    saving: "Salvataggio…",
    save: "Salva nuova password",
    used: "Questo link è già stato usato o è scaduto. Richiedine uno nuovo.",
    same: "È già la tua password attuale. Scegline un'altra o torna all'accesso.",
    weak: "Password debole. Usa almeno 8 caratteri, con lettere e numeri.",
    again: "Richiedi un nuovo link",
  },
  en: {
    title: "New password",
    sub: "Choose the new password for your account.",
    label: "New password",
    ph: "At least 8 characters",
    hide: "Hide password",
    show: "Show password",
    saveError:
      "Couldn't save. The link may have expired — request a new one.",
    saving: "Saving…",
    save: "Save new password",
    used: "This link was already used or has expired. Request a new one.",
    same: "That's already your current password. Choose another or go back to sign in.",
    weak: "Weak password. Use at least 8 characters, with letters and numbers.",
    again: "Request a new link",
  },
};

export default function ResetPasswordPage() {
  const lang = useLang();
  const t = COPY[lang];
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const verified = useRef(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (token && !verified.current) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "recovery" });
      if (error) {
        setLoading(false);
        setError(t.used);
        return;
      }
      verified.current = true;
    }
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setError(error.code === "same_password" ? t.same : error.code === "weak_password" ? t.weak : t.saveError);
      return;
    }
    window.location.assign("/dashboard");
  }

  return (
    <AuthShell lang={lang}>
        <div className="mb-1 flex items-start justify-between gap-3">
          <h1>{t.title}</h1>
          <LanguageSwitcher current={lang} />
        </div>
        <p className="lede">{t.sub}</p>
        <form onSubmit={onSubmit} className="space-y-3">
          <label className={`auth-field relative block ${error ? "is-invalid" : ""}`}>
            <span className="mb-1 block text-sm font-medium">{t.label}</span>
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error ? true : undefined}
              className="min-h-12 w-full rounded-[14px] pr-12 pl-4"
              placeholder={t.ph}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t.hide : t.show}
              className="absolute right-1 bottom-1 grid min-h-11 min-w-11 place-items-center text-zinc-400 transition-colors hover:text-zinc-700"
            >
              {showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
            </button>
          </label>
          {error && (
            <p role="alert" className="auth-alert rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="ui-press min-h-12 w-full rounded-full bg-tint py-3 font-semibold text-white disabled:opacity-60"
          >
            {loading ? t.saving : t.save}
          </button>
        </form>
        <p className="mt-4 text-center text-sm">
          <Link href="/password-dimenticata" className="font-semibold text-zinc-900 underline decoration-[var(--tint)]/50 underline-offset-4 hover:decoration-[var(--tint)]">
            {t.again}
          </Link>
        </p>
    </AuthShell>
  );
}
