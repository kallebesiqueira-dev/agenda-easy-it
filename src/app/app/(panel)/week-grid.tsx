"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/panel/client";
import { AGENDA_COLORS } from "@/lib/agenda-view";
import { assignLanes, hourRange } from "@/lib/agenda-week";
import { AppointmentCard, type AppointmentCardData } from "./appointment-card";
import type { TeamOption } from "./reschedule-form";
import { plural } from "@/lib/plural";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

export interface WeekItem {
  /** Minutos desde a meia-noite, no fuso do negócio. */
  start: number;
  end: number;
  color: number;
  card: AppointmentCardData;
}

const HOUR_PX = 68;
const WEEKDAYS = perLang((tr: Tr) => ([tr("Lun", "Mon"), tr("Mar", "Tue"), tr("Mer", "Wed"), tr("Gio", "Thu"), tr("Ven", "Fri"), tr("Sab", "Sat"), tr("Dom", "Sun")]));

/** Semana em colunas. Tocar num horário abre o atendimento; no dia, a agenda dele. */
export function WeekGrid({
  days,
  items,
  open,
  todayISO,
  dayHref,
  showProfessional,
  canManage,
  team,
}: {
  days: string[];
  items: WeekItem[];
  /** Funcionamento do negócio na semana, para a grade não encolher num dia vazio. */
  open: { start: number; end: number }[];
  todayISO: string;
  /** Endereço da agenda de um dia, com "GIORNO" no lugar da data. */
  dayHref: string;
  showProfessional: boolean;
  canManage: boolean;
  team: TeamOption[];
}) {
  const tr = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const selected = items.find((i) => i.card.id === openId)?.card ?? null;
  const { from, to } = hourRange([...open, ...items]);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);

  // No celular só cabem alguns dias: começa no de hoje.
  useEffect(() => {
    const box = scroller.current;
    const today = box?.querySelector<HTMLElement>("[data-today]");
    if (box && today) box.scrollLeft = today.offsetLeft - 56;
  }, [days]);

  return (
    <div data-still className="overflow-hidden rounded-[20px] bg-card">
      <div ref={scroller} className="overflow-x-auto" tabIndex={0} role="region" aria-label={tr("Agenda della settimana", "Week calendar")}>
        <div className="relative flex min-w-max sm:min-w-full">
          <div className="sticky left-0 z-20 w-14 shrink-0 border-r border-[var(--separator)] bg-[var(--card)] pt-[60px]" aria-hidden>
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR_PX }} className="relative">
                <span className="absolute top-1 right-2 text-[12px] font-semibold text-[var(--ink-soft)] tabular-nums">{String(h).padStart(2, "0")}:00</span>
              </div>
            ))}
          </div>

          {days.map((iso, i) => {
            const isToday = iso === todayISO;
            const dayItems = assignLanes(items.filter((it) => it.card.dateISO === iso));
            return (
              <section
                key={iso}
                data-today={isToday ? "" : undefined}
                aria-label={`${WEEKDAYS(tr)[i]} ${iso.slice(8)}/${iso.slice(5, 7)}, ${plural(dayItems.length, tr("appuntamento", "appointment"), tr("appuntamenti", "appointments"))}`}
                className={`w-[136px] shrink-0 border-r border-[var(--separator)] last:border-r-0 sm:w-auto sm:min-w-[108px] sm:flex-1 ${isToday ? "bg-[var(--tint-wash)]" : ""}`}
              >
                <Link
                  href={dayHref.replace("GIORNO", iso)}
                  aria-label={tr(`Apri l'agenda del ${iso.slice(8)}/${iso.slice(5, 7)}`, `Open the calendar for ${iso.slice(8)}/${iso.slice(5, 7)}`)}
                  className={`flex h-[60px] flex-col items-center justify-center border-b border-[var(--separator)] ${isToday ? "brand-fill rounded-t-[14px] text-[var(--on-tint)]" : "hover:bg-[var(--fill-2)]"}`}
                >
                  <span className="text-[14px] leading-tight font-bold">{WEEKDAYS(tr)[i]}, {iso.slice(8)}</span>
                  <span className={`text-[12px] leading-tight ${isToday ? "opacity-90" : "text-[var(--label-2)]"}`}>
                    {isToday ? tr("Oggi", "Today") : dayItems.length > 0 ? plural(dayItems.length, tr("appuntamento", "appointment"), tr("appuntamenti", "appointments")) : tr("Libero", "Free")}
                  </span>
                </Link>
                <div
                  className="relative"
                  style={{
                    height: hours.length * HOUR_PX,
                    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HOUR_PX - 1}px, var(--separator) ${HOUR_PX - 1}px ${HOUR_PX}px)`,
                  }}
                >
                  {dayItems.map((it) => {
                    const { card } = it;
                    const color = AGENDA_COLORS[it.color];
                    const height = Math.max(28, ((it.end - it.start) / 60) * HOUR_PX - 3);
                    const done = card.status === "completed";
                    const missed = card.status === "no_show";
                    const mark = done ? "✓ " : missed ? "✕ " : "";
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setOpenId(card.id)}
                        title={`${card.timeRange} · ${card.customerName} · ${card.serviceName} · ${card.professionalName}`}
                        className={`agenda-ev absolute min-h-0! overflow-hidden rounded-[10px] border-l-[3px] px-2 py-1 text-left text-[11.5px] leading-tight shadow-[var(--shadow-xs)] hover:brightness-[0.97] ${missed ? "line-through" : ""}`}
                        style={{
                          top: ((it.start - from * 60) / 60) * HOUR_PX + 1,
                          height,
                          left: `calc(${(it.lane / it.lanes) * 100}% + 3px)`,
                          width: `calc(${100 / it.lanes}% - 6px)`,
                          borderColor: color.bar,
                          "--ev": color.bar,
                          "--ev-bg": color.bg,
                        } as React.CSSProperties}
                      >
                        <span className="block truncate font-bold">
                          {mark}
                          {height < 44 && <span className="font-semibold tabular-nums">{card.timeRange.slice(0, 5)} </span>}
                          {card.customerName}
                        </span>
                        {height >= 44 && <span className="block truncate tabular-nums">{card.timeRange.slice(0, 5)} · {card.serviceName}</span>}
                        {showProfessional && height >= 60 && <span className="block truncate font-medium">{card.professionalName}</span>}
                        <span className="sr-only">{done ? tr(", concluso", ", completed") : missed ? tr(", assente", ", no-show") : tr(", confermato", ", confirmed")}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--separator)] px-4 py-3 text-xs text-[var(--label-2)]">
        <span>{tr("Tocca un orario per concludere, spostare o annullare.", "Tap an appointment to complete, move or cancel it.")}</span>
        <span>{tr("✓ concluso", "✓ completed")}</span>
        <span>{tr("✕ assente", "✕ no-show")}</span>
      </p>

      {selected && (
        <Modal title={tr("Appuntamento", "Appointment")} subtitle={selected.dateISO.split("-").reverse().join("/")} onClose={() => setOpenId(null)}>
          <AppointmentCard data={selected} canManage={canManage} team={team} expanded />
        </Modal>
      )}
    </div>
  );
}
