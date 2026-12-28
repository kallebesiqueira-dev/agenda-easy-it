<div align="center">

<img src="docs/assets/anim/testata.svg" alt="Agenda Easy" width="900">

<img src="docs/assets/anim/frasi.svg" alt="Clients pick a time from your link. The calendar organises itself." width="700">

**Online booking SaaS for salons, barbers, studios and any business that works by appointment.**

Clients choose a service, a professional and a time from the business link. The booking is confirmed on the spot, the owner is notified and the dashboard handles the rest: team, clients, memberships, cashback and finances.

[🇮🇹 Italiano](README.md) · 🇬🇧 English

[![Online](https://img.shields.io/badge/online-agendaeasy.it-7c3aed)](https://agendaeasy.it)
![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=next.js)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-Billing-635bff?logo=stripe&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-deploy-000?logo=vercel)
[![License: MIT](https://img.shields.io/badge/license-MIT-c6ff3d)](LICENSE)

<img src="docs/assets/demo.gif" alt="Demo: a client books on the phone, the owner is notified, the dashboard switches to the dark theme in the business colour and shows the reports" width="900">

<sub>▶️ <a href="docs/assets/demo.mp4">Watch the demo in HD (MP4)</a> · 🌐 <a href="https://agendaeasy.it">Open the site</a></sub>

</div>

<p align="center"><img src="docs/assets/anim/divisore.svg" width="900" alt=""></p>

## <img src="docs/assets/icone/contenuti.svg" height="44" align="absmiddle" alt=""> Contents

- [Why Agenda Easy](#-why-agenda-easy)
- [How it works](#-how-it-works)
- [Screens](#-screens)
- [Features](#-features)
- [Plans](#-plans)
- [Architecture and UML](#-architecture-and-uml)
- [Security](#-security)
- [Tech stack](#-tech-stack)
- [Running locally](#-running-locally)
- [Deploy](#-deploy)
- [Project structure](#-project-structure)
- [License](#-license)

## <img src="docs/assets/icone/perche.svg" height="44" align="absmiddle" alt=""> Why Agenda Easy

| | Agenda Easy | Booking by WhatsApp or on paper |
|---|---|---|
| Making an appointment | ✅ Clients book by themselves, at any hour | ❌ Someone has to answer |
| Two clients at the same time | ✅ Blocked by the database | ⚠️ It happens |
| Reminders | ✅ Automatic e-mail and one-tap WhatsApp | ❌ By hand, one by one |
| Team commissions | ✅ Worked out for you | ❌ Sums at month end |
| Client memberships | ✅ Paid, due and overdue | ❌ Notebook or spreadsheet |
| App for clients | ✅ Not needed: it opens in the browser | — |

- **Made for the front desk.** The dashboard works on phone and computer, and installs on the home screen.
- **In the style of the business.** Logo, cover and colour apply to the page, the dashboard and the dark theme.
- **The money stays with the business.** Appointments are paid on site. Agenda Easy only charges the subscription.

## <img src="docs/assets/icone/como.svg" height="44" align="absmiddle" alt=""> How it works

<p align="center">
  <img src="docs/assets/architettura.gif" alt="Animated architecture: a booking goes through the IP limit, validation, time recalculation and Postgres; a second booking at the same time is refused by the database; scheduled jobs send reminders and Stripe confirms the subscription" width="900">
  <br><sub>▶️ <a href="docs/assets/architettura.mp4">Watch the architecture animation in HD (MP4, in Italian)</a></sub>
</p>

1. **The owner** creates the account, adds services, team and hours, and publishes the page.
2. **The link** `agendaeasy.it/your-business` goes in the Instagram bio or on WhatsApp.
3. **The client** picks a service, a professional and a time. The server checks everything again before saving.
4. **The booking** is confirmed on the spot. The owner gets an e-mail and the time disappears from the page.
5. **The day before**, the e-mail reminder goes out. In the dashboard, the WhatsApp one opens with the message ready.

<details>
<summary><b>Booking sequence diagram (UML)</b></summary>

```mermaid
sequenceDiagram
    actor C as Client
    participant W as Public page
    participant API as POST /api/public/bookings
    participant M as Availability engine
    participant DB as Postgres (create_booking)
    participant E as Resend
    actor T as Owner

    C->>W: picks service, professional and time
    W->>API: sends the booking
    API->>API: IP limit and validation (Zod)
    API->>M: is the time still free?
    M-->>API: times recalculated on the server
    API->>DB: creates the booking
    alt time is free
        DB-->>API: confirmed
        API-->>C: time confirmed
        API-)E: sends the notices
        E-)C: confirmation (if they left an e-mail)
        E-)T: new booking
    else another client got there first
        DB-->>API: slot_taken (appointments_no_overlap)
        API-->>C: 409, pick another time
    end
```

</details>

## <img src="docs/assets/icone/schermate.svg" height="44" align="absmiddle" alt=""> Screens

<p align="center"><img src="docs/assets/schermate/site.webp" alt="Agenda Easy home page" width="900"></p>

### On the phone

<p align="center"><img src="docs/assets/schermate/telefono.webp" alt="Site, client page, client sign-in, dark dashboard and support with Gui" width="900"></p>

### Dashboard, light and dark

| Light | Dark |
|---|---|
| <img src="docs/assets/schermate/agenda.webp" alt="Weekly calendar, light theme"> | <img src="docs/assets/schermate/agenda-scuro.webp" alt="Weekly calendar, dark theme"> |
| <img src="docs/assets/schermate/report.webp" alt="Finances and reports, light theme"> | <img src="docs/assets/schermate/report-scuro.webp" alt="Finances and reports, dark theme"> |

### The dark theme follows the business colour

<p align="center"><img src="docs/assets/schermate/colori.webp" alt="The same dark dashboard in green, blue, red and yellow" width="900"></p>

<details>
<summary><b>More screens</b></summary>

| | |
|---|---|
| <img src="docs/assets/schermate/clienti.webp" alt="Clients"> | <img src="docs/assets/schermate/abbonamenti.webp" alt="Memberships"> |
| <img src="docs/assets/schermate/team.webp" alt="Team"> | <img src="docs/assets/schermate/rewards.webp" alt="Easy Rewards"> |

</details>

<sub>All screens use sample data and are shown in Italian. The interface is also available in English.</sub>

## <img src="docs/assets/icone/funzioni.svg" height="44" align="absmiddle" alt=""> Features

### Client page

- Services, plans and products in tabs, with the business logo, cover and colour
- Only times that are really free are shown
- A link for each professional: `/{business}/{professional}`
- Clients cancel by themselves up to 2 hours before
- **My account:** password-free sign-in with a code by e-mail, to see upcoming appointments, history, memberships and cashback
- Italian and English, with the choice remembered for a year

### Dashboard

| Area | What it does |
|---|---|
| **Calendar** | Day, week and month, by professional. Complete, move, cancel or mark a no-show |
| **Reminders** | Automatic e-mail 24 hours and 2 hours before, and WhatsApp with the message ready |
| **Clients** | Profile with history and total spent. Import CSV, phone contacts (.vcf) or a pasted list |
| **Team** | Shifts, commission and own access: each person sees only their calendar and numbers |
| **Hours** | Opening hours, breaks, Italian holidays and time off, for the business or one professional |
| **Services, products and plans** | Price, duration, photo, stock and counter sales |
| **Memberships** | Recurring client plans: paid, due, overdue and suspended |
| **Reports** | Services, products and memberships, compared with the previous period |
| **Notifications** | Push alerts on the device, with the type and hours you choose |
| **Dark theme** | In the photo menu. Its colours come from the business colour |

### Loyalty (Premium)

- **Cashback:** credit earned when the appointment is completed, with expiry and a balance per client
- **VIP clients:** Bronze, Silver, Gold and Diamond, by spend or number of visits
- **Automations:** shows who stopped coming and whose cashback is about to expire, with one-tap WhatsApp

### Included in every plan

- **Refer a friend:** with 10 subscribed friends, your subscription is free while they stay active
- **Support with Gui:** answers common questions right away and hands over to the team when needed

## <img src="docs/assets/icone/piani.svg" height="44" align="absmiddle" alt=""> Plans

| | Pro | Premium |
|---|---|---|
| **Price** | €9.90/month | €14.90/month |
| **Team member with own access** | + €2.90/month each | Included |
| **Calendar, page, clients, memberships and reports** | ✅ | ✅ |
| **Cashback, VIP clients and automations** | — | ✅ |

**7 days free, no card.** Subscriptions are handled by Stripe. If a charge fails, there are 3 days of grace before access is blocked.

## <img src="docs/assets/icone/architettura.svg" height="44" align="absmiddle" alt=""> Architecture and UML

The diagrams are in [Mermaid](https://mermaid.js.org) and render directly on GitHub.

```mermaid
flowchart LR
    C([Client]) --> PUB
    T([Owner and team]) --> APP

    subgraph V[Vercel · Next.js 16]
        PUB[Public page<br/>and My account]
        APP[Dashboard /app]
        API[Public API<br/>times and bookings]
        CRON[Scheduled jobs<br/>reminders and notices]
        WH[Webhook Stripe]
    end

    subgraph S[Supabase]
        AUTH[Auth<br/>e-mail and Google]
        DB[(Postgres + RLS)]
        ST[Storage<br/>photos and logos]
    end

    PUB --> API
    API --> DB
    APP -->|user session| DB
    APP --> AUTH
    APP --> ST
    CRON --> DB
    WH --> DB
    API -->|notices| R[Resend]
    CRON -->|reminders| R
    APP -->|checkout and management| P[Stripe]
    P -->|payment| WH
    APP -.->|opens the chat, ready| WA[WhatsApp]
    GH[GitHub Actions] -->|every hour| CRON
```

<details>
<summary><b>Data model (ER)</b></summary>

The database has 31 tables. The diagram shows the main ones. Almost all have `business_id`, which keeps each business's data apart.

```mermaid
erDiagram
    auth_users ||--o{ business_members : "signs in as"
    businesses ||--o{ business_members : "has"
    businesses ||--o| subscriptions : "subscribes"
    businesses ||--o{ referrals : "refers"
    businesses ||--o{ professionals : "employs"
    businesses ||--o{ services : "offers"
    businesses ||--o{ customers : "serves"
    businesses ||--o{ business_hours : "opens"
    businesses ||--o{ time_off : "closes"
    businesses ||--o{ products : "sells"
    businesses ||--o{ membership_plans : "defines"

    professionals ||--o{ professional_shifts : "works in"
    professionals ||--o| professional_commissions : "earns"
    professionals ||--o{ team_invites : "is invited by"

    customers ||--o{ appointments : "books"
    professionals ||--o{ appointments : "performs"
    services ||--o{ appointments : "defines"

    customers ||--o{ client_memberships : "joins"
    membership_plans ||--o{ client_memberships : "creates"
    client_memberships ||--o{ membership_payments : "pays"

    appointments ||--o| cashback_credits : "creates"
    customers ||--o{ cashback_credits : "collects"
    customers ||--o{ cashback_redemptions : "redeems"
    customers ||--o{ customer_sessions : "signs in with"

    products ||--o{ product_sales : "records"
    products ||--o{ product_stock_movements : "moves"
```

</details>

<details>
<summary><b>Appointment states</b></summary>

```mermaid
stateDiagram-v2
    [*] --> Confirmed: booked from the link or dashboard
    Confirmed --> Confirmed: move
    Confirmed --> Completed: service done
    Confirmed --> NoShow: did not show up
    Confirmed --> Cancelled: owner, or client up to 2h before
    Completed --> [*]: counts for finances, commission and cashback
    Cancelled --> [*]: the time is free again
    NoShow --> [*]
```

</details>

<details>
<summary><b>Subscription lifecycle</b></summary>

```mermaid
stateDiagram-v2
    [*] --> Trial: creates the account
    Trial --> Active: subscribes with Stripe
    Trial --> Blocked: 7 days without subscribing
    Active --> PastDue: charge failed
    PastDue --> Active: payment received
    PastDue --> Blocked: after 3 days
    Blocked --> Active: payment received
    Active --> Ending: owner cancels
    Ending --> [*]: active until the end of the period
```

</details>

## <img src="docs/assets/icone/sicurezza.svg" height="44" align="absmiddle" alt=""> Security

- **Each business sees only its own data.** RLS on every table. Team members see only their calendar and the clients they serve.
- **No double bookings.** The `appointments_no_overlap` rule refuses overlaps in the database, even with two requests at the same instant.
- **The server doesn't trust the browser.** Price, duration and availability are recalculated for every booking.
- **Against abuse.** Attempt limit per IP, limit on future bookings per phone, and Turnstile on sign-in and sign-up.
- **Client sign-in.** 6-digit code stored as a hash, with expiry and at most 5 attempts.
- **Webhook and scheduled jobs.** Stripe signature checked on the raw body and a token for the cron. Without keys, nothing runs.
- **Protected subscription.** Plan and complimentary access can't be changed from the dashboard.
- **Headers.** HSTS, X-Frame-Options, nosniff, Referrer-Policy and Permissions-Policy.
- **Cookies.** Visit measurement starts only after consent.

## <img src="docs/assets/icone/stack.svg" height="44" align="absmiddle" alt=""> Tech stack

| Layer | Use |
|---|---|
| **Next.js 16 · React 19 · TypeScript** | App Router, Server Components and Server Actions |
| **Tailwind CSS 4** | Interface, light and dark themes |
| **GSAP · Lenis · OGL · [React Bits](https://reactbits.dev)** | Animations, smooth scroll and WebGL effects on the site |
| **Supabase** | Postgres, Auth, RLS and Storage |
| **Zod** | Input validation |
| **Stripe** | Business subscription |
| **Resend** | Confirmation, notice, reminder and sign-in code e-mails |
| **Vercel · GitHub Actions** | Hosting and scheduled jobs |

## <img src="docs/assets/icone/avvio.svg" height="44" align="absmiddle" alt=""> Running locally

You need **Node 20.9+** and **Docker**.

```bash
git clone https://github.com/kallebesiqueira-dev/agenda-easy-it.git
cd agenda-easy-it
npm install
npx supabase start            # local Postgres and Auth, with sample data
cp .env.example .env.local    # fill in the keys shown by the command above
npm run dev                   # http://localhost:7778
```

The sample page is at `http://localhost:7778/barberia-demo`.

<details>
<summary><b>Environment variables</b></summary>

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` · `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project |
| `SUPABASE_SECRET_KEY` | Service key. **Server only** |
| `NEXT_PUBLIC_SITE_URL` | Site address |
| `STRIPE_SECRET_KEY` · `STRIPE_WEBHOOK_SECRET` | Stripe |
| `STRIPE_PRICE_ID` · `STRIPE_PRICE_PREMIUM` · `STRIPE_PRICE_SEAT` | Optional: Pro, Premium and team member prices. If missing, they are found by lookup key and created at the first checkout |
| `RESEND_API_KEY` · `EMAIL_FROM` | E-mail, with a verified domain |
| `CRON_SECRET` | Authorises the scheduled jobs. Required |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` · `TURNSTILE_SECRET_KEY` | Anti-bot. If one is missing, it stays off |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Visit measurement. Empty = off |
| `DEMO_EMAIL` · `DEMO_PASSWORD` | Demo account, used only by the script |

</details>

<details>
<summary><b>Demo account</b></summary>

`node scripts/seed-demo.mjs` creates (or resets) the **Studio Anna** business at `/studio-anna`, with services, products, clients, appointments and a membership. The password lives only in the `DEMO_PASSWORD` variable.

</details>

```bash
npm run lint        # ESLint
npx tsc --noEmit    # types (after the first build)
```

## <img src="docs/assets/icone/deploy.svg" height="44" align="absmiddle" alt=""> Deploy

The full checklist is in [docs/PRODUZIONE.md](docs/PRODUZIONE.md) (Italian).

1. **Supabase:** `npx supabase link` and `npx supabase db push`.
2. **Vercel:** connect the repository and add the variables.
3. **Stripe:** webhook at `https://YOUR-DOMAIN/api/webhooks/stripe` and Customer Portal enabled.
4. **Resend:** verify the sender domain.
5. **Google:** use `https://YOUR-PROJECT.supabase.co/auth/v1/callback` as the redirect address.

## <img src="docs/assets/icone/struttura.svg" height="44" align="absmiddle" alt=""> Project structure

<details>
<summary><b>See the folders</b></summary>

```text
src/
├── app/
│   ├── page.tsx               # site
│   ├── [slug]/                # public page, professional link and My account
│   ├── app/(panel)/           # dashboard: calendar, clients, team, reports…
│   ├── app/billing/           # subscription and Refer a friend
│   ├── annulla/ · invito/     # links sent to clients and team
│   ├── termini/ · privacy/ · cookie/
│   └── api/
│       ├── public/            # free times and bookings
│       ├── cron/              # reminders and notices
│       └── webhooks/stripe/   # subscription payments
├── components/
│   ├── landing/               # site sections
│   ├── panel/                 # dashboard components
│   ├── reactbits/             # React Bits effects
│   └── support-chat.tsx       # support with Gui
└── lib/
    ├── i18n/                  # Italian and English
    ├── availability/          # availability engine
    ├── billing/               # plans, trial, Stripe and referrals
    ├── cashback/ · vip/ · memberships/
    ├── customer-portal/       # client sign-in by code
    ├── notifications/         # e-mail
    └── panel-theme.ts         # light and dark theme
supabase/migrations/           # full database: tables, rules and functions
docs/assets/                   # videos, screens and icons for this README
```

</details>

## <img src="docs/assets/icone/licenza.svg" height="44" align="absmiddle" alt=""> License

[MIT](LICENSE) © Kallebe Siqueira. React Bits components follow [their own license](src/components/reactbits/LICENSE.md).

<div align="center">

<img src="docs/assets/anim/chiusura.svg" alt="Made for people who work by appointment" width="900">

<sub>Built by <a href="https://github.com/kallebesiqueira-dev">Kallebe Gallo</a> · <a href="https://ctrlagency.dev">CTRL Agency</a></sub>

</div>
