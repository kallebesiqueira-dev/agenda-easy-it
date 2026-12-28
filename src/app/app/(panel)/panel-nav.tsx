"use client";

/**
 * Navegação do painel em estilo iOS/iPadOS:
 * - Sidebar: barra lateral iPadOS no desktop.
 * - TabBar: tab bar translúcida embaixo no mobile, com sheet "Mais".
 * - NavBar: o Large Title da página colapsa numa nav bar compacta e
 *   borrada quando rola pra fora. Só apresentação.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  IconBag,
  IconBolt,
  IconCalendar,
  IconChart,
  IconClock,
  IconHelp,
  IconSparkle,
  IconScissors,
  IconSettings,
  IconShield,
  IconTicket,
  IconUser,
  IconUsers,
  IconWallet,
} from "@/components/icons";

type Item = { href: string; label: string; short?: string };
/** Seção da sidebar: `label` opcional (o primeiro grupo fica sem título, no topo). */
export type Group = { label?: string; items: Item[] };

const ICONS: Record<string, typeof IconCalendar> = {
  "/app": IconCalendar,
  "/app/admin": IconShield,
  "/app/clienti": IconUser,
  "/app/services": IconScissors,
  "/app/prodotti": IconBag,
  "/app/plans": IconTicket,
  "/app/abbonamenti": IconWallet,
  "/app/rewards": IconSparkle,
  "/app/automazioni": IconBolt,
  "/app/professionals": IconUsers,
  "/app/hours": IconClock,
  "/app/report": IconChart,
  "/app/settings": IconSettings,
  "/app/aiuto": IconHelp,
};

const TAB_HREFS = ["/app", "/app/services", "/app/professionals", "/app/hours"];

function useActive() {
  const pathname = usePathname().replace(/^\/dashboard(?=\/|$)/, "/app");
  return (href: string) =>
    href === "/app" ? pathname === "/app" : pathname.startsWith(href);
}

export function Sidebar({
  groups,
  trailing,
}: {
  groups: Group[];
  /** Item extra renderizado no fim da mesma lista (ex.: link da página pública). */
  trailing?: React.ReactNode;
}) {
  const isActive = useActive();
  const nav = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ y: number; h: number } | null>(null);
  const pathname = usePathname().replace(/^\/dashboard(?=\/|$)/, "/app");

  // Pillola attiva che scivola tra le voci (layout animation via transform).
  // offsetTop é medido em relação à <nav> (único ancestral posicionado), então
  // os grupos e seus títulos entram na conta sem ajuste manual.
  useLayoutEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el) return;
    const measure = () => setPill({ y: el.offsetTop, h: el.offsetHeight });
    const id = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return (
    <nav ref={nav} className="relative flex flex-col gap-3" aria-label="Menu">
      {pill && (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 rounded-[8px] bg-[var(--fill-2)] transition-[transform,height] duration-[450ms] ease-[var(--spring)] motion-reduce:transition-none"
          style={{ transform: `translateY(${pill.y}px)`, height: pill.h }}
        >
          <span className="absolute top-1/2 left-0 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-[var(--accent)]" />
        </span>
      )}
      {groups.map((group, gi) => (
        <div key={group.label ?? gi} className="flex flex-col gap-px">
          {group.label && (
            <span className="px-2.5 pb-1 text-[10px] font-semibold tracking-[0.08em] text-[var(--label-3)] uppercase">
              {group.label}
            </span>
          )}
          {group.items.map((item) => {
            const Icon = ICONS[item.href] ?? IconCalendar;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-8 items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] font-medium tracking-[-0.006em] transition-colors ${
                  active ? "text-[var(--label)]" : "text-[var(--label-2)] hover:bg-[var(--fill-2)] hover:text-[var(--label)]"
                }`}
              >
                <Icon size={17} className={active ? "text-[var(--tint)]" : "text-[var(--label-3)]"} />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
      {trailing && (
        <span className="mt-1.5 border-t border-[var(--separator)] pt-1.5">
          {trailing}
        </span>
      )}
    </nav>
  );
}

function Sheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);

  useEffect(() => {
    if (!open || !panel.current || !scrim.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.fromTo(scrim.current, { opacity: 0 }, { opacity: 1, duration: reduce ? 0 : 0.3 });
    gsap.fromTo(
      panel.current,
      { yPercent: 100 },
      { yPercent: 0, duration: reduce ? 0 : 0.55, ease: "expo.out" }
    );
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const close = () => {
    if (!panel.current) return onClose();
    gsap.to(scrim.current, { opacity: 0, duration: 0.25 });
    gsap.to(panel.current, { yPercent: 100, duration: 0.35, ease: "power3.in", onComplete: onClose });
  };

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
      <div ref={scrim} onClick={close} className="absolute inset-0 bg-black/40" />
      <div
        ref={panel}
        className="ios-material safe-bottom absolute inset-x-2 bottom-2 rounded-[28px] px-2 pt-2 shadow-lg"
        onPointerDown={(e) => (drag.current = { y: e.clientY, dy: 0 })}
        onPointerMove={(e) => {
          if (!drag.current || !panel.current) return;
          const dy = e.clientY - drag.current.y;
          drag.current.dy = dy;
          // Rubber band verso l'alto, segue il dito verso il basso.
          const y = dy > 0 ? dy : -Math.sqrt(-dy) * 2;
          gsap.set(panel.current, { y });
        }}
        onPointerUp={() => {
          if (!drag.current || !panel.current) return;
          const { dy } = drag.current;
          drag.current = null;
          if (dy > 80) close();
          else gsap.to(panel.current, { y: 0, duration: 0.5, ease: "elastic.out(1, 0.75)" });
        }}
      >
        <div className="mx-auto mb-2 h-[5px] w-9 rounded-full bg-[var(--label-3)]" />
        {children}
      </div>
    </div>
  );
}

export function TabBar({
  items,
  moreLabel,
  tabHrefs = TAB_HREFS,
  sheetHeader,
}: {
  items: Item[];
  moreLabel: string;
  /** Quais itens viram aba fixa; o resto vai para o sheet "Mais". */
  tabHrefs?: string[];
  /** Topo do sheet "Mais" (cartão do plano). */
  sheetHeader?: React.ReactNode;
}) {
  const isActive = useActive();
  const [open, setOpen] = useState(false);
  const tabs = items.filter((i) => tabHrefs.includes(i.href));
  const rest = items.filter((i) => !tabHrefs.includes(i.href));
  const moreActive = rest.some((i) => isActive(i.href));

  const tabClass = (active: boolean) =>
    `ui-press flex min-h-[49px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium tracking-[0.01em] ${
      active ? "text-[var(--tint)]" : "text-[var(--label-2)]"
    }`;

  return (
    <>
      <nav
        aria-label="Menu"
        className="ios-material ios-hairline-t fixed inset-x-0 bottom-0 z-40 flex px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom),18px)] lg:hidden"
      >
        {tabs.map((item) => {
          const Icon = ICONS[item.href] ?? IconCalendar;
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
              <Icon size={25} strokeWidth={active ? 2.2 : 1.75} />
              {item.short ?? item.label}
            </Link>
          );
        })}
        {rest.length > 0 && (
          <button type="button" onClick={() => setOpen(true)} className={tabClass(moreActive)} aria-haspopup="dialog">
            <svg width="25" height="25" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
            {moreLabel}
          </button>
        )}
      </nav>
      <Sheet open={open} onClose={() => setOpen(false)}>
        {sheetHeader && <div className="mb-2" onClick={() => setOpen(false)}>{sheetHeader}</div>}
        <div className="ios-group mb-2 max-h-[58dvh] overflow-y-auto! bg-[var(--card)]">
          {rest.map((item) => {
            const Icon = ICONS[item.href] ?? IconCalendar;
            return (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="ios-row ios-body text-[var(--label)]">
                <span className="grid size-[30px] place-items-center rounded-[8px] bg-tint text-white">
                  <Icon size={18} />
                </span>
                <span className="flex-1">{item.label}</span>
                <svg width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="var(--label-3)" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="m1 1 6 6-6 6" />
                </svg>
              </Link>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

/** Nav bar compacta: aparece quando o Large Title (primeiro h2 do main) sai da tela. */
export function NavBar({ children, actions }: { children?: React.ReactNode; actions?: React.ReactNode }) {
  const [title, setTitle] = useState("");
  const [shown, setShown] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname().replace(/^\/dashboard(?=\/|$)/, "/app");

  // Reset ao navegar: sem isso o título da página anterior fica visível
  // (e sobreposto à marca) até o observer da nova página disparar.
  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setShown(false);
    setTitle("");
  }

  useEffect(() => {
    const h = document.querySelector("main h2");
    if (!h) return;
    const io = new IntersectionObserver(([e]) => {
      setTitle(h.textContent ?? "");
      setShown(!e.isIntersecting);
    }, {
      rootMargin: "-52px 0px 0px 0px",
    });
    io.observe(h);
    return () => io.disconnect();
  }, [pathname]);

  // Camuflagem: assim que a página rola, a barra ganha o material translúcido —
  // mesmo em telas sem um `main h2` (ex.: Configurações), evitando que o
  // conteúdo "vaze" por baixo da navbar no mobile.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const material = shown || scrolled;

  return (
    <header
      className={`safe-top sticky top-0 z-30 transition-[background-color,box-shadow] duration-300 ${
        material ? "ios-material ios-hairline-b" : "bg-transparent"
      }`}
    >
      <div className="relative flex h-[52px] items-center justify-between gap-3 px-4 lg:px-8">
        {/* Como no iOS: quando o título compacto aparece, a marca sai de cena —
            nomes longos de negócio não disputam espaço com o título centrado. */}
        <div
          className={`min-w-0 transition-opacity duration-300 ${
            shown ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          {children}
        </div>
        <span
          aria-hidden={!shown}
          className={`ios-headline pointer-events-none absolute inset-x-24 truncate text-center capitalize transition-all duration-300 ease-[var(--spring)] ${
            shown ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
          }`}
        >
          {title}
        </span>
        {actions && <div className="relative z-10 shrink-0">{actions}</div>}
      </div>
    </header>
  );
}
