"use client";

import { useT } from "@/lib/i18n/use-lang";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const tr = useT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-zinc-100 px-4 text-center text-zinc-900">
      <h1 className="text-xl font-bold">{tr("Qualcosa è andato storto", "Something went wrong")}</h1>
      <p className="mt-1 max-w-sm text-sm text-zinc-500">
        {tr("Riprova tra poco. Se continua, scrivi al supporto.", "Try again in a moment. If it keeps happening, contact support.")}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-xl bg-zinc-900 px-5 py-2.5 font-semibold text-white"
      >
        {tr("Riprova", "Try again")}
      </button>
    </main>
  );
}
