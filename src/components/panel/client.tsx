"use client";

/** Peças interativas do painel: janela, menu de ações, abas, busca e avisos. */

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconX } from "@/components/icons";
import { BTN_GHOST, BTN_PRIMARY, type IconType, TAB_BASE, TAB_OFF, TAB_ON } from "./ui";
import { useT } from "@/lib/i18n/use-lang";

/**
 * Janela sobre a tela (no celular, sobe de baixo). Só fecha no X, em Cancelar
 * ou no Esc: tocar fora não descarta o que a pessoa já digitou.
 */
export function Modal({
  title,
  subtitle,
  onClose,
  wide = false,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const tr = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`crm-dialog ${wide ? "is-wide" : ""}`}
      onCancel={(e) => {
        // O seletor de arquivos também dispara "cancel", e ele sobe até aqui.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--separator)] px-4 py-3.5 sm:px-6">
        <div className="min-w-0 self-center">
          <h2 id={titleId} className="ios-title3 [overflow-wrap:anywhere]">{title}</h2>
          {subtitle && <p className="text-[13px] text-[var(--label-2)]">{subtitle}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label={tr("Chiudi", "Close")} className="ui-press -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full hover:bg-[var(--fill)]">
          <IconX size={20} />
        </button>
      </div>
      <div className="overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">{children}</div>
    </dialog>
  );
}

export interface MenuAction {
  label: string;
  onSelect?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
}

/** Botão "⋯" da linha. Usa <dialog> para nunca ser cortado pela tabela. */
export function RowMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDialogElement>(null);

  function open() {
    const el = menu.current;
    const r = button.current?.getBoundingClientRect();
    if (!el || !r) return;
    el.showModal();
    const top = r.bottom + 6 + el.offsetHeight > window.innerHeight ? r.top - el.offsetHeight - 6 : r.bottom + 6;
    el.style.top = `${Math.max(8, top)}px`;
    el.style.left = `${Math.max(8, r.right - el.offsetWidth)}px`;
  }
  const close = () => menu.current?.close();
  const cls = (a: MenuAction) =>
    `flex min-h-11 w-full items-center rounded-[10px] px-3 text-left text-[14px] font-medium hover:bg-[var(--fill)] disabled:opacity-50 ${
      a.danger ? "text-[var(--bad)]" : "text-[var(--label)]"
    }`;

  return (
    <>
      <button ref={button} type="button" onClick={open} aria-haspopup="dialog" aria-label={label} className="ui-press grid size-10 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--fill)]">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" />
        </svg>
      </button>
      <dialog ref={menu} aria-label={label} className="crm-menu" onClick={(e) => e.target === e.currentTarget && close()}>
        {actions.map((a) =>
          a.href ? (
            <Link key={a.label} href={a.href} onClick={close} className={cls(a)}>{a.label}</Link>
          ) : (
            <button key={a.label} type="button" disabled={a.disabled} onClick={() => { close(); a.onSelect?.(); }} className={cls(a)}>
              {a.label}
            </button>
          )
        )}
      </dialog>
    </>
  );
}

/** Botões de aba. `label` descreve o grupo para leitores de tela. */
export function FilterTabs<K extends string>({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: K;
  onChange: (key: K) => void;
  items: readonly { key: K; label: string; count?: number }[];
}) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
      {items.map((i) => (
        <button key={i.key} type="button" aria-pressed={value === i.key} onClick={() => onChange(i.key)} className={`${TAB_BASE} ${value === i.key ? TAB_ON : TAB_OFF}`}>
          {i.label}
          {i.count != null && <span className="tabular-nums opacity-95">({i.count})</span>}
        </button>
      ))}
    </div>
  );
}

export interface TabItem {
  key: string;
  label: string;
  icon?: ReactNode;
  count?: number;
  content: ReactNode;
}

/**
 * Seções em abas. Todas ficam montadas (só a ativa aparece), então o que foi
 * digitado em uma não se perde ao olhar a outra.
 */
export function TabPanels({
  label,
  tabs,
  value,
  onChange,
  className = "space-y-4",
}: {
  label: string;
  tabs: TabItem[];
  value?: string;
  onChange?: (key: string) => void;
  className?: string;
}) {
  const id = useId();
  const [own, setOwn] = useState(tabs[0]?.key);
  const wanted = value ?? own;
  const active = tabs.some((t) => t.key === wanted) ? wanted : tabs[0]?.key;
  const select = (key: string) => {
    setOwn(key);
    onChange?.(key);
  };

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.key === active);
    const next = tabs[(i + step + tabs.length) % tabs.length];
    select(next.key);
    document.getElementById(`${id}-${next.key}`)?.focus();
  }

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            id={`${id}-${t.key}`}
            type="button"
            role="tab"
            aria-selected={active === t.key}
            aria-controls={`${id}-${t.key}-p`}
            tabIndex={active === t.key ? 0 : -1}
            onClick={() => select(t.key)}
            className={`${TAB_BASE} ${active === t.key ? TAB_ON : TAB_OFF}`}
          >
            {t.icon}
            {t.label}
            {t.count != null && <span className="tabular-nums opacity-95">({t.count})</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.key} id={`${id}-${t.key}-p`} role="tabpanel" aria-labelledby={`${id}-${t.key}`} hidden={active !== t.key}>
          {t.content}
        </div>
      ))}
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">{placeholder}</span>
      <SearchIcon />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-full! pr-4 pl-11" />
    </label>
  );
}

export function SearchIcon() {
  return (
    <svg className="pointer-events-none absolute top-1/2 left-4 z-[1] -translate-y-1/2 text-[var(--label-2)]" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" />
    </svg>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-[12px] bg-[var(--bad-bg)] px-3.5 py-2.5 text-sm text-[var(--bad)]">{children}</p>
  ) : null;
}

/** Rodapé de formulário: salvar, cancelar e, se houver, excluir. */
export function FormActions({
  pending,
  submitLabel,
  pendingLabel,
  onCancel,
  onDelete,
}: {
  pending: boolean;
  submitLabel?: string;
  pendingLabel?: string;
  onCancel?: () => void;
  onDelete?: () => void;
}) {
  const tr = useT();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button type="submit" disabled={pending} className={BTN_PRIMARY}>{pending ? (pendingLabel ?? tr("Salvataggio…", "Saving…")) : (submitLabel ?? tr("Salva", "Save"))}</button>
      {onCancel && <button type="button" onClick={onCancel} className={BTN_GHOST}>{tr("Annulla", "Cancel")}</button>}
      {onDelete && (
        <button
          type="button"
          disabled={pending}
          onClick={() => (confirming ? onDelete() : setConfirming(true))}
          onBlur={() => setConfirming(false)}
          className={`ml-auto min-h-11 rounded-full px-4 text-sm font-semibold text-[var(--bad)] disabled:opacity-60 ${confirming ? "bg-[var(--bad-bg)]" : "hover:bg-[var(--bad-bg)]"}`}
        >
          {confirming ? tr("Conferma eliminazione", "Confirm deletion") : tr("Elimina", "Delete")}
        </button>
      )}
    </div>
  );
}

/** Campo de foto dos formulários (serviço e produto). */
export function PhotoField({
  previewUrl,
  icon: Icon,
  onPick,
  onRemove,
  whole,
}: {
  previewUrl: string | null;
  /** Mostra la foto intera, senza tagli (prodotti). */
  whole?: boolean;
  icon: IconType;
  onPick: (file: File | null) => void;
  onRemove: () => void;
}) {
  const tr = useT();
  return (
    <div>
      <span className="mb-1 block text-sm font-medium">{tr("Foto (facoltativa)", "Photo (optional)")}</span>
      <div className="flex items-center gap-3">
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt={tr("Anteprima", "Preview")} className={`size-16 shrink-0 rounded-[14px] ${whole ? "border border-[var(--separator)] bg-white object-contain p-1" : "object-cover"}`} />
        ) : (
          <span className="grid size-16 shrink-0 place-items-center rounded-[14px] bg-[var(--tint-soft)] text-[var(--tint)]"><Icon size={26} /></span>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <input type="file" aria-label={tr("Scegli foto", "Choose photo")} accept="image/jpeg,image/png,image/webp" onChange={(e) => onPick(e.target.files?.[0] ?? null)} className="block w-full" />
          {previewUrl && (
            <button type="button" onClick={onRemove} className="min-h-9 text-[13px] text-[var(--label-2)] underline underline-offset-4">{tr("Togli foto", "Remove photo")}</button>
          )}
        </div>
      </div>
    </div>
  );
}
