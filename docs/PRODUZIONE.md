# Messa in produzione

## Passaggio alla versione 2

L'ordine conta: la prima migrazione aggiunge soltanto, la seconda toglie le copie vecchie.

1. Applica `supabase/migrations/20261229000018_versione_2.sql`.
2. Pubblica la nuova versione del sito.
3. Controlla accesso, pannello e una prenotazione di prova.
4. Applica `supabase/migrations/20261229000019_versione_2_pulizia.sql`.

Le attività già registrate mantengono piano, prezzo e accesso, comprese le funzioni Premium.

## Supabase

1. `npx supabase link --project-ref TUO_REF` e `npx supabase db push`.
2. Authentication > URL Configuration: Site URL `https://agendaeasy.it`, Redirect URL `https://agendaeasy.it/auth/callback`.
3. Google: indirizzo di ritorno `https://TUO_REF.supabase.co/auth/v1/callback`.
4. Traduci i modelli e-mail di Auth in Authentication > Email Templates.

## Vercel

Inserisci le variabili di `.env.example`. Il cron giornaliero è in `vercel.json`, quello di ogni ora in `.github/workflows/reminders.yml` (usa lo stesso `CRON_SECRET`, salvato nei secret di GitHub).

## Resend

Verifica il dominio (DKIM e SPF) e imposta `EMAIL_FROM=Agenda Easy <noreply@agendaeasy.it>`.

## Stripe

1. **Chiave:** permessi di scrittura su Customers, Checkout Sessions, Subscriptions, Billing Portal, Products e Prices. Products e Prices servono solo se i prezzi li crea il sito.
2. **Prezzi mensili in EUR:** Pro 9,90 (`STRIPE_PRICE_ID`), Premium 14,90 (`STRIPE_PRICE_PREMIUM`), collaboratore 2,90 (`STRIPE_PRICE_SEAT`). Le variabili che mancano si risolvono per lookup key: `agenda_easy_it_pro_990`, `agenda_easy_it_premium_1490`, `agenda_easy_it_seat_290`. Se la chiave non esiste, il prezzo si crea al primo pagamento. Un prezzo con importo diverso dal listino viene rifiutato.
3. **Webhook** `https://agendaeasy.it/api/webhooks/stripe`, con gli eventi `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Il segreto va in `STRIPE_WEBHOOK_SECRET`.
4. **Customer Portal** attivo.
5. In locale: `stripe listen --forward-to localhost:7778/api/webhooks/stripe`.
6. **IVA:** per il calcolo automatico, attiva Stripe Tax e registra l'azienda prima di accendere `automatic_tax`.

## Controllo finale

Registrazione, onboarding, servizi, team, orari, pubblicazione, prenotazione su `/{slug}`, e-mail di conferma, annullamento dal link, pagamento dell'abbonamento.
