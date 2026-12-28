import Link from "next/link";
import type { Plan } from "@/types/database";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PlansManager } from "./plans-manager";
import { getT } from "@/lib/i18n/server";

export default async function PlansPage() {
  const tr = await getT();
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("plans")
    .select(
      "id, name:title, description, price_minor, price_suffix, badge, features, active, sort_order"
    )
    .eq("business_id", ctx.business.id)
    .order("sort_order")
    .order("title");

  return (
    <div>
      {!ctx.business.whatsapp && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {tr("⚠️ La tua attività non ha ancora un numero WhatsApp: senza, il pulsante “Voglio questo piano” non compare sulla tua pagina.", "⚠️ Your business has no WhatsApp number yet: without it, the “I want this plan” button doesn't show on your page.")}{" "}
          <Link href="/app/settings" className="font-medium underline">
            {tr("Aggiungilo nelle Impostazioni", "Add it in Settings")}
          </Link>
          .
        </p>
      )}
      <PlansManager
        plans={(data ?? []) as Pick<
          Plan,
          | "id"
          | "name"
          | "description"
          | "price_minor"
          | "price_suffix"
          | "badge"
          | "features"
          | "active"
          | "sort_order"
        >[]}
      />
    </div>
  );
}
