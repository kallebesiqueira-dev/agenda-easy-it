"use server";

/**
 * CRUD de produtos. Diferente de serviços, produto não tem agendamento
 * vinculado (sem FK em appointments) — exclusão definitiva é permitida.
 */

import { revalidatePath } from "next/cache";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  productInputSchema,
  productSaleInputSchema,
  uuidSchema,
} from "@/lib/validation";
import { getT } from "@/lib/i18n/server";
import { zodError } from "@/lib/i18n/messages";

export interface SaveProductInput {
  id?: string;
  name: string;
  description: string | null;
  price_minor: number;
  cost_minor: number | null;
  sku: string | null;
  track_stock: boolean;
  stock: number;
  min_stock: number;
  active: boolean;
  image_path: string | null;
  sort_order: number;
}

export async function saveProduct(
  input: SaveProductInput
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = productInputSchema
    .extend({ id: uuidSchema.optional() })
    .safeParse(input);
  if (!parsed.success) {
    return { error: zodError(parsed.error, tr) };
  }

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  // Imagem precisa estar na pasta deste negócio no Storage
  if (
    parsed.data.image_path &&
    !parsed.data.image_path.startsWith(`${ctx.business.id}/`)
  ) {
    return { error: tr("Immagine non valida.", "Invalid image.") };
  }

  const supabase = await createSupabaseServerClient();
  const { id, ...fields } = parsed.data;

  const { error } = id
    ? await supabase
        .from("products")
        .update(fields)
        .eq("id", id)
        .eq("business_id", ctx.business.id)
    : await supabase
        .from("products")
        .insert({ ...fields, business_id: ctx.business.id });

  if (error) {
    console.error("saveProduct error", error);
    return { error: tr("Salvataggio non riuscito. Riprova.", "Couldn't save. Please try again.") };
  }

  revalidatePath("/app/prodotti");
  revalidatePath(`/${ctx.business.slug}`); // página pública (ISR)
  return {};
}

export async function deleteProduct(id: string): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", parsed.data)
    .eq("business_id", ctx.business.id);

  if (error) {
    // FK restrict: vendas registradas apontam para o produto
    if (error.code === "23503") {
      return {
        error:
          tr("Questo prodotto ha vendite registrate: disattivalo invece di eliminarlo (così resta lo storico nei report).", "This product has recorded sales: turn it off instead of deleting it (report history is kept)."),
      };
    }
    console.error("deleteProduct error", error);
    return { error: tr("Eliminazione non riuscita. Riprova.", "Couldn't delete. Please try again.") };
  }

  revalidatePath("/app/prodotti");
  revalidatePath(`/${ctx.business.slug}`); // página pública (ISR)
  return {};
}

/** Registra uma venda com preço recalculado no servidor (snapshot). */
export async function recordProductSale(
  input: unknown
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = productSaleInputSchema.safeParse(input);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();

  // Preço NUNCA vem do browser: busca o produto do próprio negócio.
  const { data: product } = await supabase
    .from("products")
    .select("id, price_minor")
    .eq("id", parsed.data.product_id)
    .eq("business_id", ctx.business.id)
    .maybeSingle();
  if (!product) return { error: tr("Prodotto non trovato.", "Product not found.") };

  const { error } = await supabase.from("product_sales").insert({
    business_id: ctx.business.id,
    product_id: product.id,
    qty: parsed.data.qty,
    unit_price_minor: product.price_minor,
    customer_id: parsed.data.customer_id ?? null,
    method: parsed.data.method ?? null,
    discount_minor: parsed.data.discount_minor ?? 0,
    recorded_by: ctx.userId,
  });

  if (error) {
    // Trigger de estoque: venda maior que o disponível (produto com controle).
    if (error.code === "P0001" || error.message?.includes("insufficient_stock")) {
      return { error: tr("Scorte insufficienti per registrare questa vendita.", "Not enough stock to record this sale.") };
    }
    console.error("recordProductSale error", error);
    return { error: tr("Registrazione non riuscita. Riprova.", "Couldn't record it. Please try again.") };
  }

  revalidatePath("/app/prodotti");
  revalidatePath("/app/report");
  return {};
}

/** Desfaz um registro de venda (apenas managers, garantido pela RLS). */
export async function undoProductSale(
  saleId: string
): Promise<{ error?: string }> {
  const tr = await getT();
  const parsed = uuidSchema.safeParse(saleId);
  if (!parsed.success) return { error: tr("Dati non validi.", "Invalid data.") };

  const ctx = await getCurrentBusiness();
  if (!ctx) return { error: tr("Sessione scaduta.", "Session expired.") };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("product_sales")
    .delete()
    .eq("id", parsed.data)
    .eq("business_id", ctx.business.id)
    .select("id");

  if (error) {
    console.error("undoProductSale error", error);
    return { error: tr("Non riesco ad annullare la vendita. Riprova.", "Couldn't undo it. Please try again.") };
  }
  if (!data || data.length === 0) {
    return { error: tr("Solo chi gestisce può annullare una vendita.", "Only managers can undo a sale.") };
  }

  revalidatePath("/app/prodotti");
  revalidatePath("/app/report");
  return {};
}
