"use client";

/**
 * Lingua corrente lato client. Il layout la legge dal cookie e la passa qui,
 * così server e browser disegnano lo stesso testo (niente lampo in italiano
 * per chi usa l'inglese).
 */

import { createContext, useContext } from "react";
import { trFor, type Lang, type Tr } from "./index";

const LangContext = createContext<Lang>("it");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext value={lang}>{children}</LangContext>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT(): Tr {
  return trFor(useContext(LangContext));
}
