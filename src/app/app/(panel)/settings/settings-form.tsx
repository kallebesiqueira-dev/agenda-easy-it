"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BusinessSettingsInput } from "@/lib/validation";
import type { BusinessType } from "@/types/database";
import { businessTypeOptions } from "@/lib/labels";
import { mediaUrl, uploadMedia } from "@/lib/storage";
import { IconBell, IconChevronRight } from "@/components/icons";
import { PageHero } from "@/components/page-hero";
import { ErrorNote, TabPanels } from "@/components/panel/client";
import { BTN_PRIMARY, Panel } from "@/components/panel/ui";
import { saveSettings } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

export function SettingsForm({
  businessId,
  initial,
  slug,
}: {
  businessId: string;
  initial: BusinessSettingsInput;
  slug: string;
}) {
  const tr = useT();
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [tab, setTab] = useState("negocio");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof BusinessSettingsInput>(
    key: K,
    value: BusinessSettingsInput[K]
  ) {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: value }));
  }

  /** Inputs de texto opcionais: string vazia vira null no submit. */
  const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      let logoPath = form.logo_path;
      let coverPath = form.cover_path;
      try {
        if (logoFile) logoPath = await uploadMedia(businessId, "logo", logoFile);
        if (coverFile)
          coverPath = await uploadMedia(businessId, "cover", coverFile);
      } catch {
        setError(tr("Non riesco a caricare l'immagine. Riprova.", "Couldn't upload the image. Please try again."));
        return;
      }
      const result = await saveSettings({
        ...form,
        logo_path: logoPath,
        cover_path: coverPath,
        custom_professional_label: orNull(form.custom_professional_label ?? ""),
        address: orNull(form.address ?? ""),
        phone: orNull(form.phone ?? ""),
        whatsapp: orNull(form.whatsapp ?? ""),
      });
      if (result.error) setError(result.error);
      else {
        setForm((f) => ({ ...f, logo_path: logoPath, cover_path: coverPath }));
        setLogoFile(null);
        setCoverFile(null);
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      // Campo obrigatório vazio em outra aba: volta para ela, senão o aviso não aparece.
      onInvalidCapture={() => setTab("negocio")}
      className="space-y-4"
    >
      <PageHero title={tr("Impostazioni", "Settings")} subtitle={tr("Il volto della tua attività sulla pagina pubblica", "How your business looks on the public page")} />
      <Link href="/app/settings/notifiche" className="ui-press flex min-h-14 items-center gap-3 rounded-[16px] border border-[var(--border)] bg-card px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[var(--tint-soft)] text-[var(--tint)]"><IconBell size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="ios-headline block">{tr("Notifiche", "Notifications")}</span>
          <span className="ios-footnote block text-[var(--label-2)]">{tr("Scegli gli avvisi su questo dispositivo", "Choose the alerts on this device")}</span>
        </span>
        <IconChevronRight size={18} className="shrink-0 text-[var(--label-3)]" />
      </Link>
      <TabPanels
        label={tr("Impostazioni", "Settings")}
        value={tab}
        onChange={setTab}
        tabs={[
          {
            key: "negocio",
            label: tr("Attività", "Business"),
            content: (
              <Panel title={tr("Dati dell'attività", "Business details")}>
                <div className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Nome", "Name")}</span>
          <input
            required
            maxLength={80}
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            className="w-full"
          />
        </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium">{tr("Tipo", "Type")}</span>
            <select
              value={form.business_type}
              onChange={(e) =>
                set("business_type", e.target.value as BusinessType)
              }
              className="w-full"
            >
              {businessTypeOptions(tr).map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">
            {tr("Come chiamare il team (facoltativo)", "What to call your team (optional)")}
          </span>
          <input
            maxLength={30}
            value={form.custom_professional_label ?? ""}
            onChange={(e) => set("custom_professional_label", e.target.value)}
            className="w-full"
            placeholder={tr("Es.: \"Barbiere\", \"Onicotecnica\"", "E.g. \"Barber\", \"Nail artist\"")}
          />
        </label>

                </div>
              </Panel>
            ),
          },
          {
            key: "aparencia",
            label: tr("Aspetto", "Look"),
            content: (
              <Panel title={tr("Logo, copertina e colore", "Logo, cover and colour")}>
                <div className="space-y-5">
        <div>
          <span className="mb-1 block text-sm font-medium">
            {tr("Foto profilo / logo", "Profile photo / logo")}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {logoFile || form.logo_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={
                  logoFile
                    ? URL.createObjectURL(logoFile)
                    : mediaUrl(form.logo_path)!
                }
                alt="Logo"
                className="size-16 rounded-2xl bg-white object-contain p-0.5 ring-1 ring-zinc-200"
              />
            ) : (
              <div className="flex size-16 items-center justify-center rounded-2xl bg-zinc-100 text-xl font-bold text-zinc-300">
                {form.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                className="block w-full max-w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white"
              />
              {(form.logo_path || logoFile) && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoFile(null);
                    set("logo_path", null);
                  }}
                  className="text-xs text-zinc-500 underline"
                >
                  {tr("Togli foto", "Remove photo")}
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <span className="mb-1 block text-sm font-medium">
            {tr("Copertina della pagina", "Page cover")}
          </span>
          {coverFile || form.cover_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={
                coverFile
                  ? URL.createObjectURL(coverFile)
                  : mediaUrl(form.cover_path)!
              }
              alt={tr("Copertina", "Cover")}
              className="aspect-[5/2] w-full rounded-xl object-cover sm:aspect-[3/1]"
              style={{ objectPosition: `50% ${form.cover_position}%` }}
            />
          ) : (
            <div className="flex aspect-[5/2] w-full items-center justify-center rounded-xl bg-zinc-100 text-sm text-zinc-400 sm:aspect-[3/1]">
              {tr("Senza copertina, la pagina usa il colore del marchio", "Without a cover, the page uses your brand colour")}
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
              className="block w-full max-w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white sm:w-auto"
            />
            {(form.cover_path || coverFile) && (
              <button
                type="button"
                onClick={() => {
                  setCoverFile(null);
                  set("cover_path", null);
                }}
                className="whitespace-nowrap text-xs text-zinc-500 underline"
              >
                {tr("Togli copertina", "Remove cover")}
              </button>
            )}
          </div>
          <span className="mt-1 block text-xs text-zinc-400">
            {tr("Dimensione ideale: 1500 × 500 px. Vanno bene anche altre foto: regola l'inquadratura e guarda qui sopra come la vedrà il cliente.", "Ideal size: 1500 × 500 px. Other photos work too: adjust the framing and see above how clients will see it.")}
          </span>
          {(coverFile || form.cover_path) && (
            <label className="mt-2 block">
              <span className="mb-1 flex justify-between text-xs text-zinc-500">
                <span>{tr("Regola l'inquadratura (↑ alto · ↓ basso)", "Adjust framing (↑ top · ↓ bottom)")}</span>
                <span>{form.cover_position}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={form.cover_position}
                onChange={(e) =>
                  set("cover_position", Number(e.target.value))
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>
          )}
        </div>

          <label className="block sm:max-w-48">
            <span className="mb-1 block text-sm font-medium">{tr("Colore del marchio", "Brand colour")}</span>
            <input
              type="color"
              value={form.brand_primary}
              onChange={(e) => set("brand_primary", e.target.value)}
              className="h-[42px] w-full"
            />
          </label>
                </div>
              </Panel>
            ),
          },
          {
            key: "contato",
            label: tr("Contatti", "Contact"),
            content: (
              <Panel title={tr("Indirizzo e telefoni", "Address and phones")} subtitle={tr("WhatsApp attiva i pulsanti di richiesta della tua pagina.", "WhatsApp turns on the request buttons on your page.")}>
                <div className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">
            {tr("Indirizzo (facoltativo)", "Address (optional)")}
          </span>
          <input
            maxLength={200}
            value={form.address ?? ""}
            onChange={(e) => set("address", e.target.value)}
            className="w-full"
            placeholder={tr("Via, numero, città", "Street, number, city")}
          />
        </label>

        <div className="flex gap-3">
          <label className="block flex-1">
            <span className="mb-1 block text-sm font-medium">
              {tr("Telefono (facoltativo)", "Phone (optional)")}
            </span>
            <input
              type="tel"
              value={form.phone ?? ""}
              onChange={(e) => set("phone", e.target.value)}
              className="w-full"
              placeholder="011 123 4567"
            />
          </label>
          <label className="block flex-1">
            <span className="mb-1 block text-sm font-medium">
              {tr("WhatsApp (facoltativo)", "WhatsApp (optional)")}
            </span>
            <input
              type="tel"
              value={form.whatsapp ?? ""}
              onChange={(e) => set("whatsapp", e.target.value)}
              className="w-full"
              placeholder="333 123 4567"
            />
          </label>
        </div>
                </div>
              </Panel>
            ),
          },
          {
            key: "publicacao",
            label: tr("Pubblicazione", "Publishing"),
            content: (
              <Panel title={tr("La tua pagina online", "Your page online")}>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => set("published", e.target.checked)}
            className="mt-1"
          />
          <span>
            <span className="block font-medium">{tr("Pagina pubblicata", "Page published")}</span>
            <span className="block text-sm text-zinc-500">
              {tr("Quando è attiva, la tua pagina è online su", "When on, your page is live at")} <code>/{slug}</code> {tr("e accetta prenotazioni. Prima inserisci servizi, team e orari.", "and accepts bookings. Add services, team and hours first.")}
            </span>
          </span>
        </label>
              </Panel>
            ),
          },
        ]}
      />

      <ErrorNote>{error}</ErrorNote>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={BTN_PRIMARY}>
          {pending ? tr("Salvataggio…", "Saving…") : tr("Salva impostazioni", "Save settings")}
        </button>
        {saved && <span role="status" className="text-sm font-semibold text-[var(--ok)]">{tr("Salvato ✓", "Saved ✓")}</span>}
      </div>
    </form>
  );
}
