/**
 * Guardas de rota do painel por papel. A RLS já impede escrita fora do
 * papel; isto evita que o funcionário sequer abra as telas de gestão.
 */

import { redirect } from "next/navigation";
import { getCurrentBusiness, type PanelContext } from "./current-business";

/** Telas de gestão (serviços, equipe, configurações, painel admin...). */
export async function requireManager(): Promise<PanelContext> {
  const ctx = await getCurrentBusiness();
  if (!ctx) redirect("/app/onboarding");
  if (!ctx.isManager) redirect("/app");
  return ctx;
}
