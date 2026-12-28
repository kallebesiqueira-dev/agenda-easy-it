"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Weekday } from "@/types/database";
import { weekdayNames, WEEKDAYS } from "@/lib/labels";
import { mediaUrl, uploadMedia } from "@/lib/storage";
import { IconTrash, IconUsers } from "@/components/icons";
import { ErrorNote, FilterTabs, FormActions, Modal, RowMenu, SearchField, TabPanels } from "@/components/panel/client";
import { Avatar, Badge, BTN_PRIMARY, EmptyState, Panel } from "@/components/panel/ui";
import { HeroButton, IconPlus, PageHero } from "@/components/page-hero";
import { CommissionForm } from "../admin/commission-form";
import { addShift, deleteShift, saveProfessional } from "./actions";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

interface ProfessionalRow {
  id: string;
  display_name: string;
  active: boolean;
  image_path: string | null;
  hasLogin: boolean;
  commissionPercent: number | null;
}

type EditTab = "dados" | "turnos" | "comissao";

interface ShiftRow {
  id: string;
  professional_id: string;
  weekday: number;
  starts_at: string;
  ends_at: string;
}

/** "HH:MM:SS" do Postgres → "HH:MM" */
const hhmm = (t: string) => t.slice(0, 5);

export function ProfessionalsManager({
  businessId,
  label,
  professionals,
  shifts,
}: {
  businessId: string;
  label: string;
  professionals: ProfessionalRow[];
  shifts: ShiftRow[];
}) {
  const tr = useT();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const [tab, setTab] = useState<EditTab>("dados");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"todos" | "ativos" | "inativos">("todos");

  function open(id: string, next: EditTab) {
    setTab(next);
    setEditing(id);
  }

  function addProfessional(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveProfessional({
        display_name: newName.trim(),
        active: true,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setNewName("");
      setAdding(false);
      router.refresh();
    });
  }

  const current = professionals.find((p) => p.id === editing) ?? null;
  const activeCount = professionals.filter((p) => p.active).length;
  const q = query.trim().toLowerCase();
  const visible = professionals.filter(
    (p) =>
      (filter === "todos" || p.active === (filter === "ativos")) &&
      (!q || p.display_name.toLowerCase().includes(q))
  );

  return (
    <div className="space-y-4">
      <PageHero
        title="Team"
        subtitle={tr("Chi lavora, turni e provvigioni", "Who works, shifts and commissions")}
        action={
          <HeroButton onClick={() => setAdding(true)}>
            <IconPlus />
            {tr("Nuovo professionista", "New professional")}
          </HeroButton>
        }
      />

      {adding && (
        <Modal title={tr("Nuovo professionista", "New professional")} subtitle={tr("Parte già con i turni dei tuoi orari di apertura.", "They start with shifts matching your opening hours.")} onClose={() => setAdding(false)}>
          <form onSubmit={addProfessional} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">{tr("Nome:", "Name:")} {label.toLowerCase()}</span>
              <input
                autoFocus
                required
                minLength={2}
                maxLength={60}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full"
                placeholder={tr("Es.: Marco Rossi", "E.g. Marco Rossi")}
              />
            </label>
            <ErrorNote>{error}</ErrorNote>
            <FormActions pending={pending} onCancel={() => setAdding(false)} />
          </form>
        </Modal>
      )}

      {current && editing && (
        <ProfessionalModal
          key={editing}
          businessId={businessId}
          professional={current}
          shifts={shifts.filter((s) => s.professional_id === editing)}
          initialTab={tab}
          onClose={() => setEditing(null)}
        />
      )}

      {professionals.length === 0 ? (
        <Panel>
          <EmptyState icon={IconUsers}>
            {tr("Aggiungi almeno un", "Add at least one")} {label.toLowerCase()} {tr("e imposta i turni di lavoro per aprire l'agenda.", "and set the work shifts to open the calendar.")}
          </EmptyState>
        </Panel>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchField value={query} onChange={setQuery} placeholder={tr("Cerca nel team…", "Search the team…")} />
            <FilterTabs
              label={tr("Filtra il team", "Filter the team")}
              value={filter}
              onChange={setFilter}
              items={[
                { key: "todos", label: tr("Tutti", "All"), count: professionals.length },
                { key: "ativos", label: tr("Attivi", "Active"), count: activeCount },
                { key: "inativos", label: tr("Inattivi", "Inactive"), count: professionals.length - activeCount },
              ]}
            />
          </div>
          <Panel flush>
            {visible.length === 0 ? (
              <EmptyState icon={IconUsers}>{tr("Nessuno trovato.", "Nobody found.")}</EmptyState>
            ) : (
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>{tr("Professionista", "Professional")}</th>
                    <th className="hidden md:table-cell">{tr("Accesso all'app", "App access")}</th>
                    <th className="hidden sm:table-cell">{tr("Giorni di lavoro", "Work days")}</th>
                    <th className="hidden sm:table-cell">{tr("Provvigione", "Commission")}</th>
                    <th>{tr("Stato", "Status")}</th>
                    <th><span className="sr-only">{tr("Azioni", "Actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => {
                    const days = workDays(shifts, p.id, tr);
                    return (
                      <tr key={p.id}>
                        <td>
                          <button type="button" onClick={() => open(p.id, "dados")} className="flex min-w-0 items-center gap-3 text-left">
                            <Avatar name={p.display_name} src={mediaUrl(p.image_path)} size={44} />
                            <span className="min-w-0">
                              <span className="block font-semibold [overflow-wrap:anywhere]">{p.display_name}</span>
                              <span className="block text-[13px] text-[var(--label-2)] sm:hidden">
                                {days || tr("Nessun turno", "No shifts")}
                                {p.commissionPercent != null && ` · ${p.commissionPercent}%`}
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="hidden text-[var(--label-2)] md:table-cell">{p.hasLogin ? tr("Con login", "Has login") : tr("Senza login", "No login")}</td>
                        <td className="hidden sm:table-cell">{days || <span className="font-semibold text-[var(--warn)]">{tr("Nessun turno", "No shifts")}</span>}</td>
                        <td className="hidden font-semibold tabular-nums sm:table-cell">{p.commissionPercent != null ? `${p.commissionPercent}%` : "—"}</td>
                        <td>{p.active ? <Badge tone="ok">{tr("Attivo", "Active")}</Badge> : <Badge>{tr("Non attivo", "Inactive")}</Badge>}</td>
                        <td className="w-14">
                          <RowMenu
                            label={tr(`Azioni per ${p.display_name}`, `Actions for ${p.display_name}`)}
                            actions={[
                              { label: tr("Modifica nome e foto", "Edit name and photo"), onSelect: () => open(p.id, "dados") },
                              { label: tr("Turni di lavoro", "Work shifts"), onSelect: () => open(p.id, "turnos") },
                              { label: tr("Provvigione", "Commission"), onSelect: () => open(p.id, "comissao") },
                              { label: tr("Vedi agenda", "View calendar"), href: `/app?pro=${p.id}` },
                              { label: tr("Accesso all'app", "App access"), href: "/app/admin" },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

const DAY = perLang((tr: Tr) => ([tr("dom", "Sun"), tr("lun", "Mon"), tr("mar", "Tue"), tr("mer", "Wed"), tr("gio", "Thu"), tr("ven", "Fri"), tr("sab", "Sat")]));

/** "seg a sáb" ou "seg, qua, sex". */
function workDays(shifts: ShiftRow[], id: string, tr: Tr): string {
  const set = new Set(shifts.filter((s) => s.professional_id === id).map((s) => s.weekday));
  const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => set.has(d));
  if (days.length === 7) return tr("tutti i giorni", "every day");
  const order = [1, 2, 3, 4, 5, 6, 0];
  const run = days.length > 2 && days.every((d, i) => i === 0 || order.indexOf(d) === order.indexOf(days[i - 1]) + 1);
  return run ? `${DAY(tr)[days[0]]} – ${DAY(tr)[days[days.length - 1]]}` : days.map((d) => DAY(tr)[d]).join(", ");
}

function ProfessionalModal({
  businessId,
  professional,
  shifts,
  initialTab,
  onClose,
}: {
  businessId: string;
  professional: ProfessionalRow;
  shifts: ShiftRow[];
  initialTab: EditTab;
  onClose: () => void;
}) {
  const tr = useT();
  const router = useRouter();
  const [tab, setTab] = useState<string>(initialTab);
  const [name, setName] = useState(professional.display_name);
  const [weekday, setWeekday] = useState<Weekday>(1);
  const [startsAt, setStartsAt] = useState("09:00");
  const [endsAt, setEndsAt] = useState("18:00");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ error?: string }>, onOk?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) return setError(result.error);
      router.refresh();
      onOk?.();
    });
  }

  function changePhoto(file: File | undefined) {
    if (!file) return;
    run(async () => {
      try {
        const path = await uploadMedia(businessId, "team", file);
        return await saveProfessional({
          id: professional.id,
          display_name: professional.display_name,
          active: professional.active,
          image_path: path,
        });
      } catch {
        return { error: tr("Non riesco a caricare la foto.", "Couldn't upload the photo.") };
      }
    });
  }

  return (
    <Modal title={professional.display_name} onClose={onClose}>
      <TabPanels
        label={tr("Modifica professionista", "Edit professional")}
        value={tab}
        onChange={(key) => {
          setError(null);
          setTab(key);
        }}
        tabs={[
          {
            key: "dados",
            label: tr("Dati", "Details"),
            content: (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    () => saveProfessional({ id: professional.id, display_name: name.trim(), active: professional.active }),
                    onClose
                  );
                }}
              >
                <div className="flex items-center gap-4">
                  <Avatar name={professional.display_name} src={mediaUrl(professional.image_path)} size={64} />
                  <label className="min-w-0 flex-1">
                    <span className="mb-1 block text-sm font-medium">{tr("Foto", "Photo")}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={(e) => changePhoto(e.target.files?.[0])} className="block w-full" />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{tr("Nome", "Name")}</span>
                  <input required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--fill-2)] p-3.5">
                  <span>
                    <span className="block text-sm font-semibold">{tr("Al lavoro", "Working")}</span>
                    <span className="block text-[13px] text-[var(--label-2)]">{tr("Se lo spegni, sparisce dalla pagina di prenotazione.", "When off, they disappear from the booking page.")}</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    disabled={pending}
                    checked={professional.active}
                    onChange={() =>
                      run(() => saveProfessional({ id: professional.id, display_name: professional.display_name, active: !professional.active }))
                    }
                  />
                </label>
                <FormActions pending={pending} onCancel={onClose} />
              </form>
            ),
          },
          {
            key: "turnos",
            label: tr("Turni", "Shifts"),
            count: shifts.length,
            content: (
              <div className="space-y-4">
                {shifts.length === 0 ? (
                  <p className="rounded-[12px] bg-[var(--warn-bg)] px-3.5 py-2.5 text-sm text-[var(--warn)]">
                    {tr("Senza turni non compare in agenda. Aggiungi i giorni di lavoro.", "Without shifts they don't show in the calendar. Add the work days.")}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--separator)] rounded-[14px] border border-[var(--border)]">
                    {shifts.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-3 py-1 pr-1.5 pl-4 text-sm">
                        <span className="font-medium">{weekdayNames(tr)[s.weekday as Weekday]}</span>
                        <span className="ml-auto tabular-nums">{hhmm(s.starts_at)} {tr("alle", "to")} {hhmm(s.ends_at)}</span>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => run(() => deleteShift(s.id))}
                          className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--label-2)] hover:bg-[var(--bad-bg)] hover:text-[var(--bad)]"
                          aria-label={tr(`Togli il turno di ${weekdayNames(tr)[s.weekday as Weekday]}`, `Remove ${weekdayNames(tr)[s.weekday as Weekday]} shift`)}
                        >
                          <IconTrash size={18} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <form
                  className="grid grid-cols-2 items-end gap-3 rounded-[14px] bg-[var(--fill-2)] p-3.5 sm:grid-cols-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(() => addShift({ professional_id: professional.id, weekday, starts_at: startsAt, ends_at: endsAt }));
                  }}
                >
                  <label className="col-span-2 block sm:col-span-1">
                    <span className="mb-1 block text-[13px] font-medium">{tr("Giorno", "Day")}</span>
                    <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value) as Weekday)} className="w-full px-3">
                      {WEEKDAYS.map((d) => (
                        <option key={d} value={d}>{weekdayNames(tr)[d]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-medium">{tr("Inizio", "Start")}</span>
                    <input type="time" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="w-full px-3" />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] font-medium">{tr("Fine", "End")}</span>
                    <input type="time" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="w-full px-3" />
                  </label>
                  <button type="submit" disabled={pending} className={`${BTN_PRIMARY} col-span-2 sm:col-span-1`}>{tr("Aggiungi", "Add")}</button>
                </form>
              </div>
            ),
          },
          {
            key: "comissao",
            label: tr("Provvigione", "Commission"),
            content: (
              <CommissionForm professionalId={professional.id} name={professional.display_name} percent={professional.commissionPercent} onDone={onClose} />
            ),
          },
        ]}
      />
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
    </Modal>
  );
}
