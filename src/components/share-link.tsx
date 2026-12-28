"use client";

import { useState } from "react";
import { IconCheck, IconLink, IconSend } from "@/components/icons";
import { useT } from "@/lib/i18n/use-lang";

/** Copiar o link de agendamento ou mandar pelo WhatsApp (abre a lista de contatos). */
export function ShareLink({ url, className = "", compact = false }: { url: string; className?: string; /** Só ícones, na mesma linha do link (celular). */ compact?: boolean }) {
  const tr = useT();
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setBlocked(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard bloqueado: mostra o link para copiar à mão.
      if (compact) window.prompt(tr("Copia il link:", "Copy the link:"), url);
      else setBlocked(true);
    }
  }

  const text = encodeURIComponent(tr(`Prenota qui il tuo appuntamento: ${url}`, `Book your appointment here: ${url}`));
  const button =
    "ui-press flex min-h-10 flex-1 items-center justify-center rounded-full px-3 text-center text-[13px] font-semibold";

  if (compact) {
    const icon = "ui-press grid size-11 place-items-center rounded-[12px]";
    return (
      <div className="flex shrink-0 gap-2">
        <button type="button" onClick={copy} aria-label={copied ? tr("Link copiato", "Link copied") : tr("Copia link", "Copy link")} className={`${icon} bg-[var(--tint-soft)] text-[var(--tint-deep)]`}>
          {copied ? <IconCheck size={20} /> : <IconLink size={20} />}
        </button>
        <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer" aria-label={tr("Invia il link su WhatsApp", "Send the link on WhatsApp")} className={`${icon} bg-[var(--fill)] text-[var(--label)]`}>
          <IconSend size={20} />
        </a>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={copy}
          aria-live="polite"
          className={`${button} bg-[var(--tint-soft)] text-[var(--tint)]`}
        >
          {copied ? tr("Copiato ✓", "Copied ✓") : tr("Copia link", "Copy link")}
        </button>
        <a
          href={`https://wa.me/?text=${text}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${button} bg-[var(--fill)] text-[var(--label)]`}
        >
          {tr("WhatsApp", "WhatsApp")}
        </a>
      </div>
      {blocked && (
        <p className="mt-2 text-[13px] break-all text-[var(--label-2)] select-all">{url}</p>
      )}
    </div>
  );
}
