"use client";

import { useState } from "react";
import { markWhatsappReminder } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

export interface ReminderItem {
  id: string;
  time: string;
  customerName: string;
  serviceName: string;
  /** Também recebe o lembrete automático por e-mail. */
  hasEmail: boolean;
  sent: boolean;
  href: string;
}

const VISIBLE = 4;

export function RemindersList({ dayLabel, items }: { dayLabel: string; items: ReminderItem[] }) {
  const tr = useT();
  const [sent, setSent] = useState(() => new Set(items.filter((i) => i.sent).map((i) => i.id)));
  const [all, setAll] = useState(false);
  const pending = items.filter((i) => !sent.has(i.id)).length;
  // Quem falta primeiro; a ordem não muda enquanto a pessoa vai tocando.
  const [ordered] = useState(() => [...items].sort((a, b) => Number(a.sent) - Number(b.sent)));
  const visible = all ? ordered : ordered.slice(0, VISIBLE);

  function opened(id: string) {
    setSent((prev) => new Set(prev).add(id));
    // Se a marcação falhar, volta a aparecer como pendente.
    markWhatsappReminder(id)
      .then((r) => Boolean(r.error))
      .catch(() => true)
      .then((failed) => {
        if (failed) setSent((prev) => new Set([...prev].filter((x) => x !== id)));
      });
  }

  return (
    <section data-still className="rounded-[20px] bg-card p-4 sm:p-5">
      <h3 className="ios-headline">{tr("Promemoria su WhatsApp:", "WhatsApp reminders:")} {dayLabel}</h3>
      <p aria-live="polite" className="ios-footnote text-[var(--label-2)]">
        {pending === 0
          ? tr("Tutti avvisati ✓", "Everyone reminded ✓")
          : tr(`${pending} di ${items.length} da avvisare. WhatsApp si apre con il messaggio pronto: devi solo inviarlo.`, `${pending} of ${items.length} to remind. WhatsApp opens with the message ready: you just send it.`)}
      </p>
      <ul className="mt-2 divide-y divide-[var(--separator)]">
        {visible.map((i) => {
          const done = sent.has(i.id);
          return (
            <li key={i.id} className="flex items-center gap-3 py-2.5">
              <span className="w-11 shrink-0 text-sm font-semibold tabular-nums">{i.time}</span>
              <span className={`min-w-0 flex-1 ${done ? "opacity-55" : ""}`}>
                <span className="block truncate text-sm font-semibold">{i.customerName}</span>
                <span className="block truncate text-xs text-[var(--label-2)]">
                  {i.serviceName}
                  {i.hasEmail && tr(" · riceve l'e-mail", " · gets the e-mail")}
                </span>
              </span>
              <a
                href={i.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => opened(i.id)}
                aria-label={tr(`${done ? tr("Ricorda di nuovo a", "Remind again") : tr("Ricorda", "Remind")} ${i.customerName} su WhatsApp`, `${done ? tr("Ricorda di nuovo a", "Remind again") : tr("Ricorda", "Remind")} ${i.customerName} on WhatsApp`)}
                className={`ui-press flex min-h-10 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold ${
                  done ? "bg-[var(--fill)] text-[var(--label-2)]" : "bg-tint text-white"
                }`}
              >
                {done ? tr("Aperto ✓", "Opened ✓") : tr("Ricorda", "Remind")}
              </a>
            </li>
          );
        })}
      </ul>
      {ordered.length > VISIBLE && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-1 min-h-10 w-full text-sm font-semibold text-[var(--tint)]"
        >
          {all ? tr("Mostra meno", "Show less") : tr(`Vedi tutti (${ordered.length})`, `See all (${ordered.length})`)}
        </button>
      )}
    </section>
  );
}
