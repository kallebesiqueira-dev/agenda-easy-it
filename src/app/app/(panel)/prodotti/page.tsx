import Link from "next/link";
import type { Product } from "@/types/database";
import { formatTimeInTz, todayInTz, zonedTimeToUtc } from "@/lib/dates";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProductsManager, type RecentSale } from "./products-manager";
import { getT } from "@/lib/i18n/server";

export default async function ProductsPage() {
  const tr = await getT();
  const ctx = await requireManager();
  const { business } = ctx;
  const supabase = await createSupabaseServerClient();

  // Mês corrente no fuso do negócio (mesma janela do relatório)
  const todayISO = todayInTz(business.timezone);
  const [yy, mm] = todayISO.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const nextMonthISO =
    mm === 12 ? `${yy + 1}-01-01` : `${yy}-${pad(mm + 1)}-01`;
  const monthStart = zonedTimeToUtc(`${yy}-${pad(mm)}-01`, "00:00", business.timezone);
  const monthEnd = zonedTimeToUtc(nextMonthISO, "00:00", business.timezone);

  const [{ data: products }, { data: monthSales }, { data: lastSales }] =
    await Promise.all([
      supabase
        .from("products")
        .select(
          "id, name, description, price_minor, cost_minor, sku, track_stock, stock, min_stock, active, image_path, sort_order"
        )
        .eq("business_id", business.id)
        .order("sort_order")
        .order("name"),
      supabase
        .from("product_sales")
        .select("qty, unit_price_minor")
        .eq("business_id", business.id)
        .gte("sold_at", monthStart.toISOString())
        .lt("sold_at", monthEnd.toISOString()),
      supabase
        .from("product_sales")
        .select("id, qty, unit_price_minor, sold_at, product:products(name)")
        .eq("business_id", business.id)
        .order("sold_at", { ascending: false })
        .limit(30),
    ]);

  const monthCount = (monthSales ?? []).reduce((a, s) => a + s.qty, 0);
  const monthRevenueMinor = (monthSales ?? []).reduce(
    (a, s) => a + s.qty * s.unit_price_minor,
    0
  );

  const recentSales: RecentSale[] = ((lastSales ?? []) as unknown as {
    id: string;
    qty: number;
    unit_price_minor: number;
    sold_at: string;
    product: { name: string } | null;
  }[]).map((s) => ({
    id: s.id,
    label: `${s.qty}× ${s.product?.name ?? "—"}`,
    totalMinor: s.qty * s.unit_price_minor,
    soldAtLabel: `${new Intl.DateTimeFormat(tr.locale, {
      day: "2-digit",
      month: "2-digit",
      timeZone: business.timezone,
    }).format(new Date(s.sold_at))} ${formatTimeInTz(s.sold_at, business.timezone)}`,
  }));

  return (
    <div>
      {!business.whatsapp && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {tr("⚠️ La tua attività non ha ancora un numero WhatsApp: senza, il pulsante per ordinare non compare sulla tua pagina.", "⚠️ Your business has no WhatsApp number yet: without it, the order button doesn't show on your page.")}{" "}
          <Link href="/app/settings" className="font-medium underline">
            {tr("Aggiungilo nelle Impostazioni", "Add it in Settings")}
          </Link>
          .
        </p>
      )}
      <ProductsManager
        businessId={business.id}
        products={(products ?? []) as Pick<
          Product,
          | "id"
          | "name"
          | "description"
          | "price_minor"
          | "cost_minor"
          | "sku"
          | "track_stock"
          | "stock"
          | "min_stock"
          | "active"
          | "image_path"
          | "sort_order"
        >[]}
        monthCount={monthCount}
        monthRevenueMinor={monthRevenueMinor}
        recentSales={recentSales}
      />
    </div>
  );
}
