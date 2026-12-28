"use client";

/** Componentes do React Bits com o conteúdo do Agenda Easy. */

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IconBolt, IconCalendar, IconCheck, IconMail } from "@/components/icons";
import type { LiquidItem } from "@/components/reactbits/LiquidDrag";
import type { RingItem } from "@/components/reactbits/CircularCarousel";
import { WhenVisible } from "./when-visible";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

const MicroSlats = dynamic(() => import("@/components/reactbits/MicroSlats"), { ssr: false });
const SoftAurora = dynamic(() => import("@/components/reactbits/SoftAurora"), { ssr: false });
const CircularCarousel = dynamic(() => import("@/components/reactbits/CircularCarousel"), { ssr: false });
const LiquidDrag = dynamic(() => import("@/components/reactbits/LiquidDrag"), { ssr: false });
const TechText = dynamic(() => import("@/components/reactbits/TechText"), { ssr: false });
const FoldSend = dynamic(() => import("@/components/reactbits/FoldSend"), { ssr: false, loading: () => <span className="block h-[50px]" /> });
const AgentRelay = dynamic(() => import("@/components/reactbits/AgentRelay"), { ssr: false, loading: () => <span className="block h-[196px]" /> });

function useMedia(query: string) {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

function hasWebGL2() {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

/** Fundo roxo do hero. Sem WebGL, fica só o violeta. */
function Slats() {
  const [ok] = useState(hasWebGL2);
  if (!ok) return null;
  return <MicroSlats preset="swell" color="#a855f7" glintColor="#ffffff" backgroundColor="#2a0a78" slatWidth={10} slatHeight={25} gap={3} roundness={0.75} cursorSize={40} cursorStrength={1} />;
}

export function SlatsBackground() {
  return <WhenVisible className="ld-slats"><Slats /></WhenVisible>;
}

/** Aurora roxa bem discreta atrás das telas. Sem WebGL, fica o brilho do CSS. */
function Aurora() {
  const [ok] = useState(hasWebGL2);
  if (!ok) return null;
  return <SoftAurora color1="#b79bff" color2="#5a1fe0" spectrum={0} speed={0.35} scale={1.1} brightness={0.9} noiseFrequency={2} bandHeight={0.5} bandSpread={0.8} tilt={-8} enableMouseInteraction={false} clickPulse={false} intro={false} />;
}

export function AuroraBackground() {
  return <WhenVisible className="ld-aurora"><Aurora /></WhenVisible>;
}

const SCREENS = perLang((tr: Tr): RingItem[] => ([
  { src: `/landing/${tr.lang}/agenda.webp`, alt: tr("Schermata dell'agenda settimanale", "Week calendar screen"), title: tr("Agenda", "Calendar"), subtitle: tr("Giorno, settimana e mese di tutto il team", "Day, week and month for the whole team") },
  { src: `/landing/${tr.lang}/incassi.webp`, alt: tr("Schermata degli incassi con flusso di cassa", "Finances screen with revenue and cash flow"), title: tr("Incassi", "Finances"), subtitle: tr("Quanto è entrato e da dove", "What came in and from where") },
  { src: `/landing/${tr.lang}/clienti.webp`, alt: tr("Schermata con la lista clienti", "Client list screen"), title: tr("Clienti", "Clients"), subtitle: tr("Ultima visita, totale speso e storico", "Last visit, total spent and history") },
  { src: `/landing/${tr.lang}/abbonamenti.webp`, alt: tr("Schermata degli abbonamenti dei clienti", "Client memberships screen"), title: tr("Abbonamenti", "Memberships"), subtitle: tr("Chi è in regola e chi è in ritardo", "Who's up to date and who's late") },
  { src: `/landing/${tr.lang}/team.webp`, alt: tr("Schermata del team con turni e provvigioni", "Team screen with shifts and commissions"), title: "Team", subtitle: tr("Turni, accesso e provvigione di ognuno", "Everyone's shifts, login and commission") },
  { src: `/landing/${tr.lang}/servizi.webp`, alt: tr("Schermata del catalogo servizi", "Service catalogue screen"), title: tr("Servizi", "Services"), subtitle: tr("Prezzo e durata come vuoi tu", "Price and duration your way") },
  { src: `/landing/${tr.lang}/rewards.webp`, alt: tr("Schermata di Easy Rewards con il cashback", "Easy Rewards screen with cashback"), title: "Easy Rewards", subtitle: tr("Cashback e clienti VIP, nel Premium", "Cashback and VIP clients, in Premium") },
  { src: `/landing/${tr.lang}/piani.webp`, alt: tr("Schermata di piani e promozioni", "Plans and promotions screen"), title: tr("Piani e promozioni", "Plans and promotions"), subtitle: tr("La vetrina della tua pagina", "Your page's shop window") },
]));

export function ScreensRing() {
  const tr = useT();
  const small = useMedia("(max-width: 767px)");
  return (
    <WhenVisible className="ld-ring">
      <CircularCarousel
        key={small ? "s" : "l"}
        items={SCREENS(tr)}
        preset="cylinder"
        intro="assemble"
        cardWidth={small ? 200 : 280}
        aspectRatio={585 / 1000}
        gap={small ? 26 : 70}
        cornerRadius={24}
        parallax={0}
        stretch={0}
        speed={12}
        fadeColor="#121014"
        captions
      />
    </WhenVisible>
  );
}

const PAGE_TABS = perLang((tr: Tr): LiquidItem[] => ([
  { title: tr("SERVIZI", "SERVICES"), image: `/landing/${tr.lang}/pagina-servizi.webp`, background: "#7c4dff", color: "#ffffff", alt: tr("Pagina del cliente, scheda Servizi", "Client page, Services tab") },
  { title: tr("PIANI", "PLANS"), image: `/landing/${tr.lang}/pagina-piani.webp`, background: "#c6ff3d", color: "#121014", alt: tr("Pagina del cliente, scheda Piani", "Client page, Plans tab") },
  { title: tr("PRODOTTI", "PRODUCTS"), image: `/landing/${tr.lang}/pagina-prodotti.webp`, background: "#ff7a45", color: "#121014", alt: tr("Pagina del cliente, scheda Prodotti", "Client page, Products tab") },
  { title: tr("IL MIO ACCOUNT", "MY ACCOUNT"), image: `/landing/${tr.lang}/pagina-account.webp`, background: "#d9ccff", color: "#2a0a80", alt: tr("Area del cliente con cashback e prossimi appuntamenti", "Client area with cashback and upcoming appointments") },
]));
const PAGE_TABS_LARGE = perLang((tr: Tr) => (PAGE_TABS(tr).map((item) => ({ ...item, imageScale: 1.34 }))));
const PAGE_TABS_SMALL = perLang((tr: Tr) => (PAGE_TABS(tr).map((item) => ({ ...item, imageScale: 1.75 }))));
const PAGE_TEXT = perLang((tr: Tr) => ([
  tr("Il cliente sceglie servizio, professionista e un orario libero. La prenotazione è già confermata.", "The client picks the service, the professional and a free time. The booking is confirmed on the spot."),
  tr("Mostra pacchetti e promozioni. La richiesta arriva sul tuo WhatsApp.", "Show your packages and offers. Requests arrive on your WhatsApp."),
  tr("Vendi cera, crema o quello che hai in negozio. Il cliente ordina e ritira sul posto.", "Sell wax, cream or whatever you have at the desk. Clients order and pick up on site."),
  tr("Il cliente entra con un codice via e-mail e vede prossimi appuntamenti, abbonamenti, storico e cashback.", "Clients sign in with an e-mailed code and see upcoming appointments, memberships, history and cashback."),
]));

export function ClientPageDrag() {
  const tr = useT();
  const [index, setIndex] = useState(0);
  // O título é desenhado em canvas, que não entende var(--fonte).
  const family = useSyncExternalStore(() => () => {}, () => getComputedStyle(document.body).fontFamily, () => "sans-serif");
  const small = useMedia("(max-width: 767px)");
  return (
    <>
      <WhenVisible className="ld-liquid">
        <LiquidDrag
          key={small ? "s" : "l"}
          items={small ? PAGE_TABS_SMALL(tr) : PAGE_TABS_LARGE(tr)}
          onIndexChange={setIndex}
          fontFamily={family}
          fontWeight={900}
          titleSize={small ? 0.7 : 1.1}
          ariaLabel={tr("Schede della pagina del cliente", "Client page tabs")}
        />
      </WhenVisible>
      <div className="mt-5 flex flex-col gap-2 md:flex-row md:items-baseline md:justify-between md:gap-8">
        <p className="ld-body min-h-[4.5em] max-w-2xl md:min-h-[3em]">{PAGE_TEXT(tr)[index] ?? PAGE_TEXT(tr)[0]}</p>
        <p className="shrink-0 text-[14px] font-medium opacity-60">{tr("Trascina di lato", "Drag sideways")}</p>
      </div>
    </>
  );
}

/** Demonstração do lembrete: no painel, o botão abre o WhatsApp com a mensagem pronta. */
export function ReminderDemo() {
  const tr = useT();
  const [sent, setSent] = useState(false);
  return (
    <div className="mt-6 flex flex-1 flex-col justify-end">
      <div className="ld-chat" aria-live="polite">
        <div className={`ld-bubble ${sent ? "is-sent" : ""}`}>
          {tr("Ciao Giulia! Il tuo appuntamento da Barbiere Moderno è domani alle 16:00. Ti aspettiamo!", "Hi Giulia! Your appointment at Barbiere Moderno is tomorrow at 16:00. See you there!")}
          <span>{sent ? tr("Inviato", "Sent") : tr("Messaggio pronto", "Message ready")}{sent && <IconCheck size={12} />}</span>
        </div>
      </div>
      <div className="mt-4">
        <FoldSend
          label={tr("Invia promemoria", "Send reminder")}
          pendingLabel={tr("Invio…", "Sending…")}
          successLabel={tr("Inviato", "Sent")}
          retryLabel={tr("Riprova", "Try again")}
          background="#121014"
          color="#c6ff3d"
          successColor="#c6ff3d"
          width={210}
          onSend={() => new Promise((resolve) => setTimeout(resolve, 650))}
          onSuccess={() => setSent(true)}
        />
      </div>
    </div>
  );
}

const NOTICES = perLang((tr: Tr) => ([
  { id: "agenda", name: tr("Agenda", "Calendar"), task: tr("Subito", "Right away"), color: "#c6ff3d", icon: <IconCalendar size={20} />, text: tr("L'orario entra confermato e sparisce da quelli liberi. Ricevi un'e-mail di avviso.", "The time goes in confirmed and leaves the free list. You get an e-mail.") },
  { id: "cliente", name: tr("Cliente", "Client"), task: tr("Conferma", "Confirmation"), color: "#ff9a70", icon: <IconMail size={20} />, text: tr("Chi lascia l'e-mail riceve la conferma con giorno, ora e link per annullare.", "Anyone who leaves an e-mail gets a confirmation with the day, time and cancel link.") },
  { id: "vespera", name: tr("Promemoria", "Reminder"), task: tr("Giorno prima", "Day before"), color: "#c9b6ff", icon: <IconBolt size={20} />, text: tr("Il promemoria via e-mail parte da solo. Quello su WhatsApp è pronto da inviare.", "The e-mail reminder goes out by itself. The WhatsApp one is ready for you to send.") },
]));

export function NoticeRelay() {
  const tr = useT();
  const [value, setValue] = useState("agenda");
  const touched = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.4 });
    if (root.current) io.observe(root.current);
    const timer = setInterval(() => {
      if (visible && !touched.current) setValue((v) => NOTICES(tr)[(NOTICES(tr).findIndex((n) => n.id === v) + 1) % NOTICES(tr).length].id);
    }, 3200);
    return () => { clearInterval(timer); io.disconnect(); };
  }, [tr]);
  return (
    <div ref={root} className="ld-relay" onPointerDown={() => { touched.current = true; }} onKeyDown={() => { touched.current = true; }}>
      <AgentRelay agents={NOTICES(tr)} value={value} onChange={setValue} label={tr("Nuova", "New")} width="100%" spacing={12} duration={900} ariaLabel={tr("Dove va ogni avviso", "Where each message goes")} />
      <p className="mt-6 min-h-[4.5em] text-[15px] leading-normal text-white/80">{NOTICES(tr).find((n) => n.id === value)?.text}</p>
    </div>
  );
}

/** Nome gigante do rodapé, com letras que dá para arrastar. */
export function FooterWordmark() {
  const small = useMedia("(max-width: 767px)");
  return (
    <div className="ld-tech">
      <WhenVisible className="h-full" fallback={<span className="sr-only">Agenda Easy</span>}>
        <TechText
          key={small ? "s" : "l"}
          text="Agenda Easy"
          fontWeight={900}
          fontSize={small ? 90 : 260}
          letterSpacing={-0.055}
          color="#c6ff3d"
          accentColor="#9b7bff"
          reveal="area"
          reach={small ? 90 : 190}
          labels={!small}
          intro="assemble"
          bounce={0.5}
        />
      </WhenVisible>
    </div>
  );
}
