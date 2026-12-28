"use client";

/**
 * Planos e promoções 100% editáveis. Modelos prontos (mensalidade, dia com
 * desconto, indicação premiada) apenas preenchem o formulário — o dono edita
 * tudo, em qualquer nicho.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Plan } from "@/types/database";
import { formatEUR, parseEURToMinor } from "@/lib/money";
import { IconCheck, IconPencil, IconSparkle } from "@/components/icons";
import { ErrorNote, FormActions, Modal } from "@/components/panel/client";
import { Badge, BTN_GHOST, Panel } from "@/components/panel/ui";
import { HeroButton, IconPlus, PageHero } from "@/components/page-hero";
import { deletePlan, savePlan } from "./actions";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

type PlanRow = Pick<
  Plan,
  | "id"
  | "name"
  | "description"
  | "price_minor"
  | "price_suffix"
  | "badge"
  | "features"
  | "active"
  | "sort_order"
>;

interface PlanDraft {
  name: string;
  description: string;
  price: string; // "120,00" ou vazio = sem preço fixo
  price_suffix: string;
  badge: string;
  featuresText: string; // uma por linha
}

/** Modelos de inspiração — tudo vira texto editável no formulário. */
const TEMPLATES = perLang((tr: Tr): { label: string; draft: PlanDraft }[] => ([
  {
    label: tr("Abbonamento", "Membership"),
    draft: {
      name: tr("Piano mensile", "Monthly plan"),
      description: tr("Vieni ogni settimana e paghi meno", "Come every week and pay less"),
      price: "120,00",
      price_suffix: tr("/mese", "/month"),
      badge: tr("Più scelto", "Most popular"),
      featuresText: tr("4 appuntamenti al mese\nPrenotazione prioritaria\nSconto sui prodotti", "4 appointments a month\nPriority booking\nDiscount on products"),
    },
  },
  {
    label: tr("Giorno scontato", "Discount day"),
    draft: {
      name: tr("Promo dal lunedì al mercoledì", "Monday to Wednesday offer"),
      description: tr("Prezzo speciale nei giorni più tranquilli", "Special price on quieter days"),
      price: "35,00",
      price_suffix: "",
      badge: tr("Promo", "Offer"),
      featuresText: tr("Valida dal lunedì al mercoledì\nCon qualsiasi professionista", "Valid Monday to Wednesday\nWith any professional"),
    },
  },
  {
    label: tr("Premio passaparola", "Referral reward"),
    draft: {
      name: tr("Porta 3 amici", "Bring 3 friends"),
      description: tr("Porta 3 nuovi amici e il prossimo appuntamento lo offriamo noi", "Bring 3 new friends and your next appointment is on us"),
      price: "",
      price_suffix: "",
      badge: tr("Fedeltà", "Loyalty"),
      featuresText: tr("Gli amici devono fare il primo appuntamento\nPremio alla visita successiva", "Friends must complete their first appointment\nReward on your next visit"),
    },
  },
]));

const EMPTY_DRAFT: PlanDraft = {
  name: "",
  description: "",
  price: "",
  price_suffix: "",
  badge: "",
  featuresText: "",
};

export function PlansManager({ plans }: { plans: PlanRow[] }) {
  const tr = useT();
  const router = useRouter();
  /** null = fechado; "new" = criando; senão id do plano em edição */
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_DRAFT);

  const current = plans.find((p) => p.id === editing) ?? null;

  function openNew(template?: PlanDraft) {
    setDraft(template ?? EMPTY_DRAFT);
    setEditing("new");
  }

  return (
    <div className="space-y-4">
      <PageHero
        title={tr("Piani e promozioni", "Plans and promotions")}
        subtitle={tr("La vetrina delle offerte sulla tua pagina, con richiesta su WhatsApp", "The offers window on your page, with requests on WhatsApp")}
        action={
          <HeroButton onClick={() => openNew()}>
            <IconPlus />
            {tr("Nuovo piano", "New plan")}
          </HeroButton>
        }
      />

      {editing && (
        <Modal title={current ? tr("Modifica piano", "Edit plan") : tr("Nuovo piano", "New plan")} onClose={() => setEditing(null)}>
          <PlanForm
            key={editing}
            plan={current}
            initialDraft={
              current
                ? {
                    name: current.name,
                    description: current.description ?? "",
                    price:
                      current.price_minor !== null
                        ? (current.price_minor / 100).toFixed(2).replace(".", ",")
                        : "",
                    price_suffix: current.price_suffix ?? "",
                    badge: current.badge ?? "",
                    featuresText: current.features.join("\n"),
                  }
                : draft
            }
            initialActive={current?.active ?? true}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      {plans.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <li key={p.id} data-still className="flex flex-col rounded-[20px] bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="ios-headline min-w-0 [overflow-wrap:anywhere]">{p.name}</h3>
                {p.active ? p.badge && <Badge tone="tint">{p.badge}</Badge> : <Badge>{tr("Non attivo", "Inactive")}</Badge>}
              </div>
              <p className="mt-2 text-[24px] leading-tight font-bold tracking-[-0.03em]">
                {p.price_minor !== null ? formatEUR(p.price_minor) : <span className="text-[16px] font-semibold text-[var(--label-2)]">{tr("Prezzo libero", "No fixed price")}</span>}
                {p.price_minor !== null && p.price_suffix && <span className="text-[14px] font-medium tracking-normal text-[var(--label-2)]"> {p.price_suffix}</span>}
              </p>
              {p.description && <p className="mt-1 text-sm text-[var(--label-2)]">{p.description}</p>}
              {p.features.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <IconCheck size={16} className="mt-0.5 shrink-0 text-[var(--tint)]" />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{f}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-auto pt-4">
                <button type="button" onClick={() => setEditing(p.id)} className={`${BTN_GHOST} w-full`}>
                  <IconPencil size={16} />
                  {tr("Modifica", "Edit")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Panel
        icon={IconSparkle}
        title={plans.length === 0 ? tr("Crea il tuo primo piano", "Create your first plan") : tr("Parti da un modello pronto", "Start from a template")}
        subtitle={tr("Compila tutto per te e puoi modificarlo prima di salvare.", "It fills everything in, and you can edit it before saving.")}
      >
        <div className="grid gap-2 sm:grid-cols-3">
          {TEMPLATES(tr).map((t) => (
            <button key={t.label} type="button" onClick={() => openNew(t.draft)} className="ui-press rounded-[14px] bg-[var(--tint-wash)] p-3.5 text-left hover:bg-[var(--tint-soft)]">
              <span className="block text-sm font-semibold">{t.label}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-[var(--label-2)]">{t.draft.description}</span>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function PlanForm({
  plan,
  initialDraft,
  initialActive,
  onDone,
  onCancel,
}: {
  plan: PlanRow | null;
  initialDraft: PlanDraft;
  initialActive: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const tr = useT();
  const [draft, setDraft] = useState(initialDraft);
  const [active, setActive] = useState(initialActive);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof PlanDraft>(key: K, value: string) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    let priceMinor: number | null = null;
    if (draft.price.trim() !== "") {
      priceMinor = parseEURToMinor(draft.price);
      if (priceMinor === null) {
        setError(tr("Prezzo non valido. Es.: 120,00 (o lascia vuoto per prezzo libero)", "Invalid price. E.g. 120,00 (or leave blank for no fixed price)"));
        return;
      }
    }

    const features = draft.featuresText
      .split("\n")
      .map((f) => f.trim())
      .filter(Boolean);

    startTransition(async () => {
      const result = await savePlan({
        id: plan?.id,
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        price_minor: priceMinor,
        price_suffix: draft.price_suffix.trim() || null,
        badge: draft.badge.trim() || null,
        features,
        active,
        sort_order: plan?.sort_order ?? 0,
      });
      if (result.error) setError(result.error);
      else onDone();
    });
  }

  function onDelete() {
    if (!plan) return;
    startTransition(async () => {
      const result = await deletePlan(plan.id);
      if (result.error) setError(result.error);
      else onDone();
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4"
    >
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Nome", "Name")}</span>
        <input
          required
          maxLength={80}
          value={draft.name}
          onChange={(e) => set("name", e.target.value)}
          className="w-full"
          placeholder={tr("Piano mensile", "Monthly plan")}
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          {tr("Descrizione (facoltativa)", "Description (optional)")}
        </span>
        <textarea
          maxLength={600}
          rows={2}
          value={draft.description}
          onChange={(e) => set("description", e.target.value)}
          className="w-full"
          placeholder={tr("Vieni ogni settimana e paghi meno", "Come every week and pay less")}
        />
      </label>

      <div className="flex flex-wrap gap-3">
        <label className="block min-w-32 flex-1">
          <span className="mb-1 block text-sm font-medium">
            {tr("Prezzo (€)", "Price (€)")} <span className="font-normal text-zinc-400">{tr("— facoltativo", "— optional")}</span>
          </span>
          <input
            inputMode="decimal"
            value={draft.price}
            onChange={(e) => set("price", e.target.value)}
            className="w-full"
            placeholder="120,00"
          />
        </label>
        <label className="block min-w-32 flex-1">
          <span className="mb-1 block text-sm font-medium">
            {tr("Testo dopo il prezzo", "Text after the price")}
          </span>
          <input
            maxLength={30}
            value={draft.price_suffix}
            onChange={(e) => set("price_suffix", e.target.value)}
            className="w-full"
            placeholder={tr("/mese, a persona…", "/month, per person…")}
          />
        </label>
        <label className="block min-w-32 flex-1">
          <span className="mb-1 block text-sm font-medium">{tr("Etichetta (facoltativa)", "Badge (optional)")}</span>
          <input
            maxLength={30}
            value={draft.badge}
            onChange={(e) => set("badge", e.target.value)}
            className="w-full"
            placeholder={tr("Più scelto, Promo…", "Most popular, Offer…")}
          />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          {tr("Vantaggi e regole", "Benefits and rules")} <span className="font-normal text-zinc-400">{tr("— uno per riga", "— one per line")}</span>
        </span>
        <textarea
          rows={4}
          value={draft.featuresText}
          onChange={(e) => set("featuresText", e.target.value)}
          className="w-full"
          placeholder={tr("4 appuntamenti al mese\nPrenotazione prioritaria\nSconto sui prodotti", "4 appointments a month\nPriority booking\nDiscount on products")}
        />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
        {tr("Visibile sulla pagina pubblica", "Visible on the public page")}
      </label>

      <ErrorNote>{error}</ErrorNote>
      <FormActions pending={pending} onCancel={onCancel} onDelete={plan ? onDelete : undefined} />
    </form>
  );
}
