/**
 * Contrato de dados do MVP — espelha supabase/migrations.
 * Qualquer alteração aqui exige decisão documentada e migração correspondente.
 * Todos os IDs são UUID; timestamps em UTC (ISO 8601); dinheiro em centavos (minor units).
 */

export type BusinessType = "barbershop" | "beauty" | "hair_salon" | "other";

export type MemberRole = "owner" | "manager" | "professional";

export type MemberInviteStatus = "pending" | "accepted" | "revoked";

export type AppointmentStatus =
  | "confirmed"
  | "cancelled"
  | "completed"
  | "no_show";

export type PaymentPurpose = "deposit" | "balance" | "full_payment";

export type PaymentMethod = "cash" | "card_in_person";

export type PaymentStatus =
  | "pending_confirmation"
  | "recorded"
  | "refunded"
  | "void";

/** 0 = domingo … 6 = sábado (convenção JS Date.getDay / ISO dow do Postgres ajustado) */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Business {
  id: string;
  slug: string;
  name: string;
  business_type: BusinessType;
  custom_professional_label: string | null;
  logo_path: string | null;
  cover_path: string | null;
  cover_position: number; // 0–100: enquadramento vertical da capa
  brand_primary: string; // cor de acento validada (hex)
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  timezone: string; // IANA, ex. "Europe/Rome"
  country_code: "IT" | "BR";
  published: boolean;
  comped: boolean; // cortesia manual/fundador: isento de assinatura
  /** Código do próprio negócio para o link "indique e ganhe". */
  referral_code: string;
  /** Cortesia CONDICIONAL por indicação: true só enquanto houver 10+ indicados
   *  ativos. Acesso liberado = comped || referral_comped. */
  referral_comped: boolean;
  /** FASE 8: acesso Premium de cortesia concedido a quem já existia no split. */
  premium_grandfathered: boolean;
  created_at: string;
}

export interface BusinessMember {
  business_id: string;
  user_id: string;
  role: MemberRole;
  invite_status: MemberInviteStatus;
  created_at: string;
}

export interface BusinessHour {
  id: string;
  business_id: string;
  weekday: Weekday;
  opens_at: string; // "HH:MM" hora local do negócio
  closes_at: string;
  is_closed: boolean;
}

export interface Professional {
  id: string;
  business_id: string;
  display_name: string;
  active: boolean;
  image_path: string | null;
  /** Conta do funcionário vinculada (convite aceito); null = sem acesso próprio. */
  user_id: string | null;
  /** Link próprio de agendamento: /{negocio}/{slug}. */
  slug: string | null;
  /** Excluído pelo dono com histórico: fica fora da equipe e do painel. */
  archived_at: string | null;
}

/** Convite de funcionário (link de uso único, 7 dias). */
export interface TeamInvite {
  id: string;
  business_id: string;
  professional_id: string;
  token: string;
  status: MemberInviteStatus;
  expires_at: string;
  created_by: string;
  accepted_by: string | null;
  accepted_at: string | null;
  created_at: string;
}

export interface ProfessionalShift {
  id: string;
  business_id: string;
  professional_id: string;
  weekday: Weekday;
  starts_at: string; // "HH:MM" hora local
  ends_at: string;
}

export interface Break {
  id: string;
  business_id: string;
  professional_id: string | null; // null = pausa geral do negócio
  weekday: Weekday;
  starts_at: string;
  ends_at: string;
}

export interface Service {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  price_minor: number | null; // centavos; null = sem preço (preenche se quiser)
  currency: "EUR";
  duration_minutes: number;
  image_path: string | null;
  active: boolean;
}

export interface Product {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  price_minor: number; // centavos (preço de venda)
  currency: "EUR";
  image_path: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  // FASE 5: custo e estoque (opcionais).
  cost_minor: number | null; // preço de custo
  sku: string | null;
  track_stock: boolean; // false = produto sem controle de estoque
  stock: number;
  min_stock: number; // alerta de estoque baixo
}

/** Venda de produto registrada no painel (preço congelado no momento da venda). */
export interface ProductSale {
  id: string;
  business_id: string;
  product_id: string;
  qty: number;
  unit_price_minor: number; // snapshot
  customer_id: string | null; // FASE 5: venda vinculada a cliente (histórico)
  discount_minor: number;
  method: MembershipPaymentMethod | null;
  sold_at: string;
  recorded_by: string;
  created_at: string;
}

/** Movimentação de estoque (ledger auditável; escrita por trigger na venda). */
export interface ProductStockMovement {
  id: string;
  business_id: string;
  product_id: string;
  delta: number; // negativo = saída, positivo = entrada
  reason: "sale" | "undo_sale" | "adjustment" | "restock";
  sale_id: string | null;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
}

/** Plano/promoção editável pelo dono (mensalidade, dia com desconto, indicação…). */
export interface Plan {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  price_minor: number | null; // null = sem preço fixo (ex.: promoção de indicação)
  currency: "EUR";
  price_suffix: string | null; // ex.: "/mês", "por pessoa"
  badge: string | null; // selo de destaque, ex.: "Mais popular"
  features: string[]; // benefícios/regras, uma por linha
  active: boolean;
  sort_order: number;
  created_at: string;
}

export interface Customer {
  id: string;
  business_id: string;
  name: string;
  phone: string;
  email: string | null; // FASE 11: vinculado no 1º acesso ao portal
  created_at: string;
}

// --- FASE 3: mensalidades dos clientes do estabelecimento ---

export type MembershipStatus = "active" | "suspended" | "canceled";

/** Status ARMAZENADO do pagamento. "overdue" é derivado (ver lib/memberships). */
export type MembershipPaymentStatus =
  | "pending"
  | "paid"
  | "partial"
  | "canceled";

export type MembershipPaymentMethod =
  | "contanti"
  | "carta"
  | "bonifico"
  | "altro";

/** Modelo de plano de mensalidade criado pelo estabelecimento (6.1). */
export interface MembershipPlan {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  price_minor: number; // centavos
  currency: "EUR";
  period_months: number | null; // null = pacote avulso, sem renovação
  included_services: number | null; // null = ilimitado
  benefits: string[];
  usage_rules: string | null;
  default_duration_months: number | null; // null = contínuo até cancelar
  auto_renew: boolean;
  active: boolean;
  sort_order: number;
  created_at: string;
}

/** Contrato cliente ↔ plano. Preço/período são snapshot da contratação. */
export interface ClientMembership {
  id: string;
  business_id: string;
  customer_id: string;
  plan_id: string;
  price_minor: number; // snapshot
  period_months: number | null; // snapshot
  included_services: number | null; // snapshot
  auto_renew: boolean;
  started_at: string; // AAAA-MM-DD
  next_due_date: string | null; // AAAA-MM-DD
  ends_at: string | null; // AAAA-MM-DD, null = contínuo
  status: MembershipStatus;
  canceled_at: string | null;
  notes: string | null;
  recorded_by: string;
  created_at: string;
}

/** Cobrança/pagamento de uma mensalidade (6.4). */
export interface MembershipPayment {
  id: string;
  business_id: string;
  membership_id: string;
  due_date: string; // AAAA-MM-DD
  amount_due_minor: number;
  amount_paid_minor: number; // 0 enquanto pendente
  paid_at: string | null;
  method: MembershipPaymentMethod | null;
  transaction_ref: string | null;
  status: MembershipPaymentStatus;
  notes: string | null;
  recorded_by: string;
  created_at: string;
}

/** Consumo de benefício incluído no plano (6.7). */
export interface MembershipUsage {
  id: string;
  business_id: string;
  membership_id: string;
  appointment_id: string | null;
  used_at: string;
  note: string | null;
  recorded_by: string;
  created_at: string;
}

// --- FASE 9: Easy Rewards (cashback) ---

export interface CashbackConfig {
  business_id: string;
  enabled: boolean;
  percent: number; // 1–90
  min_spend_minor: number;
  validity_days: number | null; // null = não expira
  updated_at: string;
  created_at: string;
}

export interface CashbackCredit {
  id: string;
  business_id: string;
  customer_id: string;
  amount_minor: number;
  remaining_minor: number;
  source_appointment_id: string | null;
  earned_at: string;
  expires_at: string | null;
  created_at: string;
}

export interface CashbackRedemption {
  id: string;
  business_id: string;
  customer_id: string;
  amount_minor: number;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
}

// --- FASE 10: Clientes VIP ---

export type VipTier = "bronzo" | "argento" | "oro" | "diamante";

export interface VipConfig {
  business_id: string;
  enabled: boolean;
  metric: "spend" | "visits";
  window_days: number;
  threshold_argento: number;
  threshold_oro: number;
  threshold_diamante: number;
  benefit_bronzo: string | null;
  benefit_argento: string | null;
  benefit_oro: string | null;
  benefit_diamante: string | null;
  updated_at: string;
  created_at: string;
}

// --- FASE 10 parte 2: automações (radar para o dono) ---

export interface AutomationConfig {
  business_id: string;
  inactive_enabled: boolean;
  inactive_days: number;
  cashback_expiring_enabled: boolean;
  cashback_expiring_days: number;
  updated_at: string;
  created_at: string;
}

/** Histórico de comunicação de cobrança (6.5). */
export interface MembershipMessage {
  id: string;
  business_id: string;
  membership_id: string;
  channel: "whatsapp" | "manual";
  body: string;
  sent_at: string;
  recorded_by: string;
  created_at: string;
}

export interface Appointment {
  id: string;
  business_id: string;
  customer_id: string;
  customer_email: string | null; // e-mail só desta reserva (confirmação/lembrete)
  professional_id: string;
  service_id: string;
  starts_at: string; // UTC
  ends_at: string; // UTC
  status: AppointmentStatus;
  service_price_minor: number | null; // snapshot congelado na reserva (null = serviço sem preço)
  commission_percent: number | null; // snapshot ao concluir (null = sem comissão)
  notes: string | null;
  lang: "it" | "en";
  created_at: string;
}

export interface Payment {
  id: string;
  business_id: string;
  appointment_id: string;
  amount_minor: number;
  currency: "EUR";
  purpose: PaymentPurpose;
  method: PaymentMethod;
  status: PaymentStatus;
  paid_at: string | null;
  recorded_by: string; // user_id do membro que registrou
  created_at: string;
}

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled";

export interface Subscription {
  business_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: SubscriptionStatus;
  plan_tier: "pro" | "premium"; // FASE 8: o que é cobrado
  trial_ends_at: string;
  overdue_since: string | null;
  last_paid_at: string | null;
  /** Pausada na Stripe pela gratuidade do Indique e ganhe. */
  billing_paused_at: string | null;
  /** Cancelada pelo dono: acesso até o fim do período pago. */
  access_until: string | null;
  created_at: string;
  updated_at: string;
}

/** Indicação: um negócio indicado por outro via referral_code (indique e ganhe). */
export interface Referral {
  referred_business_id: string;
  referrer_business_id: string;
  created_at: string;
}

/** Perfil público: o ÚNICO shape que rotas públicas podem retornar sobre um negócio. */
export interface PublicBusinessProfile {
  slug: string;
  name: string;
  business_type: BusinessType;
  professional_label: string;
  logo_path: string | null;
  cover_path: string | null;
  cover_position: number;
  brand_primary: string;
  address: string | null;
  whatsapp: string | null;
  timezone: string;
  services: PublicService[];
  professionals: PublicProfessional[];
  products: PublicProduct[];
  plans: PublicPlan[];
}

export interface PublicService {
  id: string;
  name: string;
  description: string | null;
  price_minor: number | null;
  duration_minutes: number;
  image_path: string | null;
}

export interface PublicProfessional {
  id: string;
  display_name: string;
  image_path: string | null;
  slug: string | null;
}

export interface PublicProduct {
  id: string;
  name: string;
  description: string | null;
  price_minor: number;
  image_path: string | null;
}

export interface PublicPlan {
  id: string;
  name: string;
  description: string | null;
  price_minor: number | null;
  price_suffix: string | null;
  badge: string | null;
  features: string[];
}

/** Slot disponível retornado pela função de disponibilidade (sempre calculado no servidor). */
export interface AvailableSlot {
  professional_id: string;
  starts_at: string; // UTC
  ends_at: string; // UTC
}

/** Resultado da criação de reserva pública (confirmada na hora; pagamento no local). */
export interface BookingResult {
  appointment_id: string;
  status: "confirmed";
  starts_at: string;
  ends_at: string;
  service_price_minor: number | null;
  /** Token secreto para o cliente cancelar a própria reserva. */
  cancel_token: string;
}
