/**
 * Tema do painel (claro/escuro), escolhido no menu da conta e guardado em
 * cookie neste aparelho. O servidor já entrega a marca <i data-panel-theme>,
 * e o CSS reage a ela com :has(), então a página não pisca ao abrir. Fora do
 * /app a marca não existe: site e página do cliente continuam claros.
 */
export const THEME_COOKIE = "ae_tema";
export const THEME_MARK = "panel-theme";
const EVENT = "ae-tema";

const mark = () => document.getElementById(THEME_MARK);

export const isDark = () => mark()?.dataset.panelTheme === "dark";

export function setDark(dark: boolean) {
  const el = mark();
  if (el) el.dataset.panelTheme = dark ? "dark" : "light";
  document.cookie = `${THEME_COOKIE}=${dark ? "scuro" : "chiaro"}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new Event(EVENT));
}

export function onThemeChange(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
