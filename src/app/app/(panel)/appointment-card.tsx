"use client";

/**
 * Card de agendamento na agenda do dia. Recebe dados já formatados do
 * servidor (strings prontas); aqui só interação: concluir, cancelar,
 * não compareceu.
 */

import { useState, useTransition } from "react";
import type { AppointmentStatus } from "@/types/database";
import { IconCheck } from "@/components/icons";
import { RescheduleForm, type TeamOption } from "./reschedule-form";
import { reopenAppointment, setAppointmentStatus } from "./actions";
import { whatsappUrl } from "@/lib/phone";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

export interface AppointmentCardData {
  id: string;
  timeRange: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  professionalName: string;
  status: AppointmentStatus;
  priceLabel: string;
  dateISO: string;
  professionalId: string;
}

const STATUS_LABEL = perLang((tr: Tr): Record<AppointmentStatus, string> => ({
  confirmed: tr("Confermato", "Confirmed"),
  cancelled: tr("Annullato", "Cancelled"),
  completed: tr("Concluso", "Completed"),
  no_show: tr("Non si è presentato", "Didn't show up"),
}));

const STATUS_CLASSES: Record<AppointmentStatus, string> = {
  confirmed: "bg-[var(--tint-soft)] text-[var(--tint-deep)]",
  cancelled: "bg-[var(--fill)] text-[var(--label-2)]",
  completed: "bg-[var(--ok-bg)] text-[var(--ok)]",
  no_show: "bg-[var(--bad-bg)] text-[var(--bad)]",
};

const STATUS_RAIL: Record<AppointmentStatus, string> = {
  confirmed: "bg-[var(--accent)]",
  cancelled: "bg-zinc-300",
  completed: "bg-[var(--ok)]",
  no_show: "bg-[var(--bad)]",
};

export function AppointmentCard({
  data,
  canManage = false,
  team,
  expanded = false,
}: {
  data: AppointmentCardData;
  canManage?: boolean;
  /** Para onde dá para remarcar; o funcionário só remarca para ele mesmo. */
  team: TeamOption[];
  /** Dentro da janela: botões sempre à vista, sem arrastar para o lado. */
  expanded?: boolean;
}) {
  const tr = useT();
  const [rescheduling, setRescheduling] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const badge = {
    label: STATUS_LABEL(tr)[data.status],
    className: STATUS_CLASSES[data.status],
  };

  function run(action: () => Promise<{ error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
    });
  }

  const inactive = data.status === "cancelled" || data.status === "no_show";
  const fade = inactive ? "opacity-55" : "";

  const [start, end] = data.timeRange.split(" – ");

  const actions = data.status === "confirmed"
    ? ([
        ["completed", tr("Concludi", "Complete"), "bg-[var(--ok)]"],
        ["no_show", tr("Non si è presentato", "Didn't show up"), "bg-[var(--warn)]"],
        ["cancelled", tr("Annulla", "Cancel"), "bg-[var(--bad)]"],
      ] as const)
    : [];

  return (
    <div aria-busy={pending} className={`${expanded ? "" : "ios-swipe sm:overflow-visible"} ${pending ? "animate-pulse" : ""}`}>
      <div className={`flex w-full gap-3 bg-[var(--card)] sm:gap-4 ${expanded ? "" : "px-3.5 py-3.5 sm:px-4"}`}>
        <div className={`w-12 shrink-0 text-right tabular-nums sm:w-14 ${fade}`}>
          <p className="ios-headline">{start}</p>
          {end && <p className="ios-footnote text-[var(--label-2)]">{end}</p>}
        </div>
        <span className={`w-[3px] shrink-0 rounded-full ${STATUS_RAIL[data.status]} ${fade}`} aria-hidden />

        <div className="min-w-0 flex-1">
          <div className={fade}>
          <div className="flex items-start justify-between gap-2">
            <p className="ios-headline min-w-0 break-words">{data.customerName}</p>
            <p className="ios-subhead shrink-0 font-semibold tabular-nums">{data.priceLabel}</p>
          </div>
          <p className="ios-subhead line-clamp-2 break-words text-[var(--label-2)]">
            {data.serviceName} · {data.professionalName}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`ios-caption inline-block rounded-full px-2 py-0.5 font-semibold ${badge.className}`}>
              {badge.label}
            </span>
            {data.customerPhone && (
              <a
                href={whatsappUrl(data.customerPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="ios-footnote -my-1.5 inline-flex min-h-9 items-center text-[var(--tint)] tabular-nums"
              >
                {data.customerPhone}
              </a>
            )}
          </div>
          </div>
          <span className="sr-only">{tr("Totale · pagamento sul posto", "Total · paid on site")}</span>

          {error && (
            <p role="alert" className="ios-footnote mt-2 rounded-[10px] bg-red-50 px-3 py-2 text-[var(--red)]">
              {error}
            </p>
          )}

          {canManage && data.status !== "confirmed" && (
            <div className="mt-3 flex flex-wrap gap-2">
              <ActionButton disabled={pending} onClick={() => run(() => reopenAppointment(data.id))}>
                {tr("Riapri appuntamento", "Reopen appointment")}
              </ActionButton>
            </div>
          )}

          {data.status === "confirmed" &&
            (rescheduling ? (
              <RescheduleForm
                appointmentId={data.id}
                customerName={data.customerName}
                customerPhone={data.customerPhone}
                dateISO={data.dateISO}
                time={start}
                professionalId={data.professionalId}
                team={canManage ? team : []}
                onClose={() => setRescheduling(false)}
              />
            ) : !expanded && (
              <button
                type="button"
                onClick={() => setRescheduling(true)}
                className="ios-subhead mt-2 min-h-9 font-semibold text-[var(--tint)] sm:hidden"
              >
                {tr("Sposta", "Reschedule")}
              </button>
            ))}

          {actions.length > 0 && !rescheduling && (
            <div className={`mt-3 flex-wrap gap-2 ${expanded ? "flex" : "hidden sm:flex"}`}>
              {actions.map(([status, label], i) => (
                <ActionButton
                  key={status}
                  primary={i === 0}
                  disabled={pending}
                  onClick={() => run(() => setAppointmentStatus(data.id, status))}
                >
                  {i === 0 && <IconCheck size={16} />}
                  {label}
                </ActionButton>
              ))}
              <ActionButton disabled={pending} onClick={() => setRescheduling(true)}>{tr("Sposta", "Reschedule")}</ActionButton>
            </div>
          )}
        </div>
      </div>
      {!expanded && actions.length > 0 && !rescheduling && (
        <div className="flex sm:hidden">
          {actions.map(([status, label, bg]) => (
            <button
              key={status}
              type="button"
              disabled={pending}
              onClick={() => run(() => setAppointmentStatus(data.id, status))}
              className={`ios-footnote w-[76px] px-1 font-semibold text-white ${bg}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ActionButton({
  primary,
  disabled,
  onClick,
  children,
}: {
  primary?: boolean;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`ios-subhead inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 font-semibold disabled:opacity-60 ${
        primary ? "bg-tint text-white" : "bg-[var(--fill-2)] text-[var(--tint)] hover:bg-[var(--fill)]"
      }`}
    >
      {children}
    </button>
  );
}
