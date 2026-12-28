"use client";

/**
 * Barra do topo. Sem o mouse em cima ela fecha e deixa só a marca, Entrar e
 * Criar conta. A partir das dúvidas (penúltima seção) ela some, e volta assim
 * que a pessoa rola para cima.
 */

import { useEffect, useState, type ReactNode } from "react";

export function LandingHeader({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const scroll = () => {
      const y = window.scrollY;
      const step = y - last;
      if (Math.abs(step) < 6) return;
      last = y;
      if (step < 0) return setHidden(false);
      if (y > 80) setOpen(false);
      const end = document.getElementById("domande");
      if (end && end.getBoundingClientRect().top < window.innerHeight * 0.5) setHidden(true);
    };
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, []);

  return (
    <header
      className="ld-header"
      data-open={open ? "" : undefined}
      data-hidden={hidden ? "" : undefined}
      onFocus={() => { setOpen(true); setHidden(false); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    >
      <div
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setOpen(true); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setOpen(false); }}
      >
        {children}
      </div>
    </header>
  );
}
