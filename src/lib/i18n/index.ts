/**
 * i18n minimale a due lingue (it/en) senza librerie esterne.
 *
 * La preferenza vive nel cookie `lang` (1 anno). Default: italiano.
 * Lato server: getLang() in ./server (usa next/headers — NON importare qui).
 * Lato client: useLang() in ./use-lang.
 * Questo modulo è neutro (importabile sia da client sia da server).
 */

export type Lang = "it" | "en";

export const LANG_COOKIE = "lang";

export function normalizeLang(value: string | undefined | null): Lang {
  return value === "en" ? "en" : "it";
}

/** Locale Intl corrispondente (formati di data). */
export function intlLocale(lang: Lang): string {
  return lang === "en" ? "en-GB" : "it-IT";
}

/**
 * Testo nelle due lingue, scritto dove si usa: tr("Salva", "Save").
 * Server: `const tr = await getT()`. Client: `const tr = useT()`.
 */
export interface Tr {
  (it: string, en: string): string;
  lang: Lang;
  /** Locale Intl (it-IT / en-GB). */
  locale: string;
}

function make(lang: Lang): Tr {
  const tr = ((it: string, en: string) => (lang === "en" ? en : it)) as Tr;
  tr.lang = lang;
  tr.locale = intlLocale(lang);
  return tr;
}

const TR: Record<Lang, Tr> = { it: make("it"), en: make("en") };

export function trFor(lang: Lang): Tr {
  return TR[lang];
}

/** Elenchi e oggetti con testi: creati una volta per lingua, così non cambiano a ogni render. */
export function perLang<T>(build: (tr: Tr) => T): (tr: Tr) => T {
  const made: Partial<Record<Lang, T>> = {};
  return (tr) => (made[tr.lang] ??= build(tr));
}
