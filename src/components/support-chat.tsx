"use client";

/**
 * Suporte flutuante (canto inferior direito): o bonequinho Gui abre um chat
 * que responde às dúvidas mais comuns na hora. O que ele não sabe vai para a
 * equipe, no WhatsApp.
 */

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { IconChevronDown, IconChevronLeft, IconChevronRight, IconX } from "@/components/icons";
import { Gui, type GuiMood } from "./support-gui";
import "./support-chat.css";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

const JellyRadio = dynamic(() => import("@/components/reactbits/JellyRadio"), { ssr: false });
const FoldSend = dynamic(() => import("@/components/reactbits/FoldSend"), { ssr: false });
const CircularText = dynamic(() => import("@/components/reactbits/CircularText"), { ssr: false });

const WHATSAPP_URL = perLang((tr: Tr) => ("https://wa.me/5575999689825?text=" +
  encodeURIComponent(tr("Ciao! Ho bisogno di aiuto con Agenda Easy.", "Hi! I need help with Agenda Easy."))));

interface Msg {
  from: "bot" | "user";
  text: string;
  whatsapp?: boolean;
}

const GREETING = perLang((tr: Tr): Msg => ({
  from: "bot",
  text: tr("Ciao! Sono Gui, l'assistente virtuale di Agenda Easy. Scegli un argomento qui sotto o scrivi la tua domanda.", "Hi! I'm Gui, Agenda Easy's virtual assistant. Pick a topic below or type your question."),
}));

const TOPICS = perLang((tr: Tr) => ([
  { value: "comecar", label: tr("Iniziare", "Getting started"), ask: [tr("Quanto costa?", "How much is it?"), tr("Come funziona la prova gratuita?", "How does the free trial work?"), tr("Come creo la mia pagina?", "How do I create my page?")] },
  { value: "agenda", label: tr("Agenda", "Calendar"), ask: [tr("Come invio il promemoria?", "How do I send the reminder?"), tr("Come segno le ferie?", "How do I set a day off?"), tr("I miei orari non compaiono", "My times don't show")] },
  { value: "receber", label: tr("Incassare", "Getting paid"), ask: [tr("Come ricevo i pagamenti?", "How do I get paid?"), tr("Come funziona la provvigione?", "How does commission work?"), tr("Dove vedo gli incassi?", "Where do I see my finances?")] },
  { value: "clientes", label: tr("Clienti", "Clients"), ask: [tr("Posso importare i miei clienti?", "Can I import my clients?"), tr("Come funziona il cashback?", "How does cashback work?"), tr("Come gestisco gli abbonamenti dei clienti?", "How do I manage client memberships?")] },
]));

/** Remove acentos e baixa a caixa para o matching. */
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const FAQ = perLang((tr: Tr): { match: RegExp; reply: string; whatsapp?: boolean }[] => ([
  // Prima di "piano" e "abbonamento": altrimenti "disdire il piano" risponde il prezzo.
  {
    match: /(disdi|cancell|chiud|annull|cancel|close|stop).*(abbonamento|piano|account|subscription|plan)|smettere di pagare|stop paying/,
    reply:
      tr("Disdici quando vuoi, senza penali: nel pannello apri Il mio piano e tocca \"Disdici l'abbonamento\". Non paghi altro e usi tutto fino alla fine del periodo già pagato. Se ti serve aiuto, scrivi al team su WhatsApp.", "Cancel any time, no penalty: in the dashboard open My plan and tap \"Cancel subscription\". You won't be charged again and keep everything until the end of the paid period. If you need help, message the team on WhatsApp."),
    whatsapp: true,
  },
  {
    match: /(promemoria|ricord|reminder|remind)/,
    reply:
      tr("Sono due. Quello via e-mail parte da solo, il giorno prima e un paio d'ore prima, per chi ha lasciato l'e-mail. Quello su WhatsApp è nell'Agenda: tocchi il cliente di domani e il messaggio si apre pronto, devi solo inviarlo.", "There are two. The e-mail one goes out by itself, the day before and a couple of hours before, for anyone who left an e-mail. The WhatsApp one is in the Calendar: tap tomorrow's client and the message opens ready to send."),
  },
  {
    match: /(import|foglio di calcolo|spreadsheet|portare .*client|bring .*client|miei contatti|my contacts)/,
    reply:
      tr("Certo! In Clienti tocca Importa. Puoi usare un file CSV, i contatti del telefono (.vcf) o incollare la lista con nome e telefono.", "Yes! In Clients, tap Import. You can use a CSV file, your phone contacts (.vcf) or paste a list with names and phones."),
  },
  {
    match: /(provvigion|commission)/,
    reply:
      tr("In Team tocca la persona e imposta la provvigione in %. Si calcola sui servizi conclusi e il totale del mese compare nei Report.", "In Team, tap the person and set the commission in %. It's worked out on completed services and the month's total shows in Reports."),
  },
  {
    match: /(incass[oi]\b|fatturat|report|flusso di cassa|quanto ho guadagnato|financ|revenue|cash flow|how much (did|have) i)/,
    reply:
      tr("In Report vedi l'incasso del giorno, della settimana, del mese o dell'anno, diviso tra servizi, prodotti e abbonamenti, con il confronto con il periodo precedente.", "In Reports you see revenue by day, week, month or year, split into services, products and memberships, compared with the previous period."),
  },
  {
    match: /(cashback|vip|easy rewards)/,
    reply:
      tr("Il cashback fa parte del piano Premium. Ogni appuntamento concluso diventa credito da usare alla visita successiva. Scegli percentuale e validità in Easy Rewards, dove trovi anche i clienti VIP.", "Cashback is part of the Premium plan. Every completed appointment becomes credit for the next visit. Set the percentage and validity in Easy Rewards, where you'll also find VIP clients."),
  },
  {
    match: /(ferie|festivit|festiv|vacanz|giorno libero|chiusura|day off|time off|holiday|vacation)/,
    reply:
      tr("In Orari apri Festività e ferie e scegli il giorno o il periodo, per tutta l'attività o per un solo professionista. Quegli orari spariscono subito dalla tua pagina.", "In Hours, open Holidays and time off and choose the day or period, for the whole business or one professional. Those times leave your page right away."),
  },
  {
    match: /(abbonament.*client|client.*abbonament|membership)/,
    reply:
      tr("In Abbonamenti crei il piano, abboni il cliente e segui ogni rata: in regola, in scadenza o in ritardo. Il pagamento è direttamente con te e lo segni come ricevuto.", "In Memberships you create the plan, add the client and follow each payment: up to date, due or overdue. Payment is directly with you and you mark it as received."),
  },
  {
    match: /(prezzo|quanto costa|costo|costa|canone|abbonament|\bpiano\b|caro|tariff|price|pricing|how much|cost|subscription|expensive)/,
    reply:
      tr("Ci sono due piani. Pro, 9,90 €/mese: pagina di prenotazione, agenda, servizi, prodotti, abbonamenti, team e report (ogni collaboratore con accesso proprio aggiunge 2,90 €/mese). Premium, 14,90 €/mese: tutto il Pro, più cashback, clienti VIP e automazioni, con i collaboratori inclusi. Inizi con 7 giorni gratis, senza carta. 😉", "There are two plans. Pro, €9.90/month: booking page, calendar, services, products, memberships, team and reports (each team member with their own login adds €2.90/month). Premium, €14.90/month: everything in Pro, plus cashback, VIP clients and automations, with team members included. You start with 7 days free, no card. 😉"),
  },
  {
    match: /(prova|gratis|gratuit|trial|free|try)/,
    reply:
      tr("Creando il tuo account hai 7 giorni gratis con tutto il piano Pro, senza carta. Ti abboni solo se ti piace. Lo crei in 2 minuti su agendaeasy.it/signup", "When you create your account you get 7 days free with everything in Pro, no card. You only subscribe if you like it. It takes 2 minutes at agendaeasy.it/signup"),
  },
  {
    match: /(cre(a|o|are) .*(account|pagina)|registr|iniziare|cominciare|come funziona|create .*(account|page)|sign up|get started|how does it work|start)/,
    reply:
      tr("È veloce: 1) crea l'account, 2) inserisci servizi, team e orari, 3) pubblica dalle Impostazioni e condividi il tuo link. I tuoi clienti prenotano da soli, con conferma immediata. 🚀", "It's quick: 1) create your account, 2) add services, team and hours, 3) publish from Settings and share your link. Your clients book by themselves, confirmed instantly. 🚀"),
  },
  {
    match: /(acconto|bonifico|ricev|pagament|addebit|caparra|deposit|get paid|payment)/,
    reply:
      tr("Il cliente prenota e paga sul posto, direttamente a te, in contanti o con carta. Da noi non passa nulla: i soldi arrivano direttamente a te. 💰", "Clients book and pay on site, directly to you, in cash or by card. Nothing goes through us: the money goes straight to you. 💰"),
  },
  {
    match: /(prodott|vetrina|vendere|\bcera\b|product|sell|shop window)/,
    reply:
      tr("In Prodotti inserisci quello che vendi in negozio (nome, foto e prezzo). Compaiono in vetrina sulla tua pagina, con il pulsante per ordinare su WhatsApp. 🛍️", "In Products you add what you sell at the desk (name, photo and price). They show on your public page, with a WhatsApp order button. 🛍️"),
  },
  {
    match: /(promozion|promo|sconto|fedelt|passaparola|\bpiani\b|discount|loyalty|offer|referral|plans)/,
    reply:
      tr("In Piani crei offerte e promozioni come vuoi: abbonamento, sconto in certi giorni, premio passaparola… Modifichi tutto: nome, prezzo, etichetta e vantaggi. Compaiono sulla tua pagina con il pulsante WhatsApp. ✨", "In Plans you create offers your way: membership, discounts on certain days, referral rewards… You can edit everything: name, price, badge and benefits. They show on your page with a WhatsApp button. ✨"),
  },
  {
    match: /(link|pagina|condivid|pubblic|instagram|page|share|publish|404)/,
    reply:
      tr("Il tuo link è agendaeasy.it/la-tua-attivita. Importante: è online solo dopo aver attivato \"Pagina pubblicata\" nelle Impostazioni e salvato. Poi incollalo nella bio di Instagram! 📲", "Your link looks like agendaeasy.it/your-business. Important: it only goes live after you turn on \"Page published\" in Settings and save. Then paste it in your Instagram bio! 📲"),
  },
  {
    match: /(annull|disdire|spostare|cancel|reschedule|move)/,
    reply:
      tr("Il cliente può annullare da solo con il link ricevuto nella conferma (fino a 2 ore prima). Anche tu puoi annullare qualsiasi appuntamento dal pannello, in Agenda. L'orario torna libero da solo.", "Clients can cancel by themselves with the link in their confirmation (up to 2 hours before). You can also cancel any appointment from the dashboard, in Calendar. The time becomes free again automatically."),
  },
  {
    match: /(orari|turn[oi]|disponib|non compa|hours|shift|available|times)/,
    reply:
      tr("Gli orari che vede il cliente sono l'incrocio tra gli orari di apertura (scheda Orari) e i turni di ogni professionista (Team → Turni). Se non ne compare nessuno, controlla che il professionista abbia dei turni. 😉", "The times clients see are your opening hours (Hours tab) crossed with each professional's shifts (Team → Shifts). If none show, check the professional has shifts. 😉"),
  },
  {
    match: /(foto|immagin|logo|profilo|photo|image|picture|profile)/,
    reply:
      tr("Puoi personalizzare tutto: il logo nelle Impostazioni, la foto di ogni servizio in Servizi → Modifica, e la foto del professionista toccandolo in Team.", "You can personalise everything: the logo in Settings, each service's photo in Services → Edit, and the professional's photo by tapping them in Team."),
  },
  {
    match: /(google)/,
    reply:
      tr("Sì! Puoi entrare con l'account Google: tocca \"Continua con Google\" nella schermata di accesso. Nessuna password da ricordare. ✌️", "Yes! You can sign in with Google: just tap \"Continue with Google\" on the sign-in screen. No password to remember. ✌️"),
  },
  {
    match: /(password|dimenticat|non riesco (a|ad) (entrare|accedere)|forgot|sign in|log in)/,
    reply:
      tr("Nessun problema: nella schermata di accesso tocca \"Ho dimenticato la password\" e ti inviamo un link via e-mail per crearne una nuova.", "No worries: on the sign-in screen tap \"I forgot my password\" and we'll e-mail you a link to create a new one."),
  },
  {
    match: /(email|e-mail|notific|notif)/,
    reply:
      tr("Quando il cliente lascia l'e-mail, riceve subito la conferma e poi i promemoria. Anche tu ricevi un'e-mail a ogni nuova prenotazione.", "When clients leave their e-mail, they get a confirmation right away and then the reminders. You also get an e-mail for every new booking."),
  },
  {
    match: /(umano|operatore|persona|whats|parlare con|supporto|aiuto|human|person|support|help|talk to)/,
    reply: tr("Certo! Il nostro team continua con te su WhatsApp.", "Of course! Our team will take it from here on WhatsApp."),
    whatsapp: true,
  },
]));

function answer(text: string, tr: Tr): Msg {
  const n = norm(text);
  for (const f of FAQ(tr)) {
    if (f.match.test(n)) {
      return { from: "bot", text: f.reply, whatsapp: f.whatsapp };
    }
  }
  return {
    from: "bot",
    text: tr("Su questo non sono sicuro. Meglio chiedere al nostro team su WhatsApp.", "I'm not sure about that one. Best to ask our team on WhatsApp."),
    whatsapp: true,
  };
}

/** Perguntas prontas numa fileira: rola com o dedo, com o mouse ou nas setas. */
function AskRail({ asks, disabled, onAsk }: { asks: string[]; disabled: boolean; onAsk: (q: string) => void }) {
  const tr = useT();
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef({ on: false, moved: false, x: 0, left: 0 });
  const [edge, setEdge] = useState({ start: true, end: true });

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const read = () => {
      const start = el.scrollLeft < 2;
      const end = el.scrollLeft + el.clientWidth > el.scrollWidth - 2;
      setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
    };
    read();
    const size = new ResizeObserver(read);
    size.observe(el);
    el.addEventListener("scroll", read, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener("scroll", read);
    };
  }, []);

  const go = (side: 1 | -1) => rail.current?.scrollBy({ left: side * 190, behavior: "smooth" });

  return (
    <div className="sup-rail" data-start={edge.start ? "" : undefined} data-end={edge.end ? "" : undefined}>
      {!edge.start && <button type="button" className="sup-arrow is-prev" onClick={() => go(-1)} aria-label={tr("Domande precedenti", "Previous questions")}><IconChevronLeft size={18} /></button>}
      {!edge.end && <button type="button" className="sup-arrow is-next" onClick={() => go(1)} aria-label={tr("Altre domande", "Next questions")}><IconChevronRight size={18} /></button>}
      <div
        ref={rail}
        className="sup-asks"
        onPointerDown={(e) => {
          drag.current.moved = false;
          // O dedo já rola sozinho.
          if (e.pointerType !== "mouse" || e.button !== 0) return;
          drag.current = { on: true, moved: false, x: e.clientX, left: e.currentTarget.scrollLeft };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d.on) return;
          if (!d.moved && Math.abs(e.clientX - d.x) > 5) {
            d.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (d.moved) e.currentTarget.scrollLeft = d.left - (e.clientX - d.x);
        }}
        onPointerUp={() => { drag.current.on = false; }}
        onPointerCancel={() => { drag.current.on = false; }}
        onPointerLeave={() => { if (!drag.current.moved) drag.current.on = false; }}
        onClickCapture={(e) => {
          // Soltar depois de arrastar não pode enviar a pergunta.
          if (!drag.current.moved) return;
          drag.current.moved = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {asks.map((q) => <button key={q} type="button" onClick={() => onAsk(q)} disabled={disabled}>{q}</button>)}
      </div>
    </div>
  );
}

export function SupportChat({
  offsetTabBar = false,
}: {
  /** Sobe 76px (altura da barra do painel) no celular. */
  offsetTabBar?: boolean;
} = {}) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [met, setMet] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([GREETING(tr)]);
  const [input, setInput] = useState("");
  const [flying, setFlying] = useState(false);
  const [typing, setTyping] = useState(false);
  const [mood, setMood] = useState<GuiMood>("happy");
  const [topic, setTopic] = useState(TOPICS(tr)[0].value);
  // Perguntas prontas: abertas no começo, recolhidas quando a conversa anda.
  const [more, setMore] = useState(true);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    const box = log.current;
    if (!box) return;
    // Resposta longa aparece pelo começo, não pelo fim.
    const last = box.lastElementChild as HTMLElement | null;
    const answer = !typing && last?.classList.contains("is-bot");
    box.scrollTo({ top: answer && last ? last.offsetTop - 12 : box.scrollHeight, behavior: "smooth" });
  }, [messages, typing, open, more]);

  // Na janela toda: ao tocar numa pergunta, o foco sai do chat.
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      launcher.current?.focus();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  function toggle(next: boolean) {
    setOpen(next);
    setHover(false);
    if (next) {
      setMood("happy");
      later(() => setMood((m) => (m === "happy" ? "idle" : m)), 2500);
      // No celular o teclado cobriria a conversa logo de cara.
      if (window.matchMedia("(hover: hover)").matches) later(() => field.current?.focus(), 60);
    } else launcher.current?.focus();
  }

  function send(text: string) {
    const clean = text.trim();
    if (!clean || typing) return;
    setMessages((m) => [...m, { from: "user", text: clean }]);
    setInput("");
    setMore(false);
    setTyping(true);
    setMood("think");
    later(() => {
      setMessages((m) => [...m, answer(clean, tr)]);
      setTyping(false);
      setMood("talk");
      later(() => setMood((m) => (m === "talk" ? "idle" : m)), 2600);
    }, 1000);
  }

  const asks = TOPICS(tr).find((x) => x.value === topic)?.ask ?? [];

  return (
    <div
      className={`sup ${offsetTabBar ? "is-panel" : ""}`}
    >
      {open && (
        <div className={`sup-box ${messages.length > 1 ? "is-talking" : ""}`} role="dialog" aria-label={tr("Supporto Agenda Easy", "Agenda Easy support")}>
          <header className="sup-top">
            <div>
              <p>{tr("Ciao, sono Gui", "Hi, I'm Gui")}</p>
              <span>{tr("Assistente virtuale di Agenda Easy", "Agenda Easy's virtual assistant")}</span>
            </div>
            <span className="sup-gui"><Gui width={208} mood={mood} /></span>
          </header>

          <div ref={log} className="sup-log" role="log" aria-live="polite" data-lenis-prevent tabIndex={0} aria-label={tr("Conversazione", "Conversation")}>
            {messages.map((m, i) => (
              <div key={i} className={`sup-msg is-${m.from}`}>
                <p>{m.text}</p>
                {m.whatsapp && (
                  <a href={WHATSAPP_URL(tr)} target="_blank" rel="noopener noreferrer">{tr("Scrivi al team su WhatsApp", "Message the team on WhatsApp")}</a>
                )}
              </div>
            ))}
            {typing && <div className="sup-msg is-bot"><p className="sup-dots" aria-label={tr("Gui sta scrivendo", "Gui is typing")}><i /><i /><i /></p></div>}
          </div>

          <div className="sup-foot">
            <button type="button" className="sup-more" onClick={() => setMore((m) => !m)} aria-expanded={more} aria-controls="sup-options">
              {tr("Domande pronte", "Ready-made questions")} <IconChevronDown size={16} />
            </button>
            {more && (
              <div id="sup-options">
                <div className="sup-topics">
                  <JellyRadio
                    items={TOPICS(tr)}
                    value={topic}
                    onChange={setTopic}
                    size="sm"
                    gap={5}
                    swell={0.12}
                    barge={3}
                    chipColor="#ece7fb"
                    textColor="#3a1690"
                    activeColor="#5a1fe0"
                    activeTextColor="#ffffff"
                    ariaLabel={tr("Argomento", "Topic")}
                  />
                </div>
                <AskRail key={topic} asks={asks} disabled={typing} onAsk={send} />
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                e.currentTarget.querySelector<HTMLButtonElement>(".fold-send")?.click();
              }}
            >
              <input
                ref={field}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onFocus={() => setMood((m) => (m === "idle" ? "read" : m))}
                onBlur={() => setMood((m) => (m === "read" ? "idle" : m))}
                placeholder={tr("La tua domanda", "Your question")}
                aria-label={tr("Scrivi la tua domanda", "Type your question")}
                enterKeyHint="send"
              />
              <FoldSend
                label={tr("Invia", "Send")}
                pendingLabel={tr("Invia", "Send")}
                successLabel={tr("Inviato", "Sent")}
                background="#121014"
                color="#c6ff3d"
                successColor="#c6ff3d"
                width={112}
                height={46}
                radius={23}
                foldDuration={240}
                flightDuration={380}
                resetDelay={700}
                disabled={!flying && (typing || !input.trim())}
                onSend={() => {
                  setFlying(true);
                  send(input);
                }}
                onSuccess={() => later(() => setFlying(false), 700)}
              />
            </form>
          </div>
        </div>
      )}

      <button
        ref={launcher}
        type="button"
        onClick={() => toggle(!open)}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") { setHover(true); setMet(true); } }}
        onPointerLeave={() => setHover(false)}
        aria-label={open ? tr("Chiudi supporto", "Close support") : tr("Apri supporto", "Open support")}
        aria-expanded={open}
        data-hover={hover && !open ? "" : undefined}
        className={`sup-btn ${open ? "is-open" : ""}`}
      >
        {open ? <IconX size={24} /> : (
          <>
            <span className="sup-ring" aria-hidden>
              {met && <CircularText text={tr("SUPPORTO ✺ PARLA CON GUI ✺ ", "SUPPORT ✺ TALK TO GUI ✺ ")} size={140} fontSize={14} fontWeight={800} spinDuration={12} onHover="" color="#c6ff3d" />}
            </span>
            <span className="sup-disc" />
            <span className="sup-say" aria-hidden>{tr("Posso aiutarti?", "Can I help?")}</span>
            <Gui width={136} round mood={hover ? "happy" : "idle"} />
          </>
        )}
      </button>
    </div>
  );
}
