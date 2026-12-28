/** Lettura della lingua lato server (Server Components / pages / layouts / actions). */

import { cookies } from "next/headers";
import { cache } from "react";
import { LANG_COOKIE, normalizeLang, trFor, type Lang, type Tr } from "./index";

export const getLang = cache(async (): Promise<Lang> => {
  const store = await cookies();
  return normalizeLang(store.get(LANG_COOKIE)?.value);
});

export async function getT(): Promise<Tr> {
  return trFor(await getLang());
}
