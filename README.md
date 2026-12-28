<div align="center">

<img src="docs/assets/anim/testata.svg" alt="Agenda Easy" width="900">

<img src="docs/assets/anim/frasi.svg" alt="Il cliente sceglie l'orario dal tuo link. L'agenda si organizza da sola." width="700">

**SaaS di prenotazioni online per saloni, barbieri, studi e qualsiasi attività su appuntamento.**

Il cliente sceglie servizio, professionista e orario dal link dell'attività. La prenotazione è confermata subito, il titolare riceve l'avviso e il pannello pensa al resto: team, clienti, abbonamenti, cashback e incassi.

🇮🇹 Italiano · [🇬🇧 English](README.en.md)

[![Online](https://img.shields.io/badge/online-agendaeasy.it-7c3aed)](https://agendaeasy.it)
![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=next.js)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-Billing-635bff?logo=stripe&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-deploy-000?logo=vercel)
[![Licenza: MIT](https://img.shields.io/badge/licenza-MIT-c6ff3d)](LICENSE)

<img src="docs/assets/demo.gif" alt="Dimostrazione: il cliente prenota dal telefono, il titolare riceve l'avviso, il pannello passa al tema scuro nel colore dell'attività e mostra i report" width="900">

<sub>▶️ <a href="docs/assets/demo.mp4">Guarda la dimostrazione in HD (MP4)</a> · 🌐 <a href="https://agendaeasy.it">Apri il sito</a></sub>

</div>

<p align="center"><img src="docs/assets/anim/divisore.svg" width="900" alt=""></p>

## <img src="docs/assets/icone/contenuti.svg" height="44" align="absmiddle" alt=""> Contenuti

- [Perché Agenda Easy](#-perché-agenda-easy)
- [Come funziona](#-come-funziona)
- [Schermate](#-schermate)
- [Funzioni](#-funzioni)
- [Piani](#-piani)
- [Architettura e UML](#-architettura-e-uml)
- [Sicurezza](#-sicurezza)
- [Tecnologie](#-tecnologie)
- [Avvio in locale](#-avvio-in-locale)
- [Deploy](#-deploy)
- [Struttura del progetto](#-struttura-del-progetto)
- [Licenza](#-licenza)

## <img src="docs/assets/icone/perche.svg" height="44" align="absmiddle" alt=""> Perché Agenda Easy

| | Agenda Easy | Agenda su WhatsApp o su carta |
|---|---|---|
| Prendere un appuntamento | ✅ Il cliente prenota da solo, a qualsiasi ora | ❌ Serve qualcuno che risponda |
| Due clienti allo stesso orario | ✅ Bloccato dal database | ⚠️ Succede |
| Promemoria | ✅ E-mail automatica e WhatsApp con un tocco | ❌ A mano, uno per uno |
| Provvigioni del team | ✅ Calcolate da sole | ❌ Conti a fine mese |
| Clienti abbonati | ✅ In regola, in scadenza e in ritardo | ❌ Quaderno o foglio di calcolo |
| App per il cliente | ✅ Non serve: si apre nel browser | — |

- **Pensato per il bancone.** Il pannello funziona su telefono e computer, e si installa nella schermata iniziale.
- **Con lo stile dell'attività.** Logo, copertina e colore valgono per la pagina, il pannello e il tema scuro.
- **I soldi restano all'attività.** L'appuntamento si paga sul posto. Agenda Easy addebita solo l'abbonamento.

## <img src="docs/assets/icone/como.svg" height="44" align="absmiddle" alt=""> Come funziona

<p align="center">
  <img src="docs/assets/architettura.gif" alt="Architettura animata: la prenotazione passa da limite per IP, validazione, ricalcolo degli orari e salvataggio in Postgres; una seconda prenotazione allo stesso orario è rifiutata dal database; le attività automatiche inviano i promemoria e Stripe conferma l'abbonamento" width="900">
  <br><sub>▶️ <a href="docs/assets/architettura.mp4">Guarda l'animazione dell'architettura in HD (MP4)</a></sub>
</p>

1. **Il titolare** crea l'account, inserisce servizi, team e orari, e pubblica la pagina.
2. **Il link** `agendaeasy.it/tua-attivita` va nella bio di Instagram o su WhatsApp.
3. **Il cliente** sceglie servizio, professionista e orario. Il server ricontrolla tutto prima di salvare.
4. **La prenotazione** è confermata subito. Il titolare riceve un'e-mail e l'orario sparisce dalla pagina.
5. **Il giorno prima** parte il promemoria via e-mail. Nel pannello, quello di WhatsApp si apre con il messaggio pronto.

<details>
<summary><b>Diagramma di sequenza della prenotazione (UML)</b></summary>

```mermaid
sequenceDiagram
    actor C as Cliente
    participant W as Pagina pubblica
    participant API as POST /api/public/bookings
    participant M as Motore degli orari
    participant DB as Postgres (create_booking)
    participant E as Resend
    actor T as Titolare

    C->>W: sceglie servizio, professionista e orario
    W->>API: invia la prenotazione
    API->>API: limite per IP e validazione (Zod)
    API->>M: l'orario è ancora libero?
    M-->>API: orari ricalcolati sul server
    API->>DB: crea la prenotazione
    alt orario libero
        DB-->>API: confermata
        API-->>C: orario confermato
        API-)E: invia gli avvisi
        E-)C: conferma (se ha lasciato l'e-mail)
        E-)T: nuova prenotazione
    else un altro cliente è arrivato prima
        DB-->>API: slot_taken (appointments_no_overlap)
        API-->>C: 409, scegli un altro orario
    end
```

</details>

## <img src="docs/assets/icone/schermate.svg" height="44" align="absmiddle" alt=""> Schermate

<p align="center"><img src="docs/assets/schermate/site.webp" alt="Pagina iniziale di Agenda Easy" width="900"></p>

### Sul telefono

<p align="center"><img src="docs/assets/schermate/telefono.webp" alt="Sito, pagina del cliente, accesso del cliente, pannello con tema scuro e supporto con Gui" width="900"></p>

### Pannello, chiaro e scuro

| Chiaro | Scuro |
|---|---|
| <img src="docs/assets/schermate/agenda.webp" alt="Agenda della settimana, tema chiaro"> | <img src="docs/assets/schermate/agenda-scuro.webp" alt="Agenda della settimana, tema scuro"> |
| <img src="docs/assets/schermate/report.webp" alt="Incassi e report, tema chiaro"> | <img src="docs/assets/schermate/report-scuro.webp" alt="Incassi e report, tema scuro"> |

### Il tema scuro segue il colore dell'attività

<p align="center"><img src="docs/assets/schermate/colori.webp" alt="Lo stesso pannello con tema scuro in verde, blu, rosso e giallo" width="900"></p>

<details>
<summary><b>Altre schermate</b></summary>

| | |
|---|---|
| <img src="docs/assets/schermate/clienti.webp" alt="Clienti"> | <img src="docs/assets/schermate/abbonamenti.webp" alt="Abbonamenti"> |
| <img src="docs/assets/schermate/team.webp" alt="Team"> | <img src="docs/assets/schermate/rewards.webp" alt="Easy Rewards"> |

</details>

<sub>Tutte le schermate usano dati di esempio.</sub>

## <img src="docs/assets/icone/funzioni.svg" height="44" align="absmiddle" alt=""> Funzioni

### Pagina del cliente

- Servizi, piani e prodotti in schede, con logo, copertina e colore dell'attività
- Si vedono solo gli orari davvero liberi
- Un link per ogni professionista: `/{attivita}/{professionista}`
- Il cliente annulla da solo fino a 2 ore prima
- **Il mio account:** accesso senza password, con codice via e-mail, per vedere prossimi appuntamenti, storico, abbonamenti e cashback
- Italiano e inglese, con la scelta ricordata per un anno

### Pannello

| Area | Cosa fa |
|---|---|
| **Agenda** | Giorno, settimana e mese, per professionista. Concludi, sposta, annulla o segna un'assenza |
| **Promemoria** | E-mail automatica 24 ore e 2 ore prima, e WhatsApp con il messaggio pronto |
| **Clienti** | Scheda con storico e totale speso. Importa CSV, contatti del telefono (.vcf) o una lista incollata |
| **Team** | Turni, provvigione e accesso proprio: ognuno vede solo la sua agenda e i suoi numeri |
| **Orari** | Apertura, pause, festività italiane e ferie, dell'attività o di un professionista |
| **Servizi, prodotti e piani** | Prezzo, durata, foto, magazzino e vendita al banco |
| **Abbonamenti** | Piani ricorrenti dei clienti: in regola, in scadenza, in ritardo e sospesi |
| **Report** | Servizi, prodotti e abbonamenti, a confronto con il periodo precedente |
| **Notifiche** | Avvisi push sul dispositivo, con tipo e fascia oraria a scelta |
| **Tema scuro** | Nel menu della foto. I colori nascono da quello dell'attività |

### Fidelizzazione (Premium)

- **Cashback:** credito generato quando l'appuntamento è concluso, con scadenza e saldo per cliente
- **Clienti VIP:** Bronzo, Argento, Oro e Diamante, per spesa o numero di visite
- **Automazioni:** mostra chi non torna più e chi ha il cashback in scadenza, con WhatsApp in un tocco

### Incluso in tutti i piani

- **Porta un amico:** con 10 amici abbonati, il canone è gratuito finché restano attivi
- **Supporto con Gui:** risponde subito alle domande più comuni e passa al team quando non sa

## <img src="docs/assets/icone/piani.svg" height="44" align="absmiddle" alt=""> Piani

| | Pro | Premium |
|---|---|---|
| **Prezzo** | 9,90 €/mese | 14,90 €/mese |
| **Collaboratore con accesso proprio** | + 2,90 €/mese ciascuno | Incluso |
| **Agenda, pagina, clienti, abbonamenti e report** | ✅ | ✅ |
| **Cashback, clienti VIP e automazioni** | — | ✅ |

**7 giorni gratis, senza carta.** L'abbonamento passa da Stripe. Se un addebito non riesce, ci sono 3 giorni di tolleranza prima del blocco.

## <img src="docs/assets/icone/architettura.svg" height="44" align="absmiddle" alt=""> Architettura e UML

I diagrammi sono in [Mermaid](https://mermaid.js.org) e si vedono direttamente su GitHub.

```mermaid
flowchart LR
    C([Cliente]) --> PUB
    T([Titolare e team]) --> APP

    subgraph V[Vercel · Next.js 16]
        PUB[Pagina pubblica<br/>e Il mio account]
        APP[Pannello /app]
        API[API pubblica<br/>orari e prenotazioni]
        CRON[Attività automatiche<br/>promemoria e avvisi]
        WH[Webhook Stripe]
    end

    subgraph S[Supabase]
        AUTH[Auth<br/>e-mail e Google]
        DB[(Postgres + RLS)]
        ST[Storage<br/>foto e loghi]
    end

    PUB --> API
    API --> DB
    APP -->|sessione dell'utente| DB
    APP --> AUTH
    APP --> ST
    CRON --> DB
    WH --> DB
    API -->|avvisi| R[Resend]
    CRON -->|promemoria| R
    APP -->|checkout e gestione| P[Stripe]
    P -->|pagamento| WH
    APP -.->|apre la chat pronta| WA[WhatsApp]
    GH[GitHub Actions] -->|ogni ora| CRON
```

<details>
<summary><b>Modello dei dati (ER)</b></summary>

Il database ha 31 tabelle. Il diagramma mostra le principali. Quasi tutte hanno `business_id`, che separa i dati di ogni attività.

```mermaid
erDiagram
    auth_users ||--o{ business_members : "accede con"
    businesses ||--o{ business_members : "ha"
    businesses ||--o| subscriptions : "si abbona"
    businesses ||--o{ referrals : "invita"
    businesses ||--o{ professionals : "impiega"
    businesses ||--o{ services : "offre"
    businesses ||--o{ customers : "serve"
    businesses ||--o{ business_hours : "apre"
    businesses ||--o{ time_off : "chiude"
    businesses ||--o{ products : "vende"
    businesses ||--o{ membership_plans : "definisce"

    professionals ||--o{ professional_shifts : "lavora in"
    professionals ||--o| professional_commissions : "riceve"
    professionals ||--o{ team_invites : "è invitato con"

    customers ||--o{ appointments : "prenota"
    professionals ||--o{ appointments : "esegue"
    services ||--o{ appointments : "definisce"

    customers ||--o{ client_memberships : "sottoscrive"
    membership_plans ||--o{ client_memberships : "genera"
    client_memberships ||--o{ membership_payments : "paga"

    appointments ||--o| cashback_credits : "genera"
    customers ||--o{ cashback_credits : "accumula"
    customers ||--o{ cashback_redemptions : "usa"
    customers ||--o{ customer_sessions : "entra con"

    products ||--o{ product_sales : "registra"
    products ||--o{ product_stock_movements : "muove"
```

</details>

<details>
<summary><b>Stati dell'appuntamento</b></summary>

```mermaid
stateDiagram-v2
    [*] --> Confermato: prenotazione dal link o dal pannello
    Confermato --> Confermato: sposta
    Confermato --> Concluso: servizio svolto
    Confermato --> Assente: non si è presentato
    Confermato --> Annullato: titolare, o cliente fino a 2h prima
    Concluso --> [*]: conta per incassi, provvigione e cashback
    Annullato --> [*]: l'orario torna libero
    Assente --> [*]
```

</details>

<details>
<summary><b>Ciclo dell'abbonamento</b></summary>

```mermaid
stateDiagram-v2
    [*] --> Prova: crea l'account
    Prova --> Attivo: si abbona con Stripe
    Prova --> Bloccato: passati 7 giorni senza abbonamento
    Attivo --> InRitardo: addebito non riuscito
    InRitardo --> Attivo: pagamento ricevuto
    InRitardo --> Bloccato: passati 3 giorni
    Bloccato --> Attivo: pagamento ricevuto
    Attivo --> Disdetto: il titolare disdice
    Disdetto --> [*]: resta attivo fino a fine periodo
```

</details>

## <img src="docs/assets/icone/sicurezza.svg" height="44" align="absmiddle" alt=""> Sicurezza

- **Ogni attività vede solo i propri dati.** RLS su tutte le tabelle. Il collaboratore vede solo la sua agenda e i clienti che segue.
- **Nessun orario doppio.** La regola `appointments_no_overlap` rifiuta la sovrapposizione nel database, anche con due richieste nello stesso istante.
- **Il server non si fida del browser.** Prezzo, durata e disponibilità sono ricalcolati a ogni prenotazione.
- **Contro gli abusi.** Limite di tentativi per IP, limite di prenotazioni future per telefono e Turnstile su accesso e registrazione.
- **Accesso del cliente.** Codice di 6 cifre salvato come hash, con scadenza e al massimo 5 tentativi.
- **Webhook e attività automatiche.** Firma Stripe verificata sul corpo originale e token per il cron. Senza chiavi, non parte nulla.
- **Abbonamento protetto.** Piano e accesso di cortesia non si cambiano dal pannello.
- **Intestazioni.** HSTS, X-Frame-Options, nosniff, Referrer-Policy e Permissions-Policy.
- **Cookie.** La misurazione delle visite parte solo dopo il consenso.

## <img src="docs/assets/icone/stack.svg" height="44" align="absmiddle" alt=""> Tecnologie

| Livello | Uso |
|---|---|
| **Next.js 16 · React 19 · TypeScript** | App Router, Server Components e Server Actions |
| **Tailwind CSS 4** | Interfaccia e temi chiaro e scuro |
| **GSAP · Lenis · OGL · [React Bits](https://reactbits.dev)** | Animazioni, scorrimento fluido ed effetti WebGL del sito |
| **Supabase** | Postgres, Auth, RLS e Storage |
| **Zod** | Validazione dei dati in ingresso |
| **Stripe** | Abbonamento dell'attività |
| **Resend** | E-mail di conferma, avviso, promemoria e codice di accesso |
| **Vercel · GitHub Actions** | Hosting e attività automatiche |

## <img src="docs/assets/icone/avvio.svg" height="44" align="absmiddle" alt=""> Avvio in locale

Servono **Node 20.9+** e **Docker**.

```bash
git clone https://github.com/kallebesiqueira-dev/agenda-easy-it.git
cd agenda-easy-it
npm install
npx supabase start            # Postgres e Auth locali, con dati di esempio
cp .env.example .env.local    # compila con le chiavi mostrate dal comando sopra
npm run dev                   # http://localhost:7778
```

La pagina di esempio è su `http://localhost:7778/barberia-demo`.

<details>
<summary><b>Variabili d'ambiente</b></summary>

| Variabile | A cosa serve |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` · `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Progetto Supabase |
| `SUPABASE_SECRET_KEY` | Chiave di servizio. **Solo sul server** |
| `NEXT_PUBLIC_SITE_URL` | Indirizzo del sito |
| `STRIPE_SECRET_KEY` · `STRIPE_WEBHOOK_SECRET` | Stripe |
| `STRIPE_PRICE_ID` · `STRIPE_PRICE_PREMIUM` · `STRIPE_PRICE_SEAT` | Facoltative: prezzi Pro, Premium e collaboratore. Se mancano, si cercano per lookup key e si creano al primo pagamento |
| `RESEND_API_KEY` · `EMAIL_FROM` | E-mail, con dominio verificato |
| `CRON_SECRET` | Autorizza le attività automatiche. Obbligatoria |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` · `TURNSTILE_SECRET_KEY` | Anti-bot. Se ne manca una, resta spento |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Misurazione delle visite. Vuota = spenta |
| `DEMO_EMAIL` · `DEMO_PASSWORD` | Account demo, solo per lo script |

</details>

<details>
<summary><b>Account demo</b></summary>

`node scripts/seed-demo.mjs` crea (o ripristina) l'attività **Studio Anna** su `/studio-anna`, con servizi, prodotti, clienti, appuntamenti e un abbonamento. La password sta solo nella variabile `DEMO_PASSWORD`.

</details>

```bash
npm run lint        # ESLint
npx tsc --noEmit    # tipi (dopo la prima build)
```

## <img src="docs/assets/icone/deploy.svg" height="44" align="absmiddle" alt=""> Deploy

La lista completa è in [docs/PRODUZIONE.md](docs/PRODUZIONE.md).

1. **Supabase:** `npx supabase link` e `npx supabase db push`.
2. **Vercel:** collega il repository e inserisci le variabili.
3. **Stripe:** webhook su `https://TUO-DOMINIO/api/webhooks/stripe` e Customer Portal attivo.
4. **Resend:** verifica il dominio del mittente.
5. **Google:** usa `https://TUO-PROGETTO.supabase.co/auth/v1/callback` come indirizzo di ritorno.

## <img src="docs/assets/icone/struttura.svg" height="44" align="absmiddle" alt=""> Struttura del progetto

<details>
<summary><b>Vedi le cartelle</b></summary>

```text
src/
├── app/
│   ├── page.tsx               # sito
│   ├── [slug]/                # pagina pubblica, link del professionista e Il mio account
│   ├── app/(panel)/           # pannello: agenda, clienti, team, report…
│   ├── app/billing/           # abbonamento e Porta un amico
│   ├── annulla/ · invito/     # link inviati al cliente e al team
│   ├── termini/ · privacy/ · cookie/
│   └── api/
│       ├── public/            # orari liberi e prenotazioni
│       ├── cron/              # promemoria e avvisi
│       └── webhooks/stripe/   # pagamenti dell'abbonamento
├── components/
│   ├── landing/               # sezioni del sito
│   ├── panel/                 # componenti del pannello
│   ├── reactbits/             # effetti di React Bits
│   └── support-chat.tsx       # supporto con Gui
└── lib/
    ├── i18n/                  # italiano e inglese
    ├── availability/          # motore degli orari
    ├── billing/               # piani, prova, Stripe e inviti
    ├── cashback/ · vip/ · memberships/
    ├── customer-portal/       # accesso del cliente con codice
    ├── notifications/         # e-mail
    └── panel-theme.ts         # tema chiaro e scuro
supabase/migrations/           # database completo: tabelle, regole e funzioni
docs/assets/                   # video, schermate e icone di questo README
```

</details>

## <img src="docs/assets/icone/licenza.svg" height="44" align="absmiddle" alt=""> Licenza

[MIT](LICENSE) © Kallebe Siqueira. I componenti di React Bits seguono la [loro licenza](src/components/reactbits/LICENSE.md).

<div align="center">

<img src="docs/assets/anim/chiusura.svg" alt="Fatto per chi lavora su appuntamento" width="900">

<sub>Sviluppato da <a href="https://github.com/kallebesiqueira-dev">Kallebe Gallo</a> · <a href="https://ctrlagency.dev">CTRL Agency</a></sub>

</div>
