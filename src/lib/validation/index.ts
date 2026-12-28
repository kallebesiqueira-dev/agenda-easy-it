/**
 * Schemas de validação compartilhados. TODA mutação valida no servidor com estes schemas.
 * Nunca confiar em preço, duração, tenant ou status vindos do browser.
 */

import { z } from "zod";
import { normalizePhone } from "@/lib/phone";

export const uuidSchema = z.string().uuid();

export const slugSchema = z
  .string()
  .min(3, "Minimo 3 caratteri")
  .max(40, "Massimo 40 caratteri")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa lettere minuscole, numeri e trattini");

export const hhmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Orario non valido (HH:MM)");

export const dateISOSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data non valida (AAAA-MM-GG)");

export const weekdaySchema = z.number().int().min(0).max(6);

/** Telefono IT: 8–12 cifre dopo aver tolto formattazione e +39. */
export const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().min(8, "Telefono incompleto").max(12, "Telefono non valido"));

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Colore non valido");

export const businessTypeSchema = z.enum([
  "barbershop",
  "beauty",
  "hair_salon",
  "other",
]);

export const paymentMethodSchema = z.enum(["cash", "card_in_person"]);
export const paymentPurposeSchema = z.enum(["deposit", "balance", "full_payment"]);

/** Formas de pagamento das mensalidades/vendas (BR). */
export const membershipPaymentMethodSchema = z.enum([
  "contanti",
  "carta",
  "bonifico",
  "altro",
]);

/** Solicitação pública de reserva — o servidor revalida disponibilidade e recalcula valores. */
export const publicBookingSchema = z.object({
  business_slug: slugSchema,
  service_id: uuidSchema,
  professional_id: uuidSchema.nullable(), // null = "qualquer disponível"
  date: dateISOSchema,
  start_time: hhmmSchema, // hora local do negócio
  customer_name: z.string().trim().min(2, "Inserisci il tuo nome").max(80),
  customer_phone: phoneSchema,
  customer_email: z.string().trim().email().max(120).nullable(), // opcional: lembrete 24h
});
export type PublicBookingInput = z.infer<typeof publicBookingSchema>;

export const availabilityQuerySchema = z.object({
  business_slug: slugSchema,
  service_id: uuidSchema,
  professional_id: uuidSchema.nullable(),
  date: dateISOSchema,
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

/** Path de objeto no bucket media ({business_id}/pasta/arquivo). */
export const mediaPathSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^[0-9a-f-]{36}\/[a-z]+\/[A-Za-z0-9._-]+$/);

export const serviceInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).nullable(),
  // null = sem preço (o dono preenche só se quiser); até R$ 1.000.000,00
  price_minor: z.number().int().positive().max(100_000_000).nullable(),
  duration_minutes: z.number().int().min(5).max(480).multipleOf(5),
  active: z.boolean(),
  image_path: mediaPathSchema.nullable(),
});
export type ServiceInput = z.infer<typeof serviceInputSchema>;

export const productInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).nullable(),
  price_minor: z.number().int().positive().max(100_000_000),
  // FASE 5: custo, SKU e estoque opcionais.
  cost_minor: z.number().int().min(0).max(100_000_000).nullable(),
  sku: z.string().trim().max(60).nullable(),
  track_stock: z.boolean(),
  stock: z.number().int().min(0).max(1_000_000),
  min_stock: z.number().int().min(0).max(1_000_000),
  active: z.boolean(),
  image_path: mediaPathSchema.nullable(),
  sort_order: z.number().int().min(0).max(10_000),
});
export type ProductInput = z.infer<typeof productInputSchema>;

/** Registro de venda de produto pelo painel (preço recalculado no servidor). */
export const productSaleInputSchema = z.object({
  product_id: uuidSchema,
  qty: z.number().int().min(1).max(999),
  customer_id: uuidSchema.nullable().optional(),
  method: membershipPaymentMethodSchema.nullable().optional(),
  discount_minor: z.number().int().min(0).max(100_000_000).optional(),
});
export type ProductSaleInput = z.infer<typeof productSaleInputSchema>;

/** Plano/promoção editável: preço opcional, sufixo livre, selo e benefícios linha a linha. */
export const planInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(600).nullable(),
  price_minor: z.number().int().positive().max(100_000_000).nullable(),
  price_suffix: z.string().trim().max(30).nullable(),
  badge: z.string().trim().max(30).nullable(),
  features: z.array(z.string().trim().min(1).max(120)).max(12),
  active: z.boolean(),
  sort_order: z.number().int().min(0).max(999),
});
export type PlanInput = z.infer<typeof planInputSchema>;

// --- FASE 3: mensalidades dos clientes ---

/** Modelo de plano de mensalidade criado pelo estabelecimento. */
export const membershipPlanInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(800).nullable(),
  price_minor: z.number().int().positive().max(100_000_000),
  period_months: z.number().int().min(1).max(24).nullable(), // null = pacote avulso
  included_services: z.number().int().min(1).max(999).nullable(), // null = ilimitado
  benefits: z.array(z.string().trim().min(1).max(120)).max(12),
  usage_rules: z.string().trim().max(800).nullable(),
  default_duration_months: z.number().int().min(1).max(120).nullable(),
  auto_renew: z.boolean(),
  active: z.boolean(),
  sort_order: z.number().int().min(0).max(10_000),
});
export type MembershipPlanInput = z.infer<typeof membershipPlanInputSchema>;

/**
 * Vincula um cliente a um plano. O cliente é identificado por telefone
 * normalizado (reaproveita/cria em customers sem duplicar); nome só é usado
 * ao criar. Preço/período vêm do plano no servidor, nunca do browser.
 */
export const enrollMembershipSchema = z.object({
  plan_id: uuidSchema,
  customer_name: z.string().trim().min(2).max(80),
  customer_phone: phoneSchema,
  started_at: dateISOSchema,
  notes: z.string().trim().max(1000).nullable(),
});
export type EnrollMembershipInput = z.infer<typeof enrollMembershipSchema>;

/** Registro de pagamento de uma parcela (valor devido recalculado no servidor). */
export const recordMembershipPaymentSchema = z.object({
  payment_id: uuidSchema,
  // Centavos recebidos. < devido = parcial; >= devido = quitado.
  amount_paid_minor: z.number().int().positive().max(100_000_000),
  method: membershipPaymentMethodSchema,
  transaction_ref: z.string().trim().max(120).nullable(),
  notes: z.string().trim().max(500).nullable(),
});
export type RecordMembershipPaymentInput = z.infer<
  typeof recordMembershipPaymentSchema
>;

/** Troca de plano / suspensão / renovação / cancelamento. */
export const membershipActionSchema = z.object({
  membership_id: uuidSchema,
  action: z.enum(["suspend", "reactivate", "cancel", "renew", "change_plan"]),
  new_plan_id: uuidSchema.nullable(), // só para change_plan
});
export type MembershipActionInput = z.infer<typeof membershipActionSchema>;

/** Registro de uso de benefício incluído no plano. */
export const membershipUsageSchema = z.object({
  membership_id: uuidSchema,
  appointment_id: uuidSchema.nullable(),
  note: z.string().trim().max(300).nullable(),
});
export type MembershipUsageInput = z.infer<typeof membershipUsageSchema>;

/** Registro de uma comunicação de cobrança enviada/realizada. */
export const membershipMessageSchema = z.object({
  membership_id: uuidSchema,
  channel: z.enum(["whatsapp", "manual"]),
  body: z.string().trim().min(1).max(2000),
});
export type MembershipMessageInput = z.infer<typeof membershipMessageSchema>;

// --- FASE 9: cashback (Easy Rewards) ---

export const cashbackConfigSchema = z.object({
  enabled: z.boolean(),
  percent: z.number().int().min(1).max(90),
  min_spend_minor: z.number().int().min(0).max(100_000_000),
  validity_days: z.number().int().min(1).max(3650).nullable(),
});
export type CashbackConfigInput = z.infer<typeof cashbackConfigSchema>;

export const cashbackRedeemSchema = z.object({
  customer_id: uuidSchema,
  amount_minor: z.number().int().positive().max(100_000_000),
  note: z.string().trim().max(300).nullable(),
});
export type CashbackRedeemInput = z.infer<typeof cashbackRedeemSchema>;

// --- FASE 10: Clientes VIP ---

export const automationConfigSchema = z.object({
  inactive_enabled: z.boolean(),
  inactive_days: z.number().int().min(7).max(3650),
  cashback_expiring_enabled: z.boolean(),
  cashback_expiring_days: z.number().int().min(1).max(365),
});
export type AutomationConfigInput = z.infer<typeof automationConfigSchema>;

export const vipConfigSchema = z.object({
  enabled: z.boolean(),
  metric: z.enum(["spend", "visits"]),
  window_days: z.number().int().min(30).max(3650),
  threshold_argento: z.number().int().min(0).max(100_000_000),
  threshold_oro: z.number().int().min(0).max(100_000_000),
  threshold_diamante: z.number().int().min(0).max(100_000_000),
  benefit_bronzo: z.string().trim().max(200).nullable(),
  benefit_argento: z.string().trim().max(200).nullable(),
  benefit_oro: z.string().trim().max(200).nullable(),
  benefit_diamante: z.string().trim().max(200).nullable(),
});
export type VipConfigInput = z.infer<typeof vipConfigSchema>;

export const professionalInputSchema = z.object({
  display_name: z.string().trim().min(2).max(60),
  active: z.boolean(),
  image_path: mediaPathSchema.nullable().optional(),
});
export type ProfessionalInput = z.infer<typeof professionalInputSchema>;

export const shiftInputSchema = z
  .object({
    weekday: weekdaySchema,
    starts_at: hhmmSchema,
    ends_at: hhmmSchema,
  })
  .refine((s) => s.starts_at < s.ends_at, {
    message: "L'inizio deve essere prima della fine",
  });

export const businessHourInputSchema = z
  .object({
    weekday: weekdaySchema,
    opens_at: hhmmSchema,
    closes_at: hhmmSchema,
    is_closed: z.boolean(),
  })
  .refine((h) => h.is_closed || h.opens_at < h.closes_at, {
    message: "L'apertura deve essere prima della chiusura",
  });

export const businessSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  business_type: businessTypeSchema,
  custom_professional_label: z.string().trim().min(2).max(30).nullable(),
  brand_primary: hexColorSchema,
  address: z.string().trim().max(200).nullable(),
  phone: phoneSchema.nullable(),
  whatsapp: phoneSchema.nullable(),
  published: z.boolean(),
  logo_path: mediaPathSchema.nullable(),
  cover_path: mediaPathSchema.nullable(),
  cover_position: z.number().int().min(0).max(100),
});
export type BusinessSettingsInput = z.infer<typeof businessSettingsSchema>;

/** Registro manual de pagamento pelo painel. */
export const recordPaymentSchema = z.object({
  appointment_id: uuidSchema,
  purpose: paymentPurposeSchema,
  method: paymentMethodSchema,
  amount_minor: z.number().int().positive().max(100_000_000),
});
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const signInSchema = z.object({
  email: z.string().email("E-mail non valida"),
  password: z.string().min(8, "Minimo 8 caratteri").max(72),
});

/** Indirizzi già usati dal sito: un'attività con questo nome non sarebbe raggiungibile. */
const RESERVED_SLUGS = ["app", "api", "auth", "dashboard", "login", "signup", "annulla", "invito", "termini", "privacy", "cookie", "password-dimenticata", "reimposta-password", "landing", "media", "tutorial"];

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema.refine((s) => !RESERVED_SLUGS.includes(s), "Questo indirizzo è riservato. Scegline un altro."),
  business_type: businessTypeSchema,
  timezone: z.string().min(1).max(60), // IANA, validado contra lista no servidor
});
