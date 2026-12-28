"use client";

/**
 * Movimento da landing: rolagem suave (Lenis) e entradas em 3D (GSAP).
 * Carrega depois da página pronta. O HTML já nasce no estado final, então sem
 * JavaScript ou com "reduzir movimento" nada fica escondido.
 */

import { useEffect } from "react";

export function LandingMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const start = async () => {
      const [{ default: gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("lenis"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ lerp: 0.08, anchors: true });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const below = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.9;
      const ctx = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>("[data-reveal]").filter(below).forEach((el) => {
          gsap.from(el, { y: 36, opacity: 0, duration: 0.8, ease: "power3.out", clearProps: "all", scrollTrigger: { trigger: el, start: "top 98%", once: true } });
        });
        // Cartões sobem de leve, um depois do outro, sem atrasar a leitura.
        gsap.utils.toArray<HTMLElement>("[data-rise]").filter(below).forEach((el, i) => {
          gsap.from(el, { y: 48, opacity: 0, duration: 0.85, delay: (i % 3) * 0.05, ease: "power3.out", clearProps: "all", scrollTrigger: { trigger: el, start: "top 100%", once: true } });
        });
        // Frase que acende palavra por palavra.
        gsap.utils.toArray<HTMLElement>("[data-words]").forEach((el) => {
          gsap.fromTo(el.querySelectorAll("[data-w]"), { opacity: 0.14 }, { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: el, start: "top 82%", end: "bottom 55%", scrub: true } });
        });
        gsap.utils.toArray<HTMLElement>("[data-tilt-in]").forEach((el) => {
          gsap.fromTo(el, { rotateX: 24, rotateZ: -5, y: 60, transformPerspective: 1300 }, { rotateX: 7, rotateZ: -3, y: 0, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "center center", scrub: true } });
        });
        gsap.utils.toArray<HTMLElement>("[data-float]").forEach((el) => {
          // Balanço curto: o desenho não pode encostar no texto vizinho.
          gsap.fromTo(el, { y: 20, rotate: -7 }, { y: -20, rotate: 7, ease: "none", scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
        });
      });

      // Inclinação 3D dos cartões com o mouse.
      const offs: (() => void)[] = [];
      if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        document.querySelectorAll<HTMLElement>("[data-tilt]").forEach((el) => {
          const move = (e: PointerEvent) => {
            const box = el.getBoundingClientRect();
            const x = (e.clientX - box.left) / box.width - 0.5;
            const y = (e.clientY - box.top) / box.height - 0.5;
            gsap.to(el, { rotateY: x * 9, rotateX: -y * 9, transformPerspective: 1000, duration: 0.5, ease: "power2.out", overwrite: "auto" });
          };
          const leave = () => gsap.to(el, { rotateY: 0, rotateX: 0, duration: 0.8, ease: "expo.out", overwrite: "auto" });
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerleave", leave);
          offs.push(() => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); });
        });
      }

      // Faixas e objetos flutuantes só se mexem quando estão na tela.
      const away = new IntersectionObserver((entries) => entries.forEach((e) => e.target.toggleAttribute("data-away", !e.isIntersecting)), { rootMargin: "80px" });
      document.querySelectorAll(".ld-marquee, .ld-loose").forEach((el) => away.observe(el));
      offs.push(() => away.disconnect());

      // Seções pesadas montam depois e mudam a altura da página.
      let height = document.body.scrollHeight;
      let wait = 0;
      // Recalcular no meio da rolagem dá tranco: espera ela parar.
      const settle = () => {
        if (lenis.isScrolling) wait = window.setTimeout(settle, 200);
        else ScrollTrigger.refresh();
      };
      const ro = new ResizeObserver(() => {
        if (Math.abs(document.body.scrollHeight - height) < 4) return;
        height = document.body.scrollHeight;
        clearTimeout(wait);
        wait = window.setTimeout(settle, 200);
      });
      ro.observe(document.body);

      cleanup = () => {
        offs.forEach((off) => off());
        clearTimeout(wait);
        ro.disconnect();
        ctx.revert();
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    };

    const timer = window.setTimeout(() => void start(), 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanup?.();
    };
  }, []);
  return null;
}
