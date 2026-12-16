# Agenda Easy 🇮🇹

> **Agenda piena, WhatsApp in pace.** SaaS di prenotazioni online per qualsiasi attività su appuntamento — barberie, saloni, estetiste, tatuatori, fisioterapisti e altro — con prodotti in vetrina e piani/promozioni editabili.

🇬🇧 **[English version](README.en.md)**

![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-087EA4?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-635BFF?logo=stripe&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_4-06B6D4?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/Licenza-MIT-green)

Il cliente sceglie servizio, professionista e orario da solo e la prenotazione arriva **già confermata** nell'agenda — il pagamento avviene sul posto. L'attività mette in vetrina anche i **prodotti** che vende e crea **piani e promozioni su misura** (abbonamento mensile, sconto nei giorni tranquilli, "porta 3 amici", pacchetti…), tutto editabile per qualsiasi nicho. Interfaccia **bilingue (italiano/inglese)**, valuta **EUR**, fuso **Europe/Rome**.

---

## 🎥 Demo

**[▶ Guarda il video demo (48s)](https://www.youtube.com/watch?v=0ZbTfrsfgcM)** — prenotazioni online, promemoria automatici e agenda sempre in ordine.

| Landing (italiano) | Landing (inglese) |
|---|---|
| ![Landing IT](docs/media/01-landing-it.png) | ![Landing EN](docs/media/02-landing-en.png) |

| Pagina pubblica di prenotazione | Scelta dell'orario |
|---|---|
| ![Prenotazione](docs/media/03-prenotazione.png) | ![Orari](docs/media/04-orari.png) |

| Accesso | Onboarding dell'attività |
|---|---|
| ![Login](docs/media/05-login.png) | ![Onboarding](docs/media/06-onboarding.png) |

**Pannello su telefono — stile app (iOS / Google Play), installabile come PWA**

| Agenda | Servizi | Orari | Notifiche push |
|---|---|---|---|
| ![Agenda](docs/media/07-agenda.png) | ![Servizi](docs/media/08-servizi.png) | ![Orari](docs/media/09-orari.png) | ![Notifiche push](docs/media/10-notifiche.png) |

---

## ✨ Funzionalità

- **Pagina pubblica personalizzata** per ogni attività (`agendaeasy.it/tua-attivita`): logo, copertina, colore del brand, servizi con foto
- **Prenotazione confermata all'istante**: nessun pagamento anticipato, il cliente paga sul posto; annullamento self-service fino a 2h prima
- **Prodotti in vetrina**: oltre ai servizi prenotabili, l'attività espone i prodotti che vende (foto, prezzo, descrizione)
- **Piani e promozioni editabili**: abbonamento mensile, sconto infrasettimanale, "porta 3 amici", pacchetti — modelli rapidi precompilati, ogni campo personalizzabile, per qualsiasi nicho
- **Agenda del giorno + calendario mensile** nel pannello, con stati (confermata, completata, annullata, no-show)
- **Team e turni per professionista**, orari di apertura reali e pause (es. pranzo)
- **Report mensile**: ricavi previsti, servizi più prenotati
- **E-mail transazionali** (conferma + promemoria 24h) nella lingua del cliente, con link di annullamento sicuro (fino a 2h prima)
- **Abbonamento SaaS via Stripe**: Checkout (9,90 €/mese, 7 giorni di prova), webhook del ciclo di vita, Customer Portal
- **Bilingue it/en** con selettore 🇮🇹/🇬🇧 persistente (cookie, 1 anno) su tutte le pagine — e-mail comprese
- **Accesso con Google** o e-mail/password (Supabase Auth)
- **Interfaccia mobile in stile app (iOS / Google Play)**: pannello responsive da 320 px in su — tab bar in basso, liste raggruppate, top bar fissa in vetro smerigliato — e installabile come PWA (manifest + icone)
- **Notifiche push per dispositivo**: pagina dedicata nelle impostazioni (Web Notifications API), con preferenze per tipo di avviso e fascia oraria salvate sul dispositivo

## 🧱 Stack

| Livello | Tecnologia |
|---|---|
| Frontend + Backend | Next.js 16 (App Router, Server Components, Server Actions, Turbopack) |
| UI | React 19 · Tailwind CSS 4 · GSAP |
| Database / Auth / Storage | Supabase (Postgres 17 + RLS, Auth, Storage) |
| Pagamenti | Stripe (Checkout subscription, Webhooks, Customer Portal) |
| E-mail | Resend |
| Validazione | Zod (ogni mutazione validata sul server) |
| Hosting | Vercel (incluso cron giornaliero dei promemoria) |

## 🗺️ Architettura

```mermaid
flowchart LR
    C[Cliente finale<br/>browser] -->|prenota| N
    T[Titolare<br/>pannello /app] -->|gestisce| N

    subgraph Vercel
        N[Next.js 16<br/>SSR · Server Actions · API routes]
        CRON[Cron 06:00 UTC<br/>/api/cron/reminders]
    end

    N -->|RLS + sessione| SB[(Supabase<br/>Postgres · Auth · Storage)]
    N -->|service role<br/>solo server| SB
    N -->|Checkout / Portal| ST[Stripe]
    ST -->|webhook firmato| N
    N -->|e-mail it/en| RS[Resend]
    CRON --> SB
    CRON --> RS
```

## 📐 UML

### Modello dati (ER)

```mermaid
erDiagram
    BUSINESSES ||--o{ BUSINESS_MEMBERS : "ha"
    BUSINESSES ||--o{ SERVICES : "offre"
    BUSINESSES ||--o{ PLANS : "promuove"
    BUSINESSES ||--o{ PROFESSIONALS : "impiega"
    BUSINESSES ||--o{ BUSINESS_HOURS : "apre"
    BUSINESSES ||--o{ BREAKS : "pausa"
    BUSINESSES ||--o{ CUSTOMERS : "serve"
    BUSINESSES ||--|| SUBSCRIPTIONS : "abbonamento"
    PROFESSIONALS ||--o{ PROFESSIONAL_SHIFTS : "turni"
    CUSTOMERS ||--o{ APPOINTMENTS : "prenota"
    SERVICES ||--o{ APPOINTMENTS : "oggetto di"
    PROFESSIONALS ||--o{ APPOINTMENTS : "esegue"

    BUSINESSES {
        uuid id PK
        text slug UK
        text name
        text timezone "Europe/Rome"
        text country_code "IT"
        bool published
    }
    SERVICES {
        uuid id PK
        text item_type "service|product"
        int price_minor "centesimi"
        text currency "EUR"
        int duration_minutes "solo servizi"
        bool active
    }
    PLANS {
        uuid id PK
        text title
        text description
        int price_minor "opzionale"
        text price_suffix "es. /mese"
        text badge "es. Promo"
        bool active
        int sort_order
    }
    APPOINTMENTS {
        uuid id PK
        timestamptz starts_at "UTC"
        text status "confirmed, completed, cancelled, no_show"
        int service_price_minor "snapshot"
        uuid cancel_token "link annullamento"
        text lang "it|en"
    }
    SUBSCRIPTIONS {
        uuid business_id PK
        text stripe_customer_id
        text stripe_subscription_id
        text status "trialing|active|past_due|canceled"
        timestamptz trial_ends_at
    }
```

### Sequenza: prenotazione pubblica

```mermaid
sequenceDiagram
    actor C as Cliente
    participant P as Pagina /[slug]
    participant A as POST /api/public/bookings
    participant DB as Supabase (RPC atomica)
    participant R as Resend

    C->>P: sceglie servizio, professionista, data e orario
    P->>A: richiesta di prenotazione (Zod valida)
    A->>DB: ricalcola disponibilità ADESSO
    A->>DB: create_booking() — exclusion constraint decide le gare
    DB-->>A: appointment (confirmed) + cancel_token
    A->>R: e-mail di conferma nella lingua del cliente
    A-->>C: prenotazione confermata + link annullamento (fino a 2h prima)
    Note over C,DB: nessun acconto — il pagamento avviene sul posto
```

### Sequenza: abbonamento Stripe

```mermaid
sequenceDiagram
    actor T as Titolare
    participant B as /app/billing (Server Action)
    participant S as Stripe
    participant W as /api/webhooks/stripe
    participant DB as Supabase

    T->>B: "Abbonati ora"
    B->>S: Checkout Session (subscription, trial residuo)
    S-->>T: pagina di pagamento Stripe
    T->>S: paga (carta, SEPA, ...)
    S->>W: checkout.session.completed / invoice.paid (firma verificata)
    W->>DB: subscriptions.status = active
    Note over T,DB: rinnovi, insoluti e disdette arrivano via webhook;<br/>la gestione self-service passa dal Customer Portal
```

## 📂 Struttura del progetto

```
src/
├── app/
│   ├── page.tsx              # landing bilingue
│   ├── [slug]/               # pagina pubblica: prenotazione + piani + prodotti
│   ├── annulla/[id]/         # annullamento via cancel_token
│   ├── app/                  # pannello (agenda, servizi/prodotti, piani, team, orari, report, impostazioni)
│   │   ├── settings/notifiche/ # notifiche push per dispositivo (Web Notifications API)
│   │   └── billing/          # abbonamento Stripe (checkout + portal)
│   └── api/
│       ├── public/           # disponibilità + prenotazioni (server = autorità)
│       ├── webhooks/stripe/  # ciclo di vita dell'abbonamento
│       └── cron/reminders/   # promemoria 24h (Vercel Cron)
├── components/               # selettore lingua, chat di supporto, form auth
└── lib/
    ├── i18n/                 # it/en via cookie (server + client + messaggi actions)
    ├── availability/         # motore slot (turni ∩ orari − pause − occupati)
    ├── billing/              # piano, trial, politica di accesso
    ├── dates/ money/         # Intl it-IT/en-GB, EUR in centesimi
    └── supabase/ stripe/     # client tipizzati (session / admin / stripe)
supabase/migrations/          # schema completo + RLS + hardening (14 migrazioni)
```

## 🚀 Avvio locale

```bash
npm install
cp .env.example .env.local    # compila le chiavi (vedi tabella)
npx supabase link --project-ref <ref> && npx supabase db push
npm run dev                   # http://localhost:7778
```

| Variabile | Descrizione |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | progetto Supabase |
| `SUPABASE_SECRET_KEY` | service role — solo server |
| `NEXT_PUBLIC_SITE_URL` | `https://agendaeasy.it` in produzione |
| `STRIPE_SECRET_KEY` / `STRIPE_PRICE_ID` / `STRIPE_WEBHOOK_SECRET` | abbonamento SaaS |
| `RESEND_API_KEY` / `EMAIL_FROM` | e-mail transazionali |
| `CRON_SECRET` | protegge il cron dei promemoria |
| `DEMO_EMAIL` / `DEMO_PASSWORD` | conta demo permanente, **solo server** |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | dominio Plausible; vuoto = nessuna analisi. Lo script parte solo col consenso |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | anti-bot su accesso, registrazione e recupero password. Senza una delle due, il flusso resta aperto. La demo non lo usa |

Webhook Stripe in locale: `stripe listen --forward-to localhost:7778/api/webhooks/stripe`

## 🎭 Conta demo (non scade)

Utente fisso per mostrare il prodotto: attività **Studio Anna** (`/studio-anna`), già con servizi, prodotti, piani, orari, clienti e prenotazioni. È `comped`: niente prova che finisce e niente blocco Stripe.

- E-mail: `demo@agendaeasy.it` (o il valore di `DEMO_EMAIL`)
- Password: solo nella variabile **`DEMO_PASSWORD`** (`.env.local` in locale, variabili d'ambiente su Vercel). Non sta nel codice e non arriva al browser.
- L'accesso è il login normale (e-mail e password). Il pulsante in home è stato tolto.

Creare o **resettare** i dati di esempio (ricrea prenotazioni e reimposta la password, non cancella l'utente):

```bash
node scripts/seed-demo.mjs
```

In alternativa, nel SQL editor di Supabase: apri `supabase/seed-demo.sql`, sostituisci `__DEMO_PASSWORD__` e eseguilo. È idempotente.

In produzione: impostare `DEMO_EMAIL`, `DEMO_PASSWORD` e `SUPABASE_SECRET_KEY` sull'ambiente, poi lanciare lo script una volta puntando a quel progetto Supabase. `supabase/seed.sql` è una vecchia vetrina senza login: la conta da mostrare ai clienti è questa.

## Pagine legali e cookie

Termini (`/termini`), privacy (`/privacy`) e cookie (`/cookie`) sono bilingui. I dati della società sono segnaposto in `src/lib/legal.ts` (`[RAGIONE SOCIALE]`, `[P. IVA]`, `[SEDE LEGALE]`, `[EMAIL DI CONTATTO]`, `[PEC]`, `[FORO COMPETENTE]`). Vanno compilati e **i testi rivisti da un professionista** prima della pubblicazione.

Il banner (accetta / rifiuta / personalizza) salva la scelta per 6 mesi nel cookie `ae-consent`. Lo script Plausible parte solo con il consenso «Misurazione» e solo se `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` è impostato. Vuoto = nessuna analisi.

## 🔒 Sicurezza

- **RLS per tenant** su ogni tabella + grant a colonne per `anon` (i telefoni e i dati dei clienti non sono mai leggibili pubblicamente)
- **Il server è l'autorità**: prezzi, durate e disponibilità ricalcolati sempre lato server; prenotazioni concorrenti risolte da un exclusion constraint Postgres
- **Webhook Stripe** verificato sulla firma del body raw, fail-closed senza secret
- **Annullamento** autenticato da token segreto per prenotazione, con limite 2h
- Header di sicurezza (HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy)

## 🗺️ Roadmap

Consulta le [Issues](../../issues) per la roadmap: IVA automatica con Stripe Tax, rate limiting, CSP, test E2E in CI e altro.

## 📄 Licenza

[MIT](LICENSE) — Sviluppato da **[Kallebe Gallo](https://github.com/kallebesiqueira-dev)**

---

<div align="center">

**Built by [Kallebe Gallo](https://github.com/kallebesiqueira-dev)** · Full-Stack AI Engineer · co-founder of [CTRL Agency](https://ctrlagency.dev)

If you find this project useful, please ⭐ **star the repo** and [**follow me on GitHub**](https://github.com/kallebesiqueira-dev) for more.

[Portfolio](https://kallebegallo.ctrlagency.dev) · [LinkedIn](https://www.linkedin.com/in/kallebe-gallo-a55b01211) · [Email](mailto:kallebesiqueira@gmail.com)

</div>
