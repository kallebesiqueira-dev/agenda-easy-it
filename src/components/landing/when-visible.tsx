"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Fila dos efeitos pesados (WebGL, 3D). Montar um deles trava a tela por um
 * instante; por isso, no computador, cada um monta sozinho com a página parada,
 * antes de a pessoa chegar nele.
 */
const queue: (() => void)[] = [];
let timer = 0;
let lastScroll = -1000;
let listening = false;

function next() {
  timer = 0;
  if (!queue.length) return;
  if (performance.now() - lastScroll < 250) {
    timer = window.setTimeout(next, 250);
    return;
  }
  const run = () => {
    queue.shift()?.();
    if (queue.length) timer = window.setTimeout(next, 250);
  };
  if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 800 });
  else run();
}

function enqueue(job: () => void) {
  if (!listening) {
    listening = true;
    window.addEventListener("scroll", () => { lastScroll = performance.now(); }, { passive: true });
  }
  queue.push(job);
  if (!timer) timer = window.setTimeout(next, 900);
  return () => {
    const at = queue.indexOf(job);
    if (at >= 0) queue.splice(at, 1);
  };
}

/** Monta o conteúdo quando a seção se aproxima da tela ou quando chega a vez dela na fila. */
export function WhenVisible({ children, fallback = null, className, margin = "900px" }: { children: ReactNode; fallback?: ReactNode; className?: string; margin?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: margin });
    io.observe(el);
    const desktop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const leave = desktop ? enqueue(() => setNear(true)) : undefined;
    return () => {
      io.disconnect();
      leave?.();
    };
  }, [margin]);
  return <div ref={ref} className={className}>{near ? children : fallback}</div>;
}
