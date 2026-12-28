/**
 * Contexto do painel: usuário logado + negócio do qual é membro.
 * cache() deduplica entre layout e página na mesma requisição.
 * MVP: um negócio por usuário (pega o primeiro vínculo aceito).
 */

import { cache } from "react";
import type { Business, MemberRole } from "@/types/database";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface PanelContext {
  userId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: MemberRole;
  /** owner/manager: veem e gerenciam tudo (painel administrativo). */
  isManager: boolean;
  /** Profissional da agenda vinculado a esta conta (funcionário convidado). */
  professional: { id: string; display_name: string; slug: string | null } | null;
  business: Business;
}

export const getCurrentBusiness = cache(
  async (): Promise<PanelContext | null> => {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data } = await supabase
      .from("business_members")
      .select("role, business:businesses(*)")
      .eq("user_id", user.id)
      .eq("invite_status", "accepted")
      .order("created_at", { ascending: true }) // vínculo mais antigo = negócio "principal"
      .limit(1)
      .maybeSingle();
    if (!data?.business) return null;

    const business = data.business as unknown as Business;
    const role = data.role as MemberRole;
    const { data: professional } = await supabase
      .from("professionals")
      .select("id, display_name, slug")
      .eq("business_id", business.id)
      .eq("user_id", user.id)
      .maybeSingle();

    const meta = user.user_metadata as Record<string, unknown> | undefined;
    const text = (key: string) => (typeof meta?.[key] === "string" ? (meta[key] as string) : "");
    const avatar = text("avatar_url") || text("picture");

    return {
      userId: user.id,
      email: user.email ?? "",
      name: text("full_name") || text("name"),
      avatarUrl: avatar || null,
      role,
      isManager: role === "owner" || role === "manager",
      professional: professional ?? null,
      business,
    };
  }
);
