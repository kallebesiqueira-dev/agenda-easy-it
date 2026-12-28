/**
 * GET /api/cron/reminders — promemoria ai clienti e avvisi al titolare (Resend).
 *
 * A ogni esecuzione (ogni ora, da GitHub Actions), tutto idempotente:
 *  1. Promemoria ~24h prima (`reminded_at`).
 *  2. Promemoria "a breve" ~2h prima (`reminded_2h_at`).
 *  3. Win-back: chi non torna da ~15 giorni (`winback_sent_at`).
 *
 * Solo dal cron GIORNALIERO di Vercel, perché confrontano la data di oggi e
 * ogni ora manderebbero doppioni:
 *  4. Rate degli abbonamenti che scadono oggi, al titolare.
 *  5. La prova finisce domani / è finita ieri, al titolare.
 *  6. Pause di "Porta un amico" che il webhook non ha concluso.
 *
 * Protezione: header Authorization: Bearer CRON_SECRET (senza secret, nessuno esegue).
 */

import { TRIAL_DAYS } from "@/lib/billing";
import { syncAllReferralBilling } from "@/lib/billing/stripe";
import { formatDateTimeInTz, shiftDateISO, todayInTz } from "@/lib/dates";
import { normalizeLang, trFor, type Lang } from "@/lib/i18n";
import { formatEUR } from "@/lib/money";
import { emailLayout, escapeHtml, getOwnerEmail, sendEmail } from "@/lib/notifications";
import { whatsappUrl } from "@/lib/phone";
import { SITE_URL } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createSupabaseAdminClient>;

const H = 60 * 60 * 1000;
const TZ = "Europe/Rome";

interface ApptRec {
  id: string;
  starts_at: string;
  cancel_token: string;
  customer_email: string | null;
  lang: Lang | null;
  customer: { name: string } | null;
  service: { name: string } | null;
  business: { name: string; timezone: string; address: string | null; whatsapp: string | null } | null;
}

/** Promemoria (24h o 2h): stessa struttura, testo diverso. */
async function sendReminders(supabase: Admin, variant: "24h" | "2h", fromMs: number, toMs: number): Promise<number> {
  const col = variant === "24h" ? "reminded_at" : "reminded_2h_at";
  const { data, error } = await supabase
    .from("appointments")
    .select(
      `id, starts_at, cancel_token, customer_email, lang,
       customer:customers(name), service:services(name),
       business:businesses(name, timezone, address, whatsapp)`
    )
    .eq("status", "confirmed")
    .is(col, null)
    .gte("starts_at", new Date(fromMs).toISOString())
    .lt("starts_at", new Date(toMs).toISOString());
  if (error) {
    console.error(`cron ${variant} query error`, error.code);
    return 0;
  }

  let sent = 0;
  for (const row of (data ?? []) as unknown as ApptRec[]) {
    if (!row.customer_email || !row.business) continue;
    // Segna PRIMA di inviare: meglio perdere un promemoria che mandarne due.
    const { data: claimed } = await supabase
      .from("appointments").update({ [col]: new Date().toISOString() }).eq("id", row.id).is(col, null).select("id");
    if (!claimed?.length) continue;

    const tr = trFor(normalizeLang(row.lang));
    const soon = variant === "2h";
    const when = formatDateTimeInTz(row.starts_at, row.business.timezone, tr.lang);
    const cancelUrl = `${SITE_URL}/annulla/${encodeURIComponent(row.id)}?t=${encodeURIComponent(row.cancel_token)}`;
    const wa = row.business.whatsapp ? whatsappUrl(row.business.whatsapp) : null;
    const service = row.service?.name ?? tr("il tuo appuntamento", "your appointment");
    const who = row.customer?.name ?? "";

    await sendEmail({
      to: row.customer_email,
      subject: `${soon ? tr("A breve", "Soon") : tr("Promemoria", "Reminder")}: ${service} — ${row.business.name}`,
      html: emailLayout(
        soon
          ? tr(`Ciao ${who}! Il tuo appuntamento è tra poche ore`, `Hi ${who}! Your appointment is in a couple of hours`)
          : tr(`Ciao ${who}! Il tuo appuntamento si avvicina`, `Hi ${who}! Your appointment is coming up`),
        [
          { raw: tr(`<strong>${escapeHtml(service)}</strong> da <strong>${escapeHtml(row.business.name)}</strong>: <strong>${when}</strong>.`, `<strong>${escapeHtml(service)}</strong> at <strong>${escapeHtml(row.business.name)}</strong>: <strong>${when}</strong>.`) },
          ...(row.business.address ? [`${tr("Indirizzo", "Address")}: ${row.business.address}`] : []),
          ...(wa ? [{ raw: tr(`Domande? <a href="${wa}">Scrivici su WhatsApp</a>.`, `Questions? <a href="${wa}">Message us on WhatsApp</a>.`) }] : []),
          { raw: tr(`Un imprevisto? <a href="${cancelUrl}">Annulla da qui</a> (fino a 2 ore prima).`, `Change of plans? <a href="${cancelUrl}">Cancel here</a> (up to 2 hours before).`) },
        ],
        tr.lang
      ),
    });
    sent++;
  }
  return sent;
}

interface WinbackRow {
  id: string;
  name: string;
  email: string;
  business_name: string;
  whatsapp: string | null;
  slug: string;
  lang: Lang | null;
}

/** "Ci manchi, prenotiamo?" a chi non torna da ~15 giorni. */
async function sendWinback(supabase: Admin): Promise<number> {
  const { data, error } = await supabase.rpc("customers_for_winback", { p_gap_days: 15, p_max_days: 45 });
  if (error) {
    console.error("cron winback query error", error.code);
    return 0;
  }
  let sent = 0;
  for (const c of (data ?? []) as WinbackRow[]) {
    if (!c.email) continue;
    await supabase.from("customers").update({ winback_sent_at: new Date().toISOString() }).eq("id", c.id);

    const tr = trFor(normalizeLang(c.lang));
    const wa = c.whatsapp ? whatsappUrl(c.whatsapp) : null;
    const bookUrl = `${SITE_URL}/${c.slug}`;
    const biz = escapeHtml(c.business_name);
    await sendEmail({
      to: c.email,
      subject: tr(`Ci manchi! Prenota quando vuoi — ${c.business_name}`, `We miss you! Book when you like — ${c.business_name}`),
      html: emailLayout(
        tr(`Ciao ${c.name}, è passato un po' 💜`, `Hi ${c.name}, it's been a while 💜`),
        [
          { raw: tr(`Non ti vediamo da un po' da <strong>${biz}</strong>: ci manchi!`, `We haven't seen you at <strong>${biz}</strong> for a while: we miss you!`) },
          { raw: `${tr("Prenota il prossimo appuntamento quando vuoi:", "Book your next appointment whenever you like:")} <a href="${bookUrl}">${bookUrl}</a>` },
          ...(wa ? [{ raw: tr(`Oppure scrivici su <a href="${wa}">WhatsApp</a>.`, `Or message us on <a href="${wa}">WhatsApp</a>.`) }] : []),
        ],
        tr.lang
      ),
    });
    sent++;
  }
  return sent;
}

interface TrialSub {
  status: string;
  trial_ends_at: string;
  stripe_subscription_id: string | null;
}

/** Avvisa il titolare che la prova finisce domani o è finita ieri. */
async function sendTrialNotices(supabase: Admin): Promise<number> {
  const today = todayInTz(TZ);
  const { data, error } = await supabase
    .from("businesses")
    .select("id, name, created_at, subscription:subscriptions(status, trial_ends_at, stripe_subscription_id)")
    .eq("comped", false)
    .eq("referral_comped", false);
  if (error) {
    console.error("cron trial notices query error", error.code);
    return 0;
  }

  let sent = 0;
  for (const b of (data ?? []) as unknown as {
    id: string; name: string; created_at: string; subscription: TrialSub | TrialSub[] | null;
  }[]) {
    const sub = Array.isArray(b.subscription) ? b.subscription[0] : b.subscription;
    if (sub && (sub.status !== "trialing" || sub.stripe_subscription_id)) continue;

    const endsAt = sub ? new Date(sub.trial_ends_at) : new Date(new Date(b.created_at).getTime() + TRIAL_DAYS * 24 * H);
    const endDay = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(endsAt);
    const ending = endDay === shiftDateISO(today, 1);
    if (!ending && endDay !== shiftDateISO(today, -1)) continue;

    const to = await getOwnerEmail(b.id);
    if (!to) continue;
    await sendEmail({
      to,
      subject: `La tua prova di Agenda Easy ${ending ? "finisce domani" : "è finita"} — ${b.name}`,
      html: emailLayout(ending ? "La prova gratuita finisce domani" : "La prova gratuita è finita", [
        ending
          ? "Per continuare a ricevere prenotazioni sulla tua pagina, scegli un piano entro domani."
          : "La tua pagina è offline e i clienti non possono prenotare. I tuoi dati restano salvati: per tornare basta abbonarsi.",
        { raw: `<a href="${SITE_URL}/app/billing">Scegli il mio piano</a>` },
      ]),
    });
    sent++;
  }
  return sent;
}

interface DuePayment {
  due_date: string;
  amount_due_minor: number;
  business_id: string;
  business: { name: string; timezone: string } | null;
  membership: { status: string; customer: { name: string } | null; plan: { name: string } | null } | null;
}

/** Rate che scadono oggi (nel fuso di ogni attività): avvisa il TITOLARE, non il cliente. */
async function sendMembershipDigests(supabase: Admin): Promise<number> {
  const today = todayInTz(TZ);
  const { data, error } = await supabase
    .from("membership_payments")
    .select(
      `due_date, amount_due_minor, business_id,
       business:businesses(name, timezone),
       membership:client_memberships(status, customer:customers(name), plan:membership_plans(name))`
    )
    .eq("status", "pending")
    .gte("due_date", shiftDateISO(today, -1))
    .lte("due_date", shiftDateISO(today, 1));
  if (error) {
    console.error("cron membership digest query error", error.code);
    return 0;
  }

  const byBusiness = new Map<string, DuePayment[]>();
  for (const p of (data ?? []) as unknown as DuePayment[]) {
    if (!p.business || p.membership?.status !== "active") continue;
    if (p.due_date !== todayInTz(p.business.timezone)) continue;
    byBusiness.set(p.business_id, [...(byBusiness.get(p.business_id) ?? []), p]);
  }

  let sent = 0;
  for (const [businessId, items] of byBusiness) {
    const to = await getOwnerEmail(businessId);
    if (!to) continue;
    const total = formatEUR(items.reduce((s, p) => s + p.amount_due_minor, 0));
    const one = items.length === 1;
    await sendEmail({
      to,
      subject: `${one ? "1 abbonamento scade" : `${items.length} abbonamenti scadono`} oggi — ${items[0].business!.name}`,
      html: emailLayout("Rate degli abbonamenti che scadono oggi", [
        { raw: `${one ? "Oggi scade <strong>1</strong> rata" : `Oggi scadono <strong>${items.length}</strong> rate`}, per un totale di <strong>${escapeHtml(total)}</strong>:` },
        ...items.map((p) => `${p.membership?.customer?.name ?? "Cliente"} — ${p.membership?.plan?.name ?? "piano"} · ${formatEUR(p.amount_due_minor)}`),
        { raw: `<a href="${SITE_URL}/app/abbonamenti">Apri gli abbonamenti</a> per registrare i pagamenti o sollecitare su WhatsApp.` },
      ]),
    });
    sent++;
  }
  return sent;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = createSupabaseAdminClient();
  const now = Date.now();
  const reminders24h = await sendReminders(supabase, "24h", now + 22 * H, now + 26 * H);
  const reminders2h = await sendReminders(supabase, "2h", now + 1 * H, now + 3 * H);
  const winback = await sendWinback(supabase);

  const daily = request.headers.get("user-agent")?.startsWith("vercel-cron");
  if (!daily) return Response.json({ reminders24h, reminders2h, winback });

  return Response.json({
    reminders24h,
    reminders2h,
    winback,
    membershipDigests: await sendMembershipDigests(supabase),
    trialNotices: await sendTrialNotices(supabase),
    referralBilling: await syncAllReferralBilling(),
  });
}
