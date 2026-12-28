import type { Professional, ProfessionalShift } from "@/types/database";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProfessionalsManager } from "./professionals-manager";
import { getT } from "@/lib/i18n/server";

export default async function ProfessionalsPage() {
  const tr = await getT();
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();

  const [professionalsRes, shiftsRes, commissionsRes] = await Promise.all([
    supabase
      .from("professionals")
      .select("id, display_name, active, image_path, user_id")
      .eq("business_id", ctx.business.id)
      .is("archived_at", null)
      .order("display_name"),
    supabase
      .from("professional_shifts")
      .select("id, professional_id, weekday, starts_at, ends_at")
      .eq("business_id", ctx.business.id)
      .order("weekday")
      .order("starts_at"),
    supabase
      .from("professional_commissions")
      .select("professional_id, percent")
      .eq("business_id", ctx.business.id),
  ]);
  const percents = new Map((commissionsRes.data ?? []).map((c) => [c.professional_id as string, c.percent as number]));

  return (
    <ProfessionalsManager
      businessId={ctx.business.id}
      label={ctx.business.custom_professional_label ?? tr("Professionista", "Professional")}
      professionals={(
        (professionalsRes.data ?? []) as Pick<
          Professional,
          "id" | "display_name" | "active" | "image_path" | "user_id"
        >[]
      ).map(({ user_id, ...p }) => ({
        ...p,
        hasLogin: !!user_id,
        commissionPercent: percents.get(p.id) ?? null,
      }))}
      shifts={
        (shiftsRes.data ?? []) as Pick<
          ProfessionalShift,
          "id" | "professional_id" | "weekday" | "starts_at" | "ends_at"
        >[]
      }
    />
  );
}
