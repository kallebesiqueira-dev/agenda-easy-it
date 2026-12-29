import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getLang } from "@/lib/i18n/server";
import { safeNextPath } from "@/lib/safe-next";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: lang === "en" ? "Sign in — Agenda Easy" : "Accedi — Agenda Easy",
  };
}

interface Props {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: Props) {
  const lang = await getLang();
  const params = await searchParams;
  const next = safeNextPath(params.next, "");
  const invited = next.startsWith("/invito/");
  const t =
    lang === "en"
      ? {
          title: "Sign in",
          sub: "Access your business dashboard.",
          noAccount: "Don't have an account yet?",
          signUp: "Create account",
        }
      : {
          title: "Accedi",
          sub: "Entra nel pannello della tua attività.",
          noAccount: "Non hai ancora un account?",
          signUp: "Crea account",
        };

  return (
    <AuthShell lang={lang}>
      <div className="mb-1 flex items-start justify-between gap-3">
        <h1>{t.title}</h1>
        <LanguageSwitcher current={lang} />
      </div>
      <p className="lede">{invited ? (lang === "en" ? "Sign in to accept your team invite." : "Accedi per accettare l'invito del tuo team.") : t.sub}</p>
      <AuthForm mode="login" lang={lang} callbackFailed={Boolean(params.error)} />
      <p className="mt-4 text-center text-sm text-zinc-500">
        {t.noAccount}{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-semibold text-zinc-900 underline decoration-[var(--tint)]/50 underline-offset-4 hover:decoration-[var(--tint)]">
          {t.signUp}
        </Link>
      </p>
    </AuthShell>
  );
}
