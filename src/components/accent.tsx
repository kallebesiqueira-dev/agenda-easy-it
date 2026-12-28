/**
 * Accento del business (brand_primary) → variabili CSS dell'intera app.
 * Le sfumature (light/deep/soft) sono derivate in CSS con oklch;
 * qui calcoliamo solo il colore del testo sopra l'accento (WCAG).
 */

export const DEFAULT_ACCENT = "#7c3aed";

export function normalizeHex(hex: string | null | undefined): string {
  const raw = (hex ?? "").replace("#", "").trim();
  const full = raw.length === 3 ? [...raw].map((c) => c + c).join("") : raw;
  return /^[0-9a-f]{6}$/i.test(full) ? `#${full.toLowerCase()}` : DEFAULT_ACCENT;
}

/** Testo leggibile sull'accento: bianco se il contrasto regge, altrimenti quasi-nero. */
export function onAccent(hex: string): string {
  const full = normalizeHex(hex).slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.3 ? "#16181a" : "#ffffff";
}

/**
 * Accento per il tema scuro: stesso colore, schiarito quanto basta per non
 * sparire sul fondo. Preto e cinzas viram quase branco.
 */
export function darkAccent(hex: string): string {
  let rgb = [0, 2, 4].map((i) => parseInt(normalizeHex(hex).slice(1).slice(i, i + 2), 16));
  const lum = () => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  if (Math.max(...rgb) - Math.min(...rgb) < 28 && lum() < 0.3) return "#ececf1";
  while (lum() < 0.16) {
    // Primeiro mais luz no mesmo tom; só depois mistura branco (azul-marinho continua azul).
    const k = Math.min(1.08, 255 / Math.max(...rgb));
    rgb = rgb.map((v) => Math.round(k > 1.01 ? v * k + 1 : v + (255 - v) * 0.06)).map((v) => Math.min(255, v));
  }
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function applyAccent(el: HTMLElement, hex: string) {
  const c = normalizeHex(hex);
  el.style.setProperty("--accent", c);
  el.style.setProperty("--on-tint", onAccent(c));
}

/** Server-side: imposta l'accento su :root prima del paint (niente flash). */
export function AccentStyle({ color }: { color: string | null | undefined }) {
  const c = normalizeHex(color);
  const d = darkAccent(c);
  return <style>{`:root{--accent:${c};--on-tint:${onAccent(c)}}html:has([data-panel-theme="dark"]){--accent:${d};--on-tint:${onAccent(d)}}`}</style>;
}
