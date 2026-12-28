"use client";

/**
 * Entrada das telas do painel (GSAP): os blocos sobem e aparecem em cascata a
 * cada troca de rota. Respeita `prefers-reduced-motion`.
 */

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";

export function PanelMotion({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>(".bg-card, [data-hover]", el);
      if (cards.length) {
        gsap.from(cards, {
          opacity: 0,
          y: () => gsap.utils.random(10, 20),
          duration: 0.6,
          ease: "power2.out",
          stagger: { each: 0.05, from: "start" },
          clearProps: "transform,opacity",
        });
      }
      const hero = gsap.utils.toArray<HTMLElement>("[data-hero]", el);
      if (hero.length) {
        gsap.from(hero, {
          opacity: 0,
          y: -14,
          duration: 0.5,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      }
    }, el);

    return () => ctx.revert();
  }, [pathname]);

  return (
    <div ref={root} className="panel-motion">
      {children}
    </div>
  );
}
