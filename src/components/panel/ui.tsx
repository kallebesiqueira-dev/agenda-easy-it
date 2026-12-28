/**
 * Peças do painel, iguais em todas as telas: cartão de número, bloco com
 * título, etiqueta, avatar, tabela e estado vazio. Sem hooks: servem tanto no
 * servidor quanto no cliente. As interativas ficam em ./client.
 */

import Link from "next/link";
import type { ReactElement, ReactNode } from "react";

export type Tone = "tint" | "ok" | "warn" | "bad" | "info" | "muted";
export type IconType = (p: { size?: number; className?: string }) => ReactElement;

export const BTN_PRIMARY =
  "bg-tint ui-press inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold whitespace-nowrap text-white disabled:opacity-60";
export const BTN_GHOST =
  "ui-press inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold whitespace-nowrap text-[var(--label)] shadow-[var(--shadow-xs)] hover:border-[var(--border-strong)] disabled:opacity-60";
export const BTN_ICON =
  "ui-press grid size-11 shrink-0 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--label)] shadow-[var(--shadow-xs)] hover:border-[var(--border-strong)]";

const TILE: Record<Tone, string> = {
  tint: "bg-[var(--tint-soft)] text-[var(--tint-deep)]",
  ok: "bg-[var(--ok-bg)] text-[var(--ok)]",
  warn: "bg-[var(--warn-bg)] text-[var(--warn)]",
  bad: "bg-[var(--bad-bg)] text-[var(--bad)]",
  info: "bg-[var(--info-bg)] text-[var(--info)]",
  muted: "bg-[var(--fill)] text-[var(--ink-soft)]",
};

/** Número em destaque, com ícone e cor pelo significado. */
export function StatTile({
  label,
  value,
  icon: Icon,
  tone = "tint",
  hint,
}: {
  label: string;
  value: ReactNode;
  icon: IconType;
  tone?: Tone;
  hint?: ReactNode;
}) {
  return (
    <div className={`flex min-w-0 items-start gap-3 rounded-[18px] p-3.5 sm:gap-4 sm:p-4 ${TILE[tone]}`}>
      <span className="hidden shrink-0 sm:block">
        <Icon size={30} />
      </span>
      <div className="min-w-0">
        {/* Valor longo (milhões) diminui em vez de ser cortado. */}
        <p className={`leading-[1.3] font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums sm:text-[22px] ${String(value).length > 11 ? "text-[15px]" : "text-[18px]"}`}>{value}</p>
        <p className="text-[12.5px] leading-snug font-medium text-[var(--ink-soft)] sm:text-[13px]">{label}</p>
        {hint && <p className="text-[11.5px] leading-snug text-[var(--label-2)]">{hint}</p>}
      </div>
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none max-lg:[&>*:last-child:nth-child(odd)]:col-span-2">{children}</div>;
}

/** Bloco branco com título: tudo que aparece na tela fica dentro de um. */
export function Panel({
  title,
  subtitle,
  icon: Icon,
  actions,
  flush = false,
  children,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: IconType;
  actions?: ReactNode;
  /** Sem respiro lateral: para tabelas que encostam na borda. */
  flush?: boolean;
  children?: ReactNode;
}) {
  return (
    <section data-still className="overflow-hidden rounded-[20px] bg-card">
      {(title || actions) && (
        <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 sm:px-5 ${children ? "pb-3" : "pb-4"}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && <Icon size={20} className="shrink-0 text-[var(--tint)]" />}
            <div className="min-w-0">
              <h3 className="ios-headline">{title}</h3>
              {subtitle && <p className="text-[13px] leading-snug text-[var(--label-2)]">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children && <div className={flush ? "" : `px-4 pb-4 sm:px-5 sm:pb-5 ${title || actions ? "" : "pt-4 sm:pt-5"}`}>{children}</div>}
    </section>
  );
}

export function Badge({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex min-w-[72px] items-center justify-center rounded-full px-2.5 py-1 text-[12px] leading-none font-semibold whitespace-nowrap ${TILE[tone]}`}>
      {children}
    </span>
  );
}

/** Foto ou inicial. */
export function Avatar({ name, src, size = 40 }: { name: string; src?: string | null; size?: number }) {
  const box = { width: size, height: size };
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" style={box} className="crm-pic shrink-0 rounded-full object-cover" />
  ) : (
    <span
      aria-hidden
      style={{ ...box, fontSize: size * 0.4 }}
      className="crm-pic grid shrink-0 place-items-center rounded-full bg-[var(--tint-soft)] font-semibold text-[var(--tint-deep)]"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/** Miniatura quadrata (foto o icona). `whole` mostra la foto intera, senza tagli: serve ai prodotti. */
export function Thumb({ src, icon: Icon, whole }: { src?: string | null; icon: IconType; whole?: boolean }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`crm-pic size-11 shrink-0 rounded-[12px] ${whole ? "bg-white object-contain p-0.5" : "object-cover"}`} />
  ) : (
    <span className="crm-pic grid size-11 shrink-0 place-items-center rounded-[12px] bg-[var(--tint-soft)] text-[var(--tint)]">
      <Icon size={22} />
    </span>
  );
}

export function EmptyState({ icon: Icon, children, action }: { icon: IconType; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 grid size-14 place-items-center rounded-[18px] bg-[var(--tint-soft)] text-[var(--tint)]">
        <Icon size={26} />
      </span>
      <p className="max-w-sm text-[15px] text-[var(--label-2)]">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const TAB_BASE =
  "ui-press inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-[13.5px] font-semibold whitespace-nowrap";
export const TAB_ON = "bg-tint text-white shadow-none!";
export const TAB_OFF = "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-soft)] hover:border-[var(--border-strong)]";

/** Abas que mudam o endereço (filtros feitos no servidor). */
export function TabLinks({
  label,
  items,
}: {
  label: string;
  items: { key: string; label: ReactNode; href: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label} className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
      {items.map((i) => (
        <Link key={i.key} href={i.href} scroll={false} aria-current={i.active ? "page" : undefined} className={`${TAB_BASE} ${i.active ? TAB_ON : TAB_OFF}`}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
