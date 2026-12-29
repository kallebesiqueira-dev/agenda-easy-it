"use client";

import { useState, useTransition } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { acceptInvite } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

export function AcceptInvite({ token, email }: { token: string; email: string }) {
  const tr = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function accept() {
    setError(null);
    startTransition(async () => {
      const result = await acceptInvite(token);
      if (result.error) {
        setError(result.error);
        return;
      }
      // Navegação completa: o painel renderiza já com o novo vínculo
      window.location.assign("/app");
    });
  }

  async function switchAccount() {
    await createSupabaseBrowserClient().auth.signOut({ scope: "local" });
    window.location.reload();
  }

  return (
    <div className="mt-5 space-y-3">
      <p className="text-center text-sm text-[var(--label-2)]">
        {tr("Stai entrando come", "Signing in as")} <strong className="text-[var(--label)]">{email}</strong>
      </p>
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      <button
        type="button"
        onClick={accept}
        disabled={pending}
        className="bg-tint w-full rounded-full py-3 font-semibold text-white disabled:opacity-60"
      >
        {pending ? tr("Accesso…", "Joining…") : tr("Accetta invito", "Accept invite")}
      </button>
      <button
        type="button"
        onClick={switchAccount}
        className="w-full text-center text-sm text-[var(--label-2)] underline underline-offset-4"
      >
        {tr("Usa un altro account", "Use another account")}
      </button>
    </div>
  );
}
