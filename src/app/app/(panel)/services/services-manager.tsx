"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Service } from "@/types/database";
import { formatEUR, parseEURToMinor } from "@/lib/money";
import { mediaUrl, uploadMedia } from "@/lib/storage";
import { IconPencil, IconScissors } from "@/components/icons";
import { ErrorNote, FilterTabs, FormActions, Modal, PhotoField, SearchField } from "@/components/panel/client";
import { EmptyState, Panel, Thumb } from "@/components/panel/ui";
import { HeroButton, IconPlus, PageHero } from "@/components/page-hero";
import { saveService } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

type ServiceRow = Pick<
  Service,
  | "id"
  | "name"
  | "description"
  | "price_minor"
  | "duration_minutes"
  | "active"
  | "image_path"
>;

const DURATIONS = Array.from({ length: 96 }, (_, i) => (i + 1) * 5); // 5..480

type Filter = "todos" | "ativos" | "inativos";

export function ServicesManager({
  businessId,
  services,
}: {
  businessId: string;
  services: ServiceRow[];
}) {
  const tr = useT();
  const router = useRouter();
  /** null = fechado; "new" = criando; senão id do serviço em edição */
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const current = services.find((s) => s.id === editing) ?? null;
  const active = services.filter((s) => s.active).length;
  const q = query.trim().toLowerCase();
  const visible = services.filter(
    (s) =>
      (filter === "todos" || s.active === (filter === "ativos")) &&
      (!q || `${s.name} ${s.description ?? ""}`.toLowerCase().includes(q))
  );

  function toggle(s: ServiceRow) {
    setError(null);
    startTransition(async () => {
      const result = await saveService({ ...s, active: !s.active });
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <PageHero
        title={tr("Servizi", "Services")}
        subtitle={tr("Inserisci e organizza ciò che offri", "Add and organise what you offer")}
        action={
          <HeroButton onClick={() => setEditing("new")}>
            <IconPlus />
            {tr("Nuovo servizio", "New service")}
          </HeroButton>
        }
      />

      {editing && (
        <Modal title={current ? tr("Modifica servizio", "Edit service") : tr("Nuovo servizio", "New service")} onClose={() => setEditing(null)}>
          <ServiceForm
            key={editing}
            businessId={businessId}
            service={current}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      <ErrorNote>{error}</ErrorNote>

      {services.length === 0 ? (
        <Panel>
          <EmptyState icon={IconScissors}>{tr("Inserisci il tuo primo servizio per comparire nella pagina di prenotazione.", "Add your first service to appear on the booking page.")}</EmptyState>
        </Panel>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchField value={query} onChange={setQuery} placeholder={tr("Cerca un servizio…", "Search services…")} />
            <FilterTabs
              label={tr("Filtra servizi", "Filter services")}
              value={filter}
              onChange={setFilter}
              items={[
                { key: "todos", label: tr("Tutti", "All"), count: services.length },
                { key: "ativos", label: tr("Attivi", "Active"), count: active },
                { key: "inativos", label: tr("Inattivi", "Inactive"), count: services.length - active },
              ]}
            />
          </div>

          <Panel flush>
            {visible.length === 0 ? (
              <EmptyState icon={IconScissors}>{tr("Nessun servizio trovato.", "No services found.")}</EmptyState>
            ) : (
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>{tr("Servizio", "Service")}</th>
                    <th className="hidden sm:table-cell">{tr("Durata", "Duration")}</th>
                    <th className="num hidden sm:table-cell">{tr("Prezzo", "Price")}</th>
                    <th>{tr("Attivo", "Active")}</th>
                    <th><span className="sr-only">{tr("Modifica", "Edit")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <button type="button" onClick={() => setEditing(s.id)} className="flex min-w-0 items-center gap-3 text-left">
                          <Thumb src={mediaUrl(s.image_path)} icon={IconScissors} />
                          <span className="min-w-0">
                            <span className="block font-semibold [overflow-wrap:anywhere]">{s.name}</span>
                            <span className="block text-[13px] text-[var(--label-2)] sm:hidden">
                              {s.duration_minutes} min{s.price_minor != null && ` · ${formatEUR(s.price_minor)}`}
                            </span>
                            {s.description && <span className="hidden text-[13px] text-[var(--label-2)] sm:line-clamp-1">{s.description}</span>}
                          </span>
                        </button>
                      </td>
                      <td className="hidden whitespace-nowrap sm:table-cell">{s.duration_minutes} min</td>
                      <td className="num hidden font-semibold sm:table-cell">{s.price_minor != null ? formatEUR(s.price_minor) : "—"}</td>
                      <td className="w-20">
                        <input type="checkbox" role="switch" checked={s.active} disabled={pending} onChange={() => toggle(s)} aria-label={tr(`${s.name}: visibile nella pagina di prenotazione`, `${s.name}: shown on the booking page`)} />
                      </td>
                      <td className="w-14">
                        <button type="button" onClick={() => setEditing(s.id)} aria-label={tr(`Modifica ${s.name}`, `Edit ${s.name}`)} className="ui-press grid size-10 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--fill)]">
                          <IconPencil size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

function ServiceForm({
  businessId,
  service,
  onDone,
  onCancel,
}: {
  businessId: string;
  service: ServiceRow | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const tr = useT();
  const [name, setName] = useState(service?.name ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [price, setPrice] = useState(
    service?.price_minor != null
      ? (service.price_minor / 100).toFixed(2).replace(".", ",")
      : ""
  );
  const [duration, setDuration] = useState(service?.duration_minutes ?? 30);
  const [active, setActive] = useState(service?.active ?? true);
  const [imagePath, setImagePath] = useState(service?.image_path ?? null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // Preço é opcional: vazio = serviço sem preço. Só valida se preenchido.
    let priceMinor: number | null = null;
    if (price.trim() !== "") {
      priceMinor = parseEURToMinor(price);
      if (priceMinor === null) {
        setError(tr("Prezzo non valido. Es.: 45,00 (o lascia vuoto)", "Invalid price. E.g. 45,00 (or leave blank)"));
        return;
      }
    }
    startTransition(async () => {
      let finalImagePath = imagePath;
      if (imageFile) {
        try {
          finalImagePath = await uploadMedia(businessId, "services", imageFile);
        } catch {
          setError(tr("Non riesco a caricare la foto. Riprova.", "Couldn't upload the photo. Please try again."));
          return;
        }
      }
      const result = await saveService({
        id: service?.id,
        name: name.trim(),
        description: description.trim() || null,
        price_minor: priceMinor,
        duration_minutes: duration,
        active,
        image_path: finalImagePath,
      });
      if (result.error) setError(result.error);
      else onDone();
    });
  }

  const previewUrl = imageFile
    ? URL.createObjectURL(imageFile)
    : mediaUrl(imagePath);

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
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full"
          placeholder={tr("Taglio uomo", "Men's haircut")}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          {tr("Descrizione (facoltativa)", "Description (optional)")}
        </span>
        <input
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full"
          placeholder={tr("Forbici e macchinetta", "Scissors and clippers")}
        />
      </label>
      <div className="flex gap-3">
        <label className="block flex-1">
          <span className="mb-1 block text-sm font-medium">
            {tr("Prezzo (€)", "Price (€)")} <span className="text-[var(--label-3)]">{tr("(facoltativo)", "(optional)")}</span>
          </span>
          <input
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full"
            placeholder={tr("45,00 — o lascia vuoto", "45,00 — or leave blank")}
          />
        </label>
        <label className="block flex-1">
          <span className="mb-1 block text-sm font-medium">{tr("Durata", "Duration")}</span>
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="w-full"
          >
            {DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d} min
              </option>
            ))}
          </select>
        </label>
      </div>
      <PhotoField
        previewUrl={previewUrl}
        icon={IconScissors}
        onPick={setImageFile}
        onRemove={() => {
          setImageFile(null);
          setImagePath(null);
        }}
      />

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
        {tr("Visibile nella pagina di prenotazione", "Visible on the booking page")}
      </label>

      <ErrorNote>{error}</ErrorNote>
      <FormActions pending={pending} onCancel={onCancel} />
    </form>
  );
}
