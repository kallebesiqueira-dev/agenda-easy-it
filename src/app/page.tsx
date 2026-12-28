/**
 * Landing pública do Agenda Easy.
 *
 * Toda a copy reflete o produto real: página pública /{slug}, agenda no
 * painel, confirmação e lembrete por e-mail, lembrete no WhatsApp com um toque,
 * financeiro, planos (PLANS) e teste grátis (TRIAL_DAYS).
 */
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { IconCheck, IconExternal, IconMail } from "@/components/icons";
import { GlassCard, Monogram, Phone, type Appt } from "@/components/landing/app-mock";
import { ClientPageDrag, FooterWordmark, NoticeRelay, ReminderDemo, AuroraBackground, ScreensRing, SlatsBackground } from "@/components/landing/bits";
import { BrandDemo } from "@/components/landing/brand-demo";
import { CaptureRef } from "@/components/landing/capture-ref";
import { HeroPhones } from "@/components/landing/hero-phones";
import { LandingNav } from "@/components/landing/landing-nav";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingMotion } from "@/components/landing/landing-motion";
import { SegmentDemo } from "@/components/landing/segment-demo";
import { SupportChat } from "@/components/support-chat";
import { PLANS, REFERRAL_GOAL, SEAT, TRIAL_DAYS } from "@/lib/billing";
import { formatEUR } from "@/lib/money";
import { COMPANY } from "@/lib/legal";
import { ManageCookies } from "@/components/cookie-consent";
import { LanguageSwitcher } from "@/components/language-switcher";
import "./landing.css";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return {
  title: tr("Agenda Easy · La tua agenda, finalmente semplice", "Agenda Easy · Your calendar, finally simple"),
};
}

const price = formatEUR(PLANS.pro.priceMinor);
const pricePremium = formatEUR(PLANS.premium.priceMinor);

const NAV = perLang((tr: Tr) => ([[tr("Funzioni", "Features"), "#funzioni"], [tr("Dentro l'app", "Inside the app"), "#dentro"], [tr("Come funziona", "How it works"), "#come-funziona"], [tr("Prezzo", "Price"), "#prezzo"], [tr("Domande", "FAQ"), "#domande"]]));
const MARQUEE_A = perLang((tr: Tr) => ([tr("Prenotazione online", "Online booking"), tr("Promemoria su WhatsApp", "WhatsApp reminders"), tr("Incassi", "Finances"), tr("Provvigione", "Commission"), tr("Abbonamenti", "Memberships"), tr("Clienti", "Clients"), "Cashback"]));
const MARQUEE_B = perLang((tr: Tr) => ([tr("Barbieri", "Barbershops"), tr("Parrucchieri", "Hair salons"), tr("Estetica", "Beauty"), tr("Manicure", "Nails"), tr("Studi", "Practices"), tr("Personal trainer", "Personal trainers"), tr("Palestre", "Studios")]));
const STATEMENT = perLang((tr: Tr): [string, boolean][] => ([
  [tr("Basta perdere clienti perché stavi lavorando e non hai visto il messaggio.", "Stop losing clients because you were working and missed the message."), false],
  [tr("Il cliente sceglie l'orario", "The client picks a time"), true],
  [tr("dal tuo link, l'agenda si organizza e il promemoria parte il giorno giusto.", "from your link, the calendar sorts itself out and the reminder goes out on the right day."), false],
  [tr("Tu pensi solo a lavorare.", "You just do your work."), true],
]));
const EXTRAS = perLang((tr: Tr) => ([
  tr("Sposta un appuntamento con un tocco", "Move an appointment with one tap"),
  tr("Ferie, festività e pause del giorno", "Time off, holidays and daily breaks"),
  tr("Un link personale per ogni professionista", "A personal link for each professional"),
  tr("Prodotti sulla pagina e controllo scorte", "Products on your page and stock control"),
]));
const CLIENT_CHIPS = perLang((tr: Tr) => ([tr("Ultima visita", "Last visit"), tr("Totale speso", "Total spent"), tr("Storico", "History"), tr("Abbonati", "Members"), tr("Chi non torna", "Who hasn't been back"), tr("Importa lista", "Import list")]));
const STEPS = perLang((tr: Tr) => ([
  { t: tr("Crea la tua pagina", "Build your page"), b: tr("Logo, colore, servizi e orari. Li inserisci una volta, in pochi minuti.", "Logo, colour, services and hours. You fill them in once, in a few minutes."), tag: tr("Una volta sola", "Just once"), bg: "#c6ff3d", fg: "#121014" },
  { t: tr("Condividi il link", "Share the link"), b: tr("Mettilo nella bio di Instagram e invialo su WhatsApp. Il cliente prenota senza creare un account.", "Put it in your Instagram bio and send it on WhatsApp. Clients book without creating an account."), tag: tr("Senza app", "No app needed"), bg: "#5a1fe0", fg: "#ffffff" },
  { t: tr("Lavora e tieni tutto sotto controllo", "Work and keep track"), b: tr("La prenotazione arriva già confermata. A fine mese gli incassi sono pronti.", "Bookings arrive already confirmed. At the end of the month your numbers are ready."), tag: tr("Avviso via e-mail", "E-mail alert"), bg: "#ff7a45", fg: "#121014" },
]));

const SEGMENTS = perLang((tr: Tr) => ([
  { name: tr("Barbieri", "Barbershops"), studio: "Barbiere Moderno", accent: "#7c3aed", service: tr("Taglio", "Haircut") },
  { name: tr("Saloni ed estetica", "Salons and beauty"), studio: "Beauty Lab", accent: "#e48aa6", service: tr("Piega", "Blow-dry") },
  { name: tr("Studi", "Practices"), studio: "Studio Ferretti", accent: "#2f6fe0", service: tr("Consulenza", "Consultation") },
  { name: tr("Personal trainer", "Personal trainers"), studio: "Move Club", accent: "#ff7f61", service: tr("Allenamento", "Training") },
]));
const APPTS = perLang((tr: Tr): Appt[] => ([
  { time: "09:30", end: "10:30", name: "Sara", service: "", price: "35,00 €", status: tr("Confermata", "Confirmed"), tone: "tint" },
  { time: "16:00", end: "17:00", name: "Giulia", service: "", price: "35,00 €", status: tr("Confermata", "Confirmed"), tone: "tint" },
  { time: "11:00", end: "13:00", name: "Luca", service: "", price: "70,00 €", status: tr("Confermata", "Confirmed"), tone: "tint" },
  { time: "14:30", end: "15:15", name: "Elena", service: "", price: "25,00 €", status: tr("Confermata", "Confirmed"), tone: "tint" },
]));

const PREMIUM = perLang((tr: Tr) => ([
  { t: tr("Cashback automatico", "Automatic cashback"), b: tr("Ogni appuntamento concluso diventa credito per far tornare il cliente. Decidi tu percentuale, minimo e validità.", "Every completed appointment becomes credit that brings the client back. You set the percentage, minimum and validity.") },
  { t: tr("Clienti VIP", "VIP clients"), b: tr("Bronzo, Argento, Oro e Diamante, per spesa o numero di visite. Il livello si calcola da solo.", "Bronze, Silver, Gold and Diamond, by spend or number of visits. The level is worked out for you.") },
  { t: tr("Chi non torna, ritorna", "Win back lost clients"), b: tr("Vedi chi ha smesso di venire e chi ha cashback in scadenza, con il messaggio pronto su WhatsApp.", "See who stopped coming and who has cashback expiring, with the WhatsApp message ready.") },
]));
const PRO_LIST = perLang((tr: Tr) => ([
  tr("Pagina di prenotazione con il tuo marchio", "Booking page with your brand"),
  tr("Prenotazioni, servizi, prodotti e team senza limiti", "Unlimited bookings, services, products and team"),
  tr("Abbonamenti dei tuoi clienti, con scadenze e ritardi", "Client memberships, with due dates and late payments"),
  tr("Incassi, report e provvigioni per professionista", "Finances, reports and commissions per professional"),
  tr("Promemoria via e-mail automatico e su WhatsApp con un tocco", "Automatic e-mail reminder, and WhatsApp with one tap"),
  tr(`Collaboratore con accesso proprio: +${formatEUR(SEAT.priceMinor)}/mese ciascuno`, `Team member with their own login: +${formatEUR(SEAT.priceMinor)}/month each`),
]));
const PREMIUM_LIST = perLang((tr: Tr) => ([tr("Tutto il Pro", "Everything in Pro"), tr("Collaboratori con accesso, inclusi", "Team member logins, included"), tr("Easy Rewards: cashback per i tuoi clienti", "Easy Rewards: cashback for your clients"), tr("Clienti VIP su quattro livelli", "VIP clients on four levels"), tr("Avvisi su chi non torna e sul cashback in scadenza", "Alerts on lost clients and expiring cashback")]));

const t = perLang((tr: Tr) => ({
  quotesK: tr("In pratica", "In practice"),
  quotesT: tr("Meno messaggi, più appuntamenti.", "Fewer messages, more bookings."),
  quotes: [
    { q: tr("I clienti prenotano la sera, quando il salone è chiuso. La mattina l'agenda è già piena.", "Clients book in the evening, when the salon is closed. In the morning the calendar is already full."), n: "Marta", r: tr("Parrucchiera, Torino", "Hairdresser, Turin") },
    { q: tr("Il promemoria ha tagliato i buchi del lunedì. Non devo più scrivere a una a una.", "The reminder cut Monday's gaps. I don't message people one by one anymore."), n: "Chiara", r: tr("Estetista, Bologna", "Beautician, Bologna") },
    { q: tr("Ho messo il link in bio e ho smesso di rispondere «che orari hai?» su WhatsApp.", "I put the link in my bio and stopped answering «what times do you have?» on WhatsApp."), n: "Davide", r: tr("Personal trainer, Roma", "Personal trainer, Rome") },
  ],
  faq: [
    { q: tr("Serve la carta per provare?", "Do I need a card to try it?"), a: tr(`No. Hai ${TRIAL_DAYS} giorni gratis con tutto il piano Pro, senza carta. La carta serve solo quando decidi di abbonarti.`, `No. You get ${TRIAL_DAYS} free days with everything in Pro, no card needed. You only add a card when you decide to subscribe.`) },
    { q: tr(`Cosa succede dopo i ${TRIAL_DAYS} giorni?`, `What happens after the ${TRIAL_DAYS} days?`), a: tr("Se ti sei abbonato, parte il primo addebito sulla tua carta. Se non lo hai fatto, non paghi nulla e l'accesso resta in pausa finché non ti abboni. I tuoi dati restano salvati.", "If you've subscribed, the first charge goes to your card. If you haven't, you pay nothing and access pauses until you subscribe. Your data stays saved.") },
    { q: tr("Il cliente deve scaricare un'app?", "Does the client need to download an app?"), a: tr("No. Apre il tuo link, sceglie servizio, professionista e orario, e la prenotazione è confermata.", "No. They open your link, choose the service, professional and time, and the booking is confirmed.") },
    { q: tr("Come funziona il promemoria su WhatsApp?", "How does the WhatsApp reminder work?"), a: tr("Il pannello mostra chi ha un appuntamento il giorno dopo. Tocchi un pulsante e il tuo WhatsApp si apre con il messaggio pronto: devi solo inviarlo. Il promemoria via e-mail parte da solo.", "The dashboard shows who has an appointment the next day. You tap a button and your WhatsApp opens with the message ready: you just send it. The e-mail reminder goes out by itself.") },
    { q: tr("Posso portare i clienti che ho già?", "Can I bring the clients I already have?"), a: tr("Sì. In Clienti tocca Importa e carica la tua lista con nome e telefono. Puoi anche esportarla quando vuoi.", "Yes. In Clients, tap Import and upload your list with names and phones. You can also export it whenever you like.") },
    { q: tr("Come si paga l'appuntamento?", "How are appointments paid?"), a: tr("Sul posto, direttamente a te. Agenda Easy non chiede acconti: gestisce solo l'agenda e il tuo abbonamento.", "On site, directly to you. Agenda Easy takes no deposits: it only handles the calendar and your subscription.") },
    { q: tr("Come funziona Porta un amico?", "How does Refer a friend work?"), a: tr(`Ogni attività ha il suo link. Quando ${REFERRAL_GOAL} amici diventano abbonati attivi, il tuo abbonamento è gratis, finché restano attivi.`, `Every business has its own link. When ${REFERRAL_GOAL} friends become active subscribers, your subscription is free for as long as they stay active.`) },
    { q: tr("Posso disdire?", "Can I cancel?"), a: tr("Sì, dall'app, in Il mio piano, senza penali. Non paghi altro e usi tutto fino alla fine del periodo già pagato.", "Yes, in the app, under My plan, with no penalty. You're not charged again and keep everything until the end of the period you've paid for.") },
  ],
}));

function Wordmark() {
  return (
    <span className="ld-logo">
      agenda<b>easy.</b>
    </span>
  );
}

function Btn({ href, children, tone = "lime" }: { href: string; children: ReactNode; tone?: "lime" | "ink" | "ghost" }) {
  const content = <>{children}{tone !== "ghost" && <i aria-hidden><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12 12 4M5.5 4H12v6.5" /></svg></i>}</>;
  return href.startsWith("#")
    ? <a href={href} className={`ld-btn is-${tone}`}>{content}</a>
    : <Link href={href} className={`ld-btn is-${tone}`}>{content}</Link>;
}

function Kicker({ n, children }: { n: string; children: ReactNode }) {
  return <p className="ld-kicker"><b>{n}</b>{children}</p>;
}

function Marquee({ items, className }: { items: string[]; className: string }) {
  return (
    <div className={`ld-marquee ${className}`}>
      <div>
        {[0, 1, 2, 3].map((k) => (
          <ul key={k} aria-hidden={k > 0}>{items.map((item) => <li key={item}>{item}<svg viewBox="0 0 24 24" aria-hidden><path d="M12 1.5l2.2 6.2 6-2.8-2.8 6L23.6 12l-6.2 1.1 2.8 6-6-2.8L12 22.5l-2.2-6.2-6 2.8 2.8-6L.4 12l6.2-1.1-2.8-6 6 2.8z" fill="currentColor" /></svg></li>)}</ul>
        ))}
      </div>
    </div>
  );
}

/** Cartão do mosaico: o de fora entra em 3D, o de dentro inclina com o mouse. */
function Card({ span, tone, tag, title, children, className = "" }: { span: string; tone: string; tag: string; title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={span} data-rise>
      <article className={`ld-card is-${tone} ${className}`} data-tilt>
        <span className="ld-tag">{tag}</span>
        <h3 className="ld-h3">{title}</h3>
        {children}
      </article>
    </div>
  );
}

function Check({ children }: { children: ReactNode }) {
  return <li><span><IconCheck size={13} /></span>{children}</li>;
}

async function BookingScene() {
  const tr = await getT();
  return (
    <div className="flex h-full flex-col">
      <div className="relative mx-3 h-24 rounded-[18px] bg-[linear-gradient(135deg,var(--tint-light),var(--tint-deep))]" />
      <div className="relative z-10 -mt-7 flex flex-col items-center px-3">
        <span className="rounded-[15px] bg-white p-[3px]"><Monogram letter="B" size={40} /></span>
        <p className="mt-1.5 text-[14px] font-bold tracking-[-0.02em]">Barbiere Moderno</p>
      </div>
      <GlassCard className="mx-3 mt-3 overflow-hidden">
        {[[tr("Taglio + barba", "Haircut + beard"), "1h", "28,00 €"], [tr("Taglio", "Haircut"), "40min", "20,00 €"], [tr("Barba", "Beard"), "30min", "12,00 €"]].map(([n, d, p], i) => (
          <div key={n} className={`flex items-center justify-between px-3 py-2.5 text-[12px] ${i ? "border-t border-[var(--separator)]" : "bg-[var(--tint-soft)]"}`}>
            <span className="font-semibold">{n} <span className="font-normal text-[var(--label-2)]">· {d}</span></span>
            <span className="text-[11px] font-semibold tabular-nums">{p}</span>
          </div>
        ))}
      </GlassCard>
      <div className="mx-3 mt-3 grid grid-cols-4 gap-1.5">
        {["10:00", "11:30", "14:00", "16:00"].map((s) => (
          <span key={s} className={`rounded-[10px] py-1.5 text-center text-[11px] font-semibold tabular-nums ${s === "16:00" ? "bg-tint text-[var(--on-tint)]" : "glass"}`}>{s}</span>
        ))}
      </div>
      <span className="bg-tint mx-3 mt-3 rounded-full py-2.5 text-center text-[13px] font-semibold text-[var(--on-tint)]">{tr("Prenota alle 16:00", "Book at 16:00")}</span>
    </div>
  );
}

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await getT();
  const params = await searchParams;
  const code = params.code;
  if (typeof code === "string" && code.length > 0) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === "string") query.set(key, value);
    }
    redirect(`/auth/callback?${query.toString()}`);
  }

  return (
    <div className="ld">
      <LandingMotion />

      <LandingHeader>
        <Link href="/" aria-label={tr("Agenda Easy, inizio", "Agenda Easy, home")}><Wordmark /></Link>
        <LandingNav items={NAV(tr)} />
        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitcher current={tr.lang} variant="bare" />
          <Link href="/login" className="ld-login">{tr("Accedi", "Sign in")}</Link>
          <Link href="/signup" className="ld-signup">{tr("Registrati", "Sign up")}</Link>
        </div>
      </LandingHeader>

      <main>
        {/* HERO */}
        <section className="ld-hero">
          <SlatsBackground />
          <div className="ld-wrap grid items-center gap-10 lg:grid-cols-[1fr_1.02fr] lg:gap-14">
            <div className="min-w-0 lg:order-2">
              <p className="ld-pill"><i />{TRIAL_DAYS} {tr("giorni gratis, senza carta", "days free, no card")}</p>
              <h1 className="ld-h1">{tr("La tua agenda,", "Your calendar,")} <span className="block">{tr("finalmente", "finally")}</span> <mark>{tr("semplice", "simple")}</mark></h1>
              <p className="ld-lead">{tr("Una pagina tutta tua, dove il cliente", "A page of your own, where clients")} <em>{tr("sceglie", "choose")}</em>, <em>{tr("prenota", "book")}</em> {tr("e", "and")} <em>{tr("torna", "come back")}</em>{tr(". Apri il pannello e la giornata è già organizzata.", ". Open the dashboard and your day is already organised.")}</p>
              <div className="ld-cta">
                <Btn href="/signup">{tr("Inizia gratis", "Start free")}</Btn>
                <Btn href="#come-funziona" tone="ghost">{tr("Come funziona", "How it works")}</Btn>
              </div>
              <ul className="ld-ticks">
                {[tr("Senza carta", "No card"), tr("Niente da scaricare", "Nothing to download"), tr("Disdici quando vuoi", "Cancel any time")].map((x) => <li key={x}><IconCheck size={15} />{x}</li>)}
              </ul>
            </div>
            <HeroPhones />
          </div>
        </section>

        <div className="ld-marquees" aria-label={tr("Funzioni e attività per cui è pensato", "Features and businesses it's made for")}>
          <Marquee items={MARQUEE_B(tr)} className="is-ink" />
          <Marquee items={MARQUEE_A(tr)} className="is-lime" />
        </div>

        {/* POR QUÊ */}
        <section className="ld-section">
          <div className="ld-wrap">
            <Kicker n="01">{tr("Perché", "Why")}</Kicker>
            <p className="ld-statement" data-words>
              {STATEMENT(tr).map(([text, em], i) => {
                const words = text.split(" ").map((w, j) => <span key={j}><span data-w>{w}</span> </span>);
                return em ? <em key={i}>{words}</em> : <span key={i}>{words}</span>;
              })}
            </p>
          </div>
        </section>

        {/* RECURSOS */}
        <section id="funzioni" className="ld-section pt-0!">
          <div className="ld-wrap">
            <Kicker n="02">{tr("Funzioni", "Features")}</Kicker>
            <h2 className="ld-h2">{tr("Tutto quello che", "Everything your")} <span className="sm:block">{tr("ti serve,", "front desk needs,")} <em>{tr("in un posto solo", "in one place")}</em></span></h2>
            <div className="ld-bento">
              <Card span="md:col-span-6 lg:col-span-6 lg:row-span-2" tone="ink" tag={tr("Agenda", "Calendar")} title={tr("Giorno, settimana e mese di tutto il team", "Day, week and month for the whole team")} className="is-tall">
                <p>{tr("Ogni professionista ha il suo colore. Sposta, concludi o inserisci un cliente senza cambiare schermata.", "Each professional has their own colour. Move, complete or squeeze in a client without leaving the screen.")}</p>
                <div className="ld-shot"><Image src={`/landing/${tr.lang}/settimana.webp`} alt={tr("Agenda della settimana con gli orari di ogni professionista", "Week calendar with each professional's times")} width={1600} height={1000} sizes="(max-width: 1023px) 130vw, 860px" data-tilt-in /></div>
              </Card>
              <Card span="md:col-span-6 lg:col-span-6" tone="lime" tag={tr("Pagina del cliente", "Client page")} title={tr("Un link, e il cliente prenota da solo", "One link, and clients book by themselves")} className="is-phone">
                <p>{tr("Servizi, piani e prodotti in schede. Funziona anche alle undici di sera, a negozio chiuso.", "Services, plans and products in tabs. It works at eleven at night too, with the shop closed.")}</p>
                <div className="ld-hand"><Image src={`/landing/${tr.lang}/pagina.webp`} alt={tr("Pagina di prenotazione sul telefono", "Booking page on a phone")} width={585} height={1200} sizes="260px" /></div>
              </Card>
              <Card span="md:col-span-3 lg:col-span-3" tone="white" tag="WhatsApp" title={tr("Promemoria con un tocco", "One-tap reminder")}>
                <ReminderDemo />
              </Card>
              <Card span="md:col-span-3 lg:col-span-3" tone="violet" tag={tr("Abbonamenti", "Memberships")} title={tr("Sai chi è in regola", "Know who's up to date")}>
                <ul className="ld-status">
                  <li><b>Marco Rossi</b><span>{tr("In regola", "Up to date")}</span></li>
                  <li className="is-on"><b>Anna Conti</b><span>{tr("Scade venerdì", "Due Friday")}</span></li>
                  <li><b>Paolo Greco</b><span>{tr("In ritardo", "Overdue")}</span></li>
                </ul>
                <p className="mt-auto! pt-6">{tr("Vendi piani ai tuoi clienti e segui ogni rata.", "Sell plans to your clients and follow every payment.")}</p>
              </Card>
              <Card span="md:col-span-3 lg:col-span-3" tone="orange" tag="Team" title={tr("Provvigioni calcolate da sole", "Commissions worked out for you")}>
                <ul className="ld-team">
                  {[["M", "Matteo", "40%"], ["D", "Davide", "35%"], ["S", "Simone", "45%"]].map(([l, n, p]) => <li key={n}><span>{l}</span><b>{n}</b><strong>{p}</strong></li>)}
                </ul>
                <p className="mt-auto! pt-6">{tr("Ognuno con il suo turno, il suo accesso e il suo link.", "Everyone with their own shift, login and link.")}</p>
              </Card>
              <Card span="md:col-span-6 lg:col-span-6 max-lg:order-last" tone="ink" tag={tr("Incassi", "Finances")} title={tr("Il mese in un colpo d'occhio", "Your month at a glance")} className="is-chart">
                <p>{tr("Servizi, prodotti e abbonamenti sommati, con il confronto con il periodo precedente.", "Services, products and memberships added up, compared with the previous period.")}</p>
                <div className="ld-bars" aria-hidden>{[34, 52, 42, 66, 58, 82, 70, 100].map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}</div>
              </Card>
              <Card span="md:col-span-3 lg:col-span-3" tone="white" tag={tr("Orari", "Hours")} title={tr("Ferie segnate, agenda chiusa", "Day off set, calendar closed")} className="is-obj">
                <p>{tr("Festività, ferie e pause bloccano subito gli orari.", "Holidays, vacations and breaks block the times right away.")}</p>
                <Image src="/landing/3d-clock.webp" alt="" width={337} height={370} sizes="190px" data-float />
              </Card>
              <Card span="md:col-span-6 lg:col-span-6" tone="violet" tag={tr("Avvisi", "Alerts")} title={tr("Una prenotazione, tre avvisi", "One booking, three messages")}>
                <NoticeRelay />
              </Card>
              <Card span="md:col-span-6 lg:col-span-6" tone="sand" tag={tr("Clienti", "Clients")} title={tr("La tua lista clienti, in ordine", "Your client list, in order")}>
                <p>{tr("Ogni persona ha la sua scheda: quando è venuta, cosa ha fatto, quanto ha speso e se è in regola con l'abbonamento. Usi già un'altra agenda o un foglio di calcolo? Porta la tua lista e riparti da lì.", "Everyone has their own record: when they came, what they had, how much they spent and whether their membership is up to date. Already using another calendar or spreadsheet? Bring your list and pick up where you left off.")}</p>
                <h4>{tr("E ogni giorno", "And day to day")}</h4>
                <ul className="ld-list">{EXTRAS(tr).map((x) => <li key={x}><IconCheck size={15} />{x}</li>)}</ul>
                <ul className="ld-chips">{CLIENT_CHIPS(tr).map((c) => <li key={c}>{c}</li>)}</ul>
              </Card>
            </div>
          </div>
        </section>

        {/* POR DENTRO */}
        <section id="dentro" className="ld-panel is-ink is-aurora">
          <AuroraBackground />
          <div className="ld-wrap text-center">
            <Kicker n="03">{tr("Dentro l'app", "Inside the app")}</Kicker>
            <h2 className="ld-h2">{tr("Gira e guarda", "Spin and see")} <em>{tr("il pannello", "the dashboard")}</em></h2>
            <p className="ld-body mx-auto mt-5 max-w-lg text-balance text-white/70">{tr("Schermate vere dell'app, con dati di esempio. Trascina per girare.", "Real screens from the app, with sample data. Drag to spin.")}</p>
          </div>
          <ScreensRing />
        </section>

        {/* PÁGINA DO CLIENTE */}
        <section className="ld-section">
          <div className="ld-wrap">
            <Kicker n="04">{tr("Pagina del cliente", "Client page")}</Kicker>
            <h2 className="ld-h2 mb-10 sm:mb-14">{tr("Fa clic,", "They tap,")} <em>{tr("e si apre", "and it opens")}</em></h2>
            <ClientPageDrag />
          </div>
        </section>

        {/* COMO FUNCIONA */}
        <section id="come-funziona" className="ld-section pt-0!">
          <div className="ld-wrap">
            <div className="flex items-end justify-between gap-8">
              <div>
                <Kicker n="05">{tr("Come funziona", "How it works")}</Kicker>
                <h2 className="ld-h2">{tr("Tre passi,", "Three steps,")} <span className="block">{tr("e", "and")} <em>{tr("sei online", "you're live")}</em></span></h2>
              </div>
              <svg viewBox="0 0 140 130" className="hidden w-36 shrink-0 text-[#5a1fe0] md:block" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 14c34-14 62 6 52 34-7 20-38 16-32-4 8-26 82-12 86 70M96 98l18 20 17-21" /></svg>
            </div>
            <ol className="ld-steps">
              {STEPS(tr).map((s, i) => (
                <li key={s.t} data-rise>
                  <div data-tilt>
                    <span className="ld-num" style={{ background: s.bg, color: s.fg }}>0{i + 1}</span>
                    <span className="ld-step-tag">{s.tag}</span>
                    <h3 className="ld-h3">{s.t}</h3>
                    <p>{s.b}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* PARA QUEM É */}
        <section id="per-chi" className="ld-section pt-0!">
          <div className="ld-wrap">
            <Kicker n="06">{tr("Per chi è", "Who it's for")}</Kicker>
            <h2 className="ld-h2">{tr("Per chi lavora", "For those who work")} <span className="block">{tr("su", "by")} <em>{tr("appuntamento", "appointment")}</em></span></h2>
          </div>
          <div className="ld-segments">
            {SEGMENTS(tr).map((s, i) => (
              <div key={s.name} className="accent-scope ld-segment" style={{ "--accent": s.accent } as CSSProperties}>
                <h3 className="ld-h3"><i />{s.name}</h3>
                <div className="ld-segment-screen">
                  <p><Monogram letter={s.studio.charAt(0)} />{s.studio}</p>
                  <SegmentDemo delay={i * 850} cta={tr("Prenota alle 16:00", "Book at 16:00")} pending={tr("In attesa", "Pending")} appts={APPTS(tr).map((a) => ({ ...a, service: s.service }))} />
                </div>
              </div>
            ))}
          </div>
          <div className="ld-wrap">
            <div className="ld-brand" data-reveal><BrandDemo><Phone><BookingScene /></Phone></BrandDemo></div>
          </div>
        </section>

        {/* PREMIUM */}
        <section className="ld-panel is-lime">
          <div className="ld-wrap grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
            <div className="relative">
              <Kicker n="07">{tr("Solo nel Premium", "Premium only")}</Kicker>
              <h2 className="ld-h2">{tr("Fai tornare", "Bring your clients")} <em>{tr("i clienti", "back")}</em></h2>
              <p className="ld-body mt-5 max-w-md">{tr("Cashback e livelli VIP che lavorano da soli, sull'agenda che usi già.", "Cashback and VIP levels that run by themselves, on the calendar you already use.")}</p>
              <Image src="/landing/3d-coin.webp" alt="" width={353} height={307} sizes="300px" className="ld-coin" data-float />
            </div>
            <div className="grid gap-4">
              {PREMIUM(tr).map((c, i) => (
                <div key={c.t} data-rise><div className="ld-premium" data-tilt><b>{i + 1}</b><div><h3 className="ld-h3">{c.t}</h3><p>{c.b}</p></div></div></div>
              ))}
            </div>
          </div>
        </section>

        {/* PREÇO */}
        <section id="prezzo" className="ld-panel is-violet">
          <div className="ld-wrap">
            <div className="text-center">
              <Kicker n="08">{tr("Prezzo", "Price")}</Kicker>
              <h2 className="ld-h2">{tr("Due piani,", "Two plans,")} <em className="block">{TRIAL_DAYS} {tr("giorni gratis", "days free")}</em></h2>
            </div>
            <div className="ld-prices">
              {[
                { name: PLANS.pro.name, note: tr("Tutto per prenotare, lavorare e incassare.", "Everything to book, work and get paid."), value: price, list: PRO_LIST(tr), tone: "is-white" },
                { name: PLANS.premium.name, note: tr("Tutto il Pro, più la fidelizzazione.", "Everything in Pro, plus loyalty."), value: pricePremium, list: PREMIUM_LIST(tr), tone: "is-lime" },
              ].map((p) => (
                <div key={p.name} data-rise>
                  <article className={`ld-price ${p.tone}`} data-tilt>
                    <h3>{p.name}{p.tone === "is-lime" && <span>{tr("Fidelizzazione", "Loyalty")}</span>}</h3>
                    <p>{p.note}</p>
                    <p className="ld-value"><strong>{p.value}</strong>{tr("/mese", "/month")}</p>
                    <ul>{p.list.map((x) => <Check key={x}>{x}</Check>)}</ul>
                    <Btn href="/signup" tone="ink">{tr("Prova gratis", "Try free")}</Btn>
                  </article>
                </div>
              ))}
            </div>
            <div className="ld-referral" data-reveal>
              <Image src="/landing/3d-check.webp" alt="" width={292} height={303} sizes="90px" />
              <div><h3 className="ld-h3">{tr("Porta un amico", "Refer a friend")}</h3><p>{tr("Condividi il tuo link. Con", "Share your link. With")} {REFERRAL_GOAL} {tr("amici attivi, il tuo abbonamento è gratis finché restano.", "active referrals, your subscription is free for as long as they stay.")}</p></div>
            </div>
          </div>
        </section>

        {/* DEPOIMENTOS */}
        <section className="ld-section">
          <div className="ld-wrap">
            <Kicker n="09">{t(tr).quotesK}</Kicker>
            <h2 className="ld-h2">{tr("Meno messaggi,", "Fewer messages,")} <em className="sm:block">{tr("più prenotazioni.", "more bookings.")}</em></h2>
            <div className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-3">
              {t(tr).quotes.map((item) => (
                <div key={item.n} data-rise>
                  <figure className="ld-quote" data-tilt>
                    <blockquote>“{item.q}”</blockquote>
                    <figcaption><span aria-hidden>{item.n.charAt(0)}</span><p><b>{item.n}</b>{item.r}</p></figcaption>
                  </figure>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* DÚVIDAS */}
        <section id="domande" className="ld-section pt-0!">
          <div className="ld-wrap grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:gap-16">
            <div>
              <Kicker n="10">{tr("Domande", "FAQ")}</Kicker>
              <h2 className="ld-h2 text-[clamp(40px,5vw,72px)]!">{tr("Prima di", "Before you")} <em>{tr("iniziare", "start")}</em></h2>
              <p className="ld-body mt-5">{tr("Non trovi la risposta? Scrivi a", "Can't find the answer? Write to")} <a href={`mailto:${COMPANY.email}`} className="block w-fit font-semibold underline underline-offset-4">{COMPANY.email}</a></p>
              <Image src="/landing/3d-bell.webp" alt="" width={393} height={385} sizes="220px" className="mt-14 hidden w-52 lg:block" data-float />
            </div>
            <div className="ld-faq">
              {t(tr).faq.map((item, i) => (
                <details key={item.q} name="domande" open={i === 0}>
                  <summary>{item.q}<span aria-hidden /></summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CHAMADA FINAL */}
        <section className="ld-final">
          <Image src="/landing/3d-calendar.webp" alt="" width={378} height={420} sizes="260px" className="ld-final-obj is-a" data-float />
          <Image src="/landing/3d-bell.webp" alt="" width={393} height={385} sizes="260px" className="ld-final-obj is-b" data-float />
          <div className="ld-wrap">
            <h2 className="ld-h2">{tr("Mentre tu lavori,", "While you work,")} <em>{tr("la tua pagina prenota", "your page takes bookings")}</em></h2>
            <p className="ld-body mx-auto mt-6 max-w-md text-balance text-white/85">{TRIAL_DAYS} {tr("giorni gratis. Poi", "days free. Then")} {price} {tr("al mese. Disdici quando vuoi.", "per month. Cancel any time.")}</p>
            <div className="mt-9 flex justify-center"><Btn href="/signup">{tr("Crea la mia pagina", "Create my page")}</Btn></div>
          </div>
        </section>
      </main>

      <footer className="ld-footer">
        <AuroraBackground />
        <div className="ld-wrap">
          <div className="flex flex-col justify-between gap-8 md:flex-row">
            <div>
              <Wordmark />
              <p className="mt-4 max-w-xs text-[15px] text-white/60">{tr("Prenotazioni online per chi lavora su appuntamento.", "Online bookings for appointment-based work.")}</p>
              <a href={`mailto:${COMPANY.email}`} className="mt-4 inline-flex items-center gap-2 text-[15px] font-semibold text-[#c6ff3d]"><IconMail size={17} />{COMPANY.email}</a>
            </div>
            <nav aria-label={tr("Piè di pagina", "Footer")}><a href="#prezzo">{tr("Prezzo", "Price")}</a><Link href="/termini">{tr("Termini", "Terms")}</Link><Link href="/privacy">Privacy</Link><Link href="/cookie">Cookie</Link><ManageCookies label={tr("Gestisci cookie", "Cookie settings")} /><Link href="/login">{tr("Accedi", "Sign in")}</Link></nav>
          </div>
          <div className="ld-legal">
            <p>© {new Date().getFullYear()} Agenda Easy</p>
            <p>{tr("Sviluppato da", "Built by")} <a href="https://github.com/kallebesiqueira-dev" target="_blank" rel="noopener noreferrer">Kallebe Gallo<IconExternal size={13} /></a> · <a href={COMPANY.site} target="_blank" rel="noopener noreferrer">{COMPANY.name}<IconExternal size={13} /></a></p>
          </div>
        </div>
        <FooterWordmark />
      </footer>

      <SupportChat />
      <CaptureRef />
    </div>
  );
}
