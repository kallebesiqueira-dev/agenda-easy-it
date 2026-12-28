import type { Service } from "@/types/database";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ServicesManager } from "./services-manager";

export default async function ServicesPage() {
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("services")
    .select("id, name, description, price_minor, duration_minutes, active, image_path")
    .eq("business_id", ctx.business.id)
    // Le vecchie copie dei prodotti (item_type "product") stanno ora in products.
    .eq("item_type", "service")
    .order("name");

  return (
    <ServicesManager
      businessId={ctx.business.id}
      services={(data ?? []) as Pick<
        Service,
        | "id"
        | "name"
        | "description"
        | "price_minor"
        | "duration_minutes"
        | "active"
        | "image_path"
      >[]}
    />
  );
}
