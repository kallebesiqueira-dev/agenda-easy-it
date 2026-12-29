"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isDark, onThemeChange, setDark } from "@/lib/panel-theme";
import { useT } from "@/lib/i18n/use-lang";

/** Do rabo à cabeça: cada pedaço é mais curto, mais grosso e mais forte. */
const SNAKE = [
  { len: 46, w: 1.2, o: 0.25 },
  { len: 34, w: 1.9, o: 0.4 },
  { len: 22, w: 2.6, o: 0.65 },
  { len: 9, w: 3.4, o: 1 },
];

function initials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
  return letters || email.charAt(0).toUpperCase() || "A";
}

export function UserMenu({
  name,
  email,
  avatarUrl,
}: {
  name: string;
  email: string;
  avatarUrl: string | null;
}) {
  const tr = useT();
  const router = useRouter();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const dark = useSyncExternalStore(onThemeChange, isDark, () => false);
  const [photoOk, setPhotoOk] = useState(Boolean(avatarUrl));

  useEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    const items = () => [...(root?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    items()[0]?.focus();

    function onPointer(event: PointerEvent) {
      if (root && !root.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const list = items();
      if (!list.length) return;
      event.preventDefault();
      const index = list.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "ArrowDown" ? index + 1 : index - 1;
      list[(next + list.length) % list.length]?.focus();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Barra do navegador no celular acompanha o tema.
  useEffect(() => {
    const color = getComputedStyle(document.documentElement).backgroundColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  }, [dark]);

  async function signOut() {
    const supabase = createSupabaseBrowserClient();
    // Só este aparelho: o padrão do Supabase encerra a conta em todos.
    await supabase.auth.signOut({ scope: "local" });
    router.push("/login");
    router.refresh();
  }

  const label = name || email || "Account";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={tr("Menu dell'account", "Account menu")}
        onClick={() => setOpen((value) => !value)}
        className="ui-press relative grid size-12 place-items-center rounded-full"
      >
        {/* Cobrinha: corpo que afina até a cauda, dando voltas no avatar. */}
        <svg viewBox="0 0 48 48" className="user-snake" aria-hidden>
          {SNAKE.map((s) => <circle key={s.len} cx="24" cy="24" r="21.6" pathLength={100} strokeDasharray={`${s.len} ${100 - s.len}`} strokeDashoffset={s.len} strokeWidth={s.w} opacity={s.o} />)}
        </svg>
        <span className="grid size-[37px] place-items-center overflow-hidden rounded-full bg-[var(--accent)] text-[13px] font-semibold text-[var(--on-tint)]">
        {photoOk && avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt=""
            width={44}
            height={44}
            referrerPolicy="no-referrer"
            className="size-full object-cover"
            onError={() => setPhotoOk(false)}
          />
        ) : (
          initials(name, email)
        )}
        </span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={tr("Menu dell'account", "Account menu")}
          className="glass absolute right-0 z-50 mt-2 w-[min(16rem,calc(100vw-1.5rem))] rounded-[16px] p-1.5 shadow-[var(--shadow)]"
        >
          <div className="px-3 py-2">
            <p className="truncate text-[15px] font-semibold">{label}</p>
            {email && <p className="truncate text-[13px] text-[var(--label-2)]">{email}</p>}
          </div>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={dark}
            onClick={() => setDark(!dark)}
            className="flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-left text-[15px] hover:bg-[var(--fill)] focus:bg-[var(--fill)] focus:outline-none"
          >
            {tr("Tema scuro", "Dark theme")}
            <span className="theme-switch" aria-hidden><i /></span>
          </button>
          <Link role="menuitem" href="/" className="block rounded-[10px] px-3 py-2.5 text-[15px] hover:bg-[var(--fill)] focus:bg-[var(--fill)] focus:outline-none">
            {tr("Vai al sito", "Go to the website")}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={signOut}
            className="block w-full rounded-[10px] px-3 py-2.5 text-left text-[15px] hover:bg-[var(--fill)] focus:bg-[var(--fill)] focus:outline-none"
          >
            {tr("Esci", "Sign out")}
          </button>
        </div>
      )}
    </div>
  );
}
