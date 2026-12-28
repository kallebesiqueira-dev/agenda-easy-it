"use client";

import { useMemo, useState } from "react";
import { FilterTabs, SearchField } from "@/components/panel/client";
import { BTN_GHOST, EmptyState } from "@/components/panel/ui";
import { IconCalendarEmpty } from "@/components/icons";
import type { AppointmentStatus } from "@/types/database";
import type { TeamOption } from "./reschedule-form";
import { AppointmentCard, type AppointmentCardData } from "./appointment-card";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

const FILTERS: AppointmentStatus[] = ["confirmed", "completed", "cancelled", "no_show"];

const STATUS_LABEL = perLang((tr: Tr): Record<AppointmentStatus, string> => ({
  confirmed: tr("Confermati", "Confirmed"),
  completed: tr("Conclusi", "Completed"),
  cancelled: tr("Annullati", "Cancelled"),
  no_show: tr("Assenti", "No-shows"),
}));

export function DayAgenda({
  cards,
  empty,
  shareHref,
  canManage = false,
  team,
}: {
  cards: AppointmentCardData[];
  empty: string;
  shareHref: string | null;
  canManage?: boolean;
  team: TeamOption[];
}) {
  const tr = useT();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | AppointmentStatus>("all");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (status !== "all" && card.status !== status) return false;
      if (!q) return true;
      return `${card.customerName} ${card.serviceName} ${card.professionalName}`
        .toLowerCase()
        .includes(q);
    });
  }, [cards, query, status]);

  if (cards.length === 0) {
    return (
      <EmptyState
        icon={IconCalendarEmpty}
        action={
          shareHref && (
            <a href={shareHref} target="_blank" rel="noopener noreferrer" className={BTN_GHOST}>
              {tr("Apri la pagina pubblica", "Open the public page")}
            </a>
          )
        }
      >
        {empty}
      </EmptyState>
    );
  }

  return (
    <>
      <div className="space-y-2 px-4 pb-3 sm:px-5">
        <SearchField value={query} onChange={setQuery} placeholder={tr("Cliente, servizio o professionista", "Client, service or professional")} />
        <FilterTabs
          label={tr("Filtra per stato", "Filter by status")}
          value={status}
          onChange={setStatus}
          items={[
            { key: "all" as const, label: tr("Tutti", "All"), count: cards.length },
            ...FILTERS.map((key) => ({
              key,
              label: STATUS_LABEL(tr)[key],
              count: cards.filter((c) => c.status === key).length,
            })).filter((f) => f.count > 0),
          ]}
        />
      </div>
      {visible.length === 0 ? (
        <EmptyState icon={IconCalendarEmpty}>{tr("Nessun appuntamento corrisponde alla ricerca.", "No appointments match your search.")}</EmptyState>
      ) : (
        <ul className="divide-y divide-[var(--separator)] border-t border-[var(--separator)]">
          {visible.map((card) => (
            <li key={card.id}>
              <AppointmentCard data={card} canManage={canManage} team={team} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
