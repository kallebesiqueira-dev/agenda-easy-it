"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BusinessType } from "@/types/database";
import { businessTypeOptions } from "@/lib/labels";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { createBusinessSchema } from "@/lib/validation";
import { useT } from "@/lib/i18n/use-lang";
import { zodError } from "@/lib/i18n/messages";

/** Código de indicação guardado pela landing (?ref=CÓDIGO), se houver. */
function readRefCookie(): string | null {
  const m = document.cookie.match(/(?:^|;\s*)ae_ref=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** "Barbearia do Zé" → "barbearia-do-ze" */
function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function OnboardingForm() {
  const tr = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [type, setType] = useState<BusinessType>("barbershop");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createBusinessSchema.safeParse({
      name: name.trim(),
      slug,
      business_type: type,
      timezone: "Europe/Rome",
    });
    if (!parsed.success) {
      setError(zodError(parsed.error, tr));
      return;
    }

    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.rpc("create_business", {
      p_name: parsed.data.name,
      p_slug: parsed.data.slug,
      p_business_type: parsed.data.business_type,
      p_timezone: parsed.data.timezone,
      p_ref_code: readRefCookie(),
    });
    setLoading(false);

    if (error) {
      setError(
        error.message.includes("businesses_slug_key")
          ? tr("Questo indirizzo è già in uso. Scegline un altro.", "This address is already in use. Pick another one.")
          : tr("Creazione non riuscita. Riprova.", "Couldn't create it. Please try again.")
      );
      return;
    }
    // Indicação consumida: limpa o cookie para não reaplicar em outro negócio.
    document.cookie = "ae_ref=; max-age=0; path=/";
    router.push("/app");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Nome dell'attività", "Business name")}</span>
        <input
          required
          maxLength={80}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
          className="w-full"
          placeholder="Studio Bella"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          {tr("Indirizzo della tua pagina", "Your page address")}
        </span>
        <div className="flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 focus-within:border-[var(--accent)]">
          <span className="text-sm text-[var(--label-3)]">agendaeasy.it/</span>
          <input
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugify(e.target.value));
            }}
            className="w-full border-0 bg-transparent px-0 shadow-none outline-none focus:shadow-none"
            placeholder="studio-bella"
          />
        </div>
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Tipo di attività", "Type of business")}</span>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as BusinessType)}
          className="w-full"
        >
          {businessTypeOptions(tr).map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="bg-tint w-full rounded-full py-3 font-semibold text-white disabled:opacity-60"
      >
        {loading ? tr("Creazione in corso…", "Creating…") : tr("Crea e vai al pannello", "Create and go to the dashboard")}
      </button>
    </form>
  );
}
