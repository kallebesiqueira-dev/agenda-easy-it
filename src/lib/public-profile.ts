/**
 * Perfil público de um negócio publicado — único shape que rotas públicas
 * retornam (contrato PublicBusinessProfile). Usa o client anon do servidor:
 * a RLS garante que só negócios published (e itens ativos) são legíveis.
 */

import { cache } from "react";
import type { BusinessType, PublicBusinessProfile } from "@/types/database";
import { isPublicBusinessAllowed } from "@/lib/billing";
import { createSupabaseAnonClient } from "@/lib/supabase/anon";
import { perLang, type Tr } from "@/lib/i18n";

const DEFAULT_PROFESSIONAL_LABELS = perLang((tr: Tr): Record<BusinessType, string> => ({
  barbershop: tr("Barbiere", "Barber"),
  beauty: tr("Professionista", "Professional"),
  hair_salon: tr("Parrucchiere", "Hairdresser"),
  other: tr("Professionista", "Professional"),
}));

/** cache() deduplica a busca entre generateMetadata e a página na mesma requisição. */
export const getPublicBusinessProfile = cache(
  async (slug: string, tr: Tr): Promise<PublicBusinessProfile | null> => {
    const supabase = createSupabaseAnonClient();

    const { data: business } = await supabase
      .from("businesses")
      .select(
        "id, slug, name, business_type, custom_professional_label, logo_path, cover_path, cover_position, brand_primary, address, whatsapp, timezone, comped, referral_comped, created_at"
      )
      .eq("slug", slug)
      .eq("published", true)
      .maybeSingle();
    if (!business) return null;

    // Assinatura vencida tira a página do ar (exceto contas cortesia)
    if (!(await isPublicBusinessAllowed(business))) return null;

    const [servicesRes, professionalsRes, productsRes, plansRes] =
      await Promise.all([
        supabase
          .from("services")
          .select("id, name, description, price_minor, duration_minutes, image_path")
          .eq("business_id", business.id)
          .eq("active", true)
          .eq("item_type", "service")
          .order("price_minor"),
        supabase
          .from("professionals")
          .select("id, display_name, image_path, slug")
          .eq("business_id", business.id)
          .eq("active", true)
          .order("display_name"),
        supabase
          .from("products")
          .select("id, name, description, price_minor, image_path")
          .eq("business_id", business.id)
          .eq("active", true)
          .order("sort_order"),
        supabase
          .from("plans")
          .select("id, name:title, description, price_minor, price_suffix, badge, features")
          .eq("business_id", business.id)
          .eq("active", true)
          .order("sort_order"),
      ]);

    return {
      slug: business.slug,
      name: business.name,
      business_type: business.business_type,
      professional_label:
        business.custom_professional_label ??
        DEFAULT_PROFESSIONAL_LABELS(tr)[business.business_type as BusinessType],
      logo_path: business.logo_path,
      cover_path: business.cover_path,
      cover_position: business.cover_position ?? 50,
      brand_primary: business.brand_primary,
      address: business.address,
      whatsapp: business.whatsapp,
      timezone: business.timezone,
      services: servicesRes.data ?? [],
      professionals: professionalsRes.data ?? [],
      products: productsRes.data ?? [],
      plans: plansRes.data ?? [],
    };
  }
);
