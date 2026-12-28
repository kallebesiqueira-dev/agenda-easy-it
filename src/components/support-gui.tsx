"use client";

/**
 * Gui, o atendente do suporte. Olha para o mouse, pisca, fala e aponta.
 * O movimento vem de support-gui-rig.ts; sem WebGL fica a imagem parada.
 */

import { useEffect, useRef } from "react";
import { createActor, createRig, REST, VIEW, type GuiMood } from "./support-gui-rig";

export type { GuiMood };

let art: Promise<HTMLImageElement> | null = null;
function loadArt() {
  art ??= new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { art = null; reject(new Error("suporte-gui")); };
    image.src = "/supporto-gui.webp";
  });
  return art;
}

export function Gui({ width, mood = "idle", round = false }: { width: number; mood?: GuiMood; /** Corta o corpo no círculo do botão. */ round?: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const actor = useRef<ReturnType<typeof createActor> | null>(null);
  const height = Math.round((width * VIEW.h) / VIEW.w);

  useEffect(() => {
    const el = root.current;
    const surface = canvas.current;
    if (!el || !surface) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mine = createActor();
    actor.current = mine;
    let rig: ReturnType<typeof createRig> = null;
    let dead = false;
    let raf = 0;
    let last = 0;
    let rest = 0;
    let visible = true;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = (now - last) / 1000;
      // 40 quadros por segundo bastam e poupam bateria.
      if (dt < 0.024) return;
      last = now;
      rig?.draw(mine.step(Math.min(dt, 0.06)), round);
    };
    const play = () => {
      cancelAnimationFrame(raf);
      if (rig && !still && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    loadArt().then((image) => {
      if (dead) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      surface.width = Math.round(width * ratio);
      surface.height = Math.round(height * ratio);
      rig = createRig(surface, image);
      if (!rig) return;
      rig.draw(REST, round);
      el.dataset.live = "";
      play();
    }).catch(() => {});

    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = el.getBoundingClientRect();
      const dx = event.clientX - (box.left + box.width * 0.43);
      const dy = event.clientY - (box.top + box.height * 0.4);
      const far = Math.hypot(dx, dy) || 1;
      const force = Math.min(1, far / 260);
      mine.lookAt({ x: (dx / far) * force, y: (dy / far) * force });
      clearTimeout(rest);
      // Mouse parado: ele volta a olhar em volta sozinho.
      rest = window.setTimeout(() => mine.lookAt(null), 3500);
    };
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); });
    const lost = () => { rig = null; delete el.dataset.live; cancelAnimationFrame(raf); };
    io.observe(el);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", play);
    surface.addEventListener("webglcontextlost", lost);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(rest);
      io.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", play);
      surface.removeEventListener("webglcontextlost", lost);
      delete el.dataset.live;
    };
  }, [width, height, round]);

  useEffect(() => { actor.current?.setMood(mood); }, [mood]);

  return (
    <span ref={root} className="gui" style={{ width, height }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/supporto-gui-fermo.webp" alt="" width={width} height={height} />
      <canvas ref={canvas} />
    </span>
  );
}
