"use client";

/**
 * Fluxo público de reserva em etapas. Mobile-first — o link será aberto
 * majoritariamente pelo WhatsApp/Instagram do negócio.
 *
 * O servidor é a autoridade: esta UI só coleta escolhas; disponibilidade e
 * valores são sempre recalculados em /api/public/*.
 */

import { useMemo, useState } from "react";
import Image from "next/image";
import type {
  AvailableSlot,
  BookingResult,
  PublicBusinessProfile,
  PublicPlan,
  PublicProduct,
  PublicService,
} from "@/types/database";
import { IconBag, IconCheck, IconChevronDown, IconChevronRight, IconScissors, IconTicket } from "@/components/icons";
import { brandInk } from "@/lib/brand";
import { formatDateTimeInTz, formatTimeInTz, todayInTz } from "@/lib/dates";
import { formatEUR } from "@/lib/money";
import { mediaUrl } from "@/lib/storage";
import { whatsappUrl } from "@/lib/phone";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/language-switcher";

/** Janela máxima de agendamento futuro. Decisão de produto: 30 dias. */
const MAX_ADVANCE_DAYS = 30;

type Step = "service" | "professional" | "datetime" | "details" | "done";

interface DayOption {
  dateISO: string; // AAAA-MM-DD no fuso do negócio
  weekdayLabel: string; // "seg."
  dayLabel: string; // "14/10"
}

function buildDayOptions(timezone: string, tr: Tr): DayOption[] {
  const todayISO = todayInTz(timezone);
  const [y, m, d] = todayISO.split("-").map(Number);
  const days: DayOption[] = [];
  for (let i = 0; i < MAX_ADVANCE_DAYS; i++) {
    const date = new Date(Date.UTC(y, m - 1, d + i, 12));
    const dateISO = date.toISOString().slice(0, 10);
    days.push({
      dateISO,
      weekdayLabel: new Intl.DateTimeFormat(tr.locale, {
        weekday: "short",
        timeZone: "UTC",
      }).format(date),
      dayLabel: new Intl.DateTimeFormat(tr.locale, {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
      }).format(date),
    });
  }
  return days;
}

const ERROR_MESSAGES = perLang((tr: Tr): Record<string, string> => ({
  slot_unavailable: tr("Questo orario è appena stato preso. Scegline un altro.", "This time has just been taken. Pick another one."),
  slot_taken: tr("Questo orario è appena stato preso. Scegline un altro.", "This time has just been taken. Pick another one."),
  slot_in_past: tr("Questo orario è già passato. Scegline un altro.", "This time has already passed. Pick another one."),
  invalid_input: tr("Controlla nome e telefono e riprova.", "Check your name and phone and try again."),
  too_many_bookings:
    tr("Hai già troppe prenotazioni future in questa attività. Annullane una o contatta l'attività.", "You already have too many upcoming bookings here. Cancel one or contact the business."),
  rate_limited: tr("Troppi tentativi di seguito. Aspetta qualche minuto e riprova.", "Too many attempts in a row. Wait a few minutes and try again."),
}));

export function BookingFlow({ profile }: { profile: PublicBusinessProfile }) {
  const tr = useT();
  const [step, setStep] = useState<Step>("service");
  const [service, setService] = useState<PublicService | null>(null);
  /** undefined = ainda não escolhido; null = "qualquer disponível" */
  const [professionalId, setProfessionalId] = useState<string | null | undefined>();
  const [dateISO, setDateISO] = useState<string | null>(null);
  const [slots, setSlots] = useState<AvailableSlot[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BookingResult | null>(null);

  const dayOptions = useMemo(() => buildDayOptions(profile.timezone, tr), [profile.timezone, tr]);

  /** Chamado em handlers (clique no dia / retry), nunca em efeitos. */
  async function loadSlots(date: string, forProfessionalId = professionalId) {
    if (!service) return;
    setSlotsLoading(true);
    setSlots(null);
    setSelectedSlot(null);
    try {
      const params = new URLSearchParams({
        business_slug: profile.slug,
        service_id: service.id,
        date,
      });
      if (forProfessionalId) params.set("professional_id", forProfessionalId);
      const res = await fetch(`/api/public/availability?${params}`);
      const json = await res.json();
      setSlots(res.ok ? json.slots : []);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }

  /** Reset ao trocar serviço/profissional: slots antigos ficam inválidos. */
  function resetDateSelection() {
    setDateISO(null);
    setSlots(null);
    setSelectedSlot(null);
  }

  // Slots deduplicados por horário (vários profissionais livres no mesmo
  // horário viram uma opção só quando "qualquer disponível").
  const timeOptions = useMemo(() => {
    if (!slots) return [];
    const seen = new Map<string, AvailableSlot>();
    for (const s of slots) {
      if (!seen.has(s.starts_at)) seen.set(s.starts_at, s);
    }
    return [...seen.values()];
  }, [slots]);

  async function submit() {
    if (!service || !dateISO || !selectedSlot) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/public/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_slug: profile.slug,
          service_id: service.id,
          professional_id: professionalId ?? null,
          date: dateISO,
          start_time: formatTimeInTz(selectedSlot.starts_at, profile.timezone),
          customer_name: name,
          customer_phone: phone,
          customer_email: email.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const message =
          ERROR_MESSAGES(tr)[json.error] ?? tr("Prenotazione non riuscita. Riprova.", "Couldn't complete the booking. Please try again.");
        setError(message);
        if (json.error === "slot_unavailable" || json.error === "slot_taken") {
          setStep("datetime");
          if (dateISO) loadSlots(dateISO);
        }
        return;
      }
      setResult(json.booking);
      setStep("done");
    } catch {
      setError(tr("Connessione assente. Controlla internet e riprova.", "Connection failed. Check your internet and try again."));
    } finally {
      setSubmitting(false);
    }
  }

  const brandStyle = {
    "--brand": profile.brand_primary,
    "--brand-ink": brandInk(profile.brand_primary),
  } as React.CSSProperties;

  return (
    <div style={brandStyle} className="min-h-dvh bg-zinc-100 text-zinc-900">
      {/* Header estilo LinkedIn: card com capa em proporção fixa (mesma
          moldura em mobile/tablet/desktop), avatar sobrepondo a borda e
          bloco de identidade separado da foto. */}
      <header className="mx-auto w-full max-w-md px-4 pt-4 sm:max-w-lg sm:pt-6 lg:max-w-2xl">
        <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
          <div className="relative aspect-[5/2] w-full bg-[var(--brand)] sm:aspect-[3/1]">
            {profile.cover_path ? (
              <Image
                src={mediaUrl(profile.cover_path)!}
                alt=""
                aria-hidden
                fill
                priority
                quality={90}
                sizes="(max-width: 640px) 100vw, 576px"
                // Capa estilo Facebook: preenche toda a moldura em qualquer
                // tela, cortando o excesso. cover_position controla o foco.
                className="object-cover"
                style={{ objectPosition: `50% ${profile.cover_position}%` }}
              />
            ) : (
              // brilho decorativo sobre a cor da marca
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(60% 120% at 85% -20%, rgba(255,255,255,0.25), transparent 60%), radial-gradient(40% 80% at 0% 100%, rgba(0,0,0,0.18), transparent 60%)",
                }}
              />
            )}
            <div className="absolute top-3 right-3 z-10">
              <LanguageSwitcher current={tr.lang} variant="dark" />
            </div>
          </div>
          {/* fio com a cor da marca separando capa e identidade */}
          <div
            aria-hidden
            className="h-1 bg-gradient-to-r from-[var(--brand)] via-[var(--brand)]/35 to-transparent"
          />
          {/* relative: sem isso o <Image fill> da capa (absoluto) pinta por
              cima do avatar que sobrepõe a borda — o logo aparecia cortado */}
          <div className="relative px-5 pb-5 sm:px-6">
            <div className="flex items-end justify-between gap-3">
              {profile.logo_path ? (
                <Image
                  src={mediaUrl(profile.logo_path)!}
                  alt={profile.name}
                  width={96}
                  height={96}
                  quality={90}
                  className="-mt-10 size-20 shrink-0 rounded-2xl bg-white object-cover shadow-md ring-4 ring-white sm:-mt-12 sm:size-24"
                />
              ) : (
                <div className="-mt-10 flex size-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-ink)] text-3xl font-bold text-white shadow-md ring-4 ring-white sm:-mt-12 sm:size-24">
                  {profile.name.charAt(0).toUpperCase()}
                </div>
              )}
              <span className="mb-1 whitespace-nowrap rounded-full bg-[var(--brand)]/10 px-3 py-1 text-xs font-medium text-[var(--brand-ink)]">
                {tr("Prenotazione online", "Online booking")}
              </span>
            </div>
            <h1 className="mt-3 truncate text-2xl font-bold sm:text-3xl">
              {profile.name}
            </h1>
            {profile.address && (
              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-zinc-500">
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="size-4 shrink-0 text-[var(--brand-ink)]"
                >
                  <path
                    fillRule="evenodd"
                    d="M9.69 18.933l.003.001a.75.75 0 00.614 0l.003-.001.018-.008a5.741 5.741 0 00.281-.14c.186-.096.446-.24.757-.433.62-.384 1.445-.966 2.274-1.765C15.302 14.988 17 12.493 17 9.5a7 7 0 10-14 0c0 2.992 1.698 5.488 3.355 7.087a15.1 15.1 0 002.273 1.765 11.842 11.842 0 001.062.573l.018.008zM10 11.25a1.75 1.75 0 100-3.5 1.75 1.75 0 000 3.5z"
                    clipRule="evenodd"
                  />
                </svg>
                <span className="truncate">{profile.address}</span>
              </p>
            )}
            <a
              href={`/${profile.slug}/account`}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--brand)]/10 px-4 py-2 text-sm font-semibold text-[var(--brand-ink)] ring-1 ring-[var(--brand)]/20 transition-colors hover:bg-[var(--brand)]/15"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20c.8-3.4 3.5-5.5 7-5.5s6.2 2.1 7 5.5" />
              </svg>
              {tr("Il mio account", "My account")}
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md px-4 pb-16 pt-4 sm:max-w-lg lg:max-w-2xl">
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-7">
          {step === "service" && (
            <Catalog
              profile={profile}
              onPickService={(s) => {
                setService(s);
                resetDateSelection();
                setStep(profile.professionals.length > 1 ? "professional" : "datetime");
                if (profile.professionals.length === 1) setProfessionalId(profile.professionals[0].id);
              }}
            />
          )}

          {step === "professional" && service && (
            <StepShell
              title={tr(`Scegli il professionista`, `Choose a professional`)}
              onBack={() => setStep("service")}
            >
              <ul className="space-y-2">
                <li>
                  <ChoiceButton
                    label={tr("Chiunque sia libero", "Anyone available")}
                    sublabel={tr("Più orari liberi", "More free times")}
                    onClick={() => {
                      setProfessionalId(null);
                      resetDateSelection();
                      setStep("datetime");
                    }}
                  />
                </li>
                {profile.professionals.map((p) => (
                  <li key={p.id}>
                    <ChoiceButton
                      label={p.display_name}
                      imageUrl={mediaUrl(p.image_path)}
                      onClick={() => {
                        setProfessionalId(p.id);
                        resetDateSelection();
                        setStep("datetime");
                      }}
                    />
                  </li>
                ))}
              </ul>
            </StepShell>
          )}

          {step === "datetime" && service && (
            <StepShell
              title={tr("Scegli giorno e orario", "Choose date and time")}
              onBack={() =>
                setStep(profile.professionals.length > 1 ? "professional" : "service")
              }
            >
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                {dayOptions.map((d) => (
                  <button
                    key={d.dateISO}
                    type="button"
                    onClick={() => {
                      setDateISO(d.dateISO);
                      loadSlots(d.dateISO);
                    }}
                    className={`flex w-14 shrink-0 flex-col items-center rounded-2xl border py-2.5 text-sm transition-all sm:w-16 ${
                      dateISO === d.dateISO
                        ? "border-transparent bg-[var(--brand-ink)] text-white shadow-md"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-[var(--brand-ink)]"
                    }`}
                  >
                    <span className="capitalize">{d.weekdayLabel.replace(".", "")}</span>
                    <span className="font-semibold">{d.dayLabel}</span>
                  </button>
                ))}
              </div>

              {!dateISO && (
                <p className="py-6 text-center text-sm text-zinc-500">
                  {tr("Scegli un giorno per vedere gli orari.", "Pick a day to see the times.")}
                </p>
              )}
              {dateISO && slotsLoading && (
                <p className="py-6 text-center text-sm text-zinc-500">
                  {tr("Cerco gli orari…", "Looking for times…")}
                </p>
              )}
              {dateISO && !slotsLoading && slots && timeOptions.length === 0 && (
                <p className="py-6 text-center text-sm text-zinc-500">
                  {tr("Nessun orario libero in questo giorno. Prova un'altra data.", "No free times on this day. Try another date.")}
                </p>
              )}
              {dateISO && !slotsLoading && timeOptions.length > 0 && (
                <div className="grid grid-cols-4 gap-2 pt-2 sm:grid-cols-5 lg:grid-cols-6">
                  {timeOptions.map((slot) => (
                    <button
                      key={slot.starts_at}
                      type="button"
                      onClick={() => {
                        setSelectedSlot(slot);
                        setStep("details");
                      }}
                      className="rounded-xl border border-zinc-200 py-2.5 text-sm font-medium transition-all hover:-translate-y-0.5 hover:border-[var(--brand-ink)] hover:text-[var(--brand-ink)] hover:shadow-sm"
                    >
                      {formatTimeInTz(slot.starts_at, profile.timezone)}
                    </button>
                  ))}
                </div>
              )}
            </StepShell>
          )}

          {step === "details" && service && selectedSlot && (
            <StepShell title={tr("I tuoi dati", "Your details")} onBack={() => setStep("datetime")}>
              <Summary
                serviceName={service.name}
                when={formatDateTimeInTz(selectedSlot.starts_at, profile.timezone, tr.lang)}
                priceMinor={service.price_minor}
              />
              <form
                className="mt-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{tr("Nome", "Name")}</span>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 outline-none focus:border-[var(--brand-ink)]"
                    placeholder={tr("Il tuo nome", "Your name")}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">
                    {tr("WhatsApp / cellulare", "WhatsApp / mobile")}
                  </span>
                  <input
                    required
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 outline-none focus:border-[var(--brand-ink)]"
                    placeholder="333 123 4567"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium">
                    {tr("E-mail", "E-mail")} <span className="text-zinc-400">{tr("(facoltativa)", "(optional)")}</span>
                  </span>
                  <input
                    type="email"
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 outline-none focus:border-[var(--brand-ink)]"
                    placeholder={tr("Per ricevere il promemoria", "To get a reminder")}
                  />
                </label>

                <p className="rounded-xl bg-zinc-50 px-3 py-2.5 text-sm text-zinc-600">
                  {tr("Prenotazione confermata subito. Paghi", "Booking confirmed instantly. You pay")}{" "}
                  <strong>{tr("sul posto", "on site")}</strong>{tr(", in contanti o con carta.", ", in cash or by card.")}
                </p>

                {error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[var(--brand-ink)] py-3 font-semibold text-white disabled:opacity-60"
                >
                  {submitting ? tr("Prenotazione in corso…", "Booking…") : tr("Prenota questo orario", "Book this time")}
                </button>
              </form>
            </StepShell>
          )}

          {step === "done" && service && result && (
            <div className="py-2 text-center">
              <p className="text-3xl">✅</p>
              <h2 className="mt-2 text-lg font-bold">{tr("Prenotazione confermata!", "Booking confirmed!")}</h2>
              <p className="mt-1 text-sm text-zinc-600">
                {service.name} ·{" "}
                {formatDateTimeInTz(result.starts_at, profile.timezone, tr.lang)}
              </p>

              <div className="mt-4 rounded-xl bg-zinc-50 p-4 text-left text-sm">
                {result.service_price_minor != null && (
                  <p className="font-semibold">
                    {tr("Totale:", "Total:")} {formatEUR(result.service_price_minor)}
                  </p>
                )}
                <p className={result.service_price_minor != null ? "mt-1 text-zinc-600" : "text-zinc-600"}>
                  {tr("Paghi sul posto, direttamente all'attività: contanti o carta.", "You pay on site, directly to the business: cash or card.")}
                </p>
              </div>

              {profile.whatsapp && (
                <a
                  href={whatsappUrl(
                    profile.whatsapp,
                    tr(
                      `Ciao! Sono ${name}. Ho appena prenotato ${service.name} per ${formatDateTimeInTz(result.starts_at, profile.timezone, tr.lang)}.`,
                      `Hi! I'm ${name}. I've just booked ${service.name} for ${formatDateTimeInTz(result.starts_at, profile.timezone, tr.lang)}.`
                    )
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 block w-full rounded-xl bg-[#25D366] py-3 font-semibold text-white"
                >
                  {tr("Avvisa su WhatsApp", "Let them know on WhatsApp")}
                </a>
              )}

              {result.cancel_token && (
                <p className="mt-4 text-xs text-zinc-400">
                  {tr("Un imprevisto?", "Change of plans?")}{" "}
                  <a
                    href={`/annulla/${result.appointment_id}?t=${result.cancel_token}`}
                    className="underline"
                  >
                    {tr("Annulla questa prenotazione", "Cancel this booking")}
                  </a>{" "}
                  {tr("(fino a 2 ore prima).", "(up to 2 hours before).")}
                </p>
              )}
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-zinc-400">
          {tr("Prenotazioni con Agenda Easy", "Bookings by Agenda Easy")}
        </p>
      </main>
    </div>
  );
}

type Section = "servicos" | "planos" | "produtos";
/** Quantos itens aparecem antes de "Ver todos": a página cabe na tela. */
const VISIBLE = 6;

/**
 * Vitrine do negócio em abas: um toque troca entre serviços, planos e produtos,
 * sem uma página comprida. Só aparecem as abas que têm algo cadastrado.
 */
function Catalog({
  profile,
  onPickService,
}: {
  profile: PublicBusinessProfile;
  onPickService: (service: PublicService) => void;
}) {
  const tr = useT();
  const { services, plans, products, whatsapp } = profile;
  const tabs = [
    { key: "servicos" as const, label: tr("Servizi", "Services"), count: services.length, Icon: IconScissors },
    { key: "planos" as const, label: tr("Piani", "Plans"), count: plans.length, Icon: IconTicket },
    { key: "produtos" as const, label: tr("Prodotti", "Products"), count: products.length, Icon: IconBag },
  ].filter((t) => t.key === "servicos" || t.count > 0);
  const [section, setSection] = useState<Section>("servicos");

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.findIndex((t) => t.key === section) + step + tabs.length) % tabs.length].key;
    setSection(next);
    document.getElementById(`aba-${next}`)?.focus();
  }

  return (
    <div>
      {tabs.length > 1 && (
        <div role="tablist" aria-label={tr("Cosa cerchi?", "What are you looking for?")} onKeyDown={onKeyDown} className="mb-5 flex gap-1 rounded-2xl bg-zinc-100 p-1">
          {tabs.map(({ key, label, Icon }) => (
            <button
              key={key}
              id={`aba-${key}`}
              type="button"
              role="tab"
              aria-selected={section === key}
              aria-controls="vitrine"
              tabIndex={section === key ? 0 : -1}
              onClick={() => setSection(key)}
              className={`flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-semibold transition-colors ${
                section === key ? "bg-[var(--brand-ink)] text-white shadow-md" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Icon size={18} className="hidden min-[360px]:block" />
              {label}
            </button>
          ))}
        </div>
      )}

      <div
        id="vitrine"
        role={tabs.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={tabs.length > 1 ? `aba-${section}` : undefined}
      >
        {section === "servicos" && <ServiceList services={services} onPick={onPickService} />}
        {section === "planos" && <PlanList plans={plans} whatsapp={whatsapp} businessName={profile.name} />}
        {section === "produtos" && <ProductList products={products} whatsapp={whatsapp} />}
      </div>
    </div>
  );
}

function SectionTitle({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-sm text-zinc-500">{hint}</p>
    </div>
  );
}

/** Mostra os primeiros itens e um botão para abrir o resto. */
function useCollapsed<T>(items: T[]) {
  const tr = useT();
  const [all, setAll] = useState(false);
  return {
    visible: all ? items : items.slice(0, VISIBLE),
    toggle:
      items.length > VISIBLE ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-3 min-h-11 w-full rounded-xl bg-[var(--brand)]/10 text-sm font-semibold text-[var(--brand-ink)]"
        >
          {all ? tr("Mostra meno", "Show less") : tr(`Vedi tutti (${items.length})`, `See all (${items.length})`)}
        </button>
      ) : null,
  };
}

function ServiceList({ services, onPick }: { services: PublicService[]; onPick: (s: PublicService) => void }) {
  const tr = useT();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const { visible, toggle } = useCollapsed(services);
  const list = q ? services.filter((s) => `${s.name} ${s.description ?? ""}`.toLowerCase().includes(q)) : visible;

  if (services.length === 0) {
    return <p className="py-6 text-center text-sm text-zinc-500">{tr("Nessun servizio disponibile al momento.", "No services available right now.")}</p>;
  }
  return (
    <>
      <SectionTitle title={tr("Scegli il servizio", "Choose a service")} hint={tr("Tocca per vedere gli orari liberi.", "Tap to see free times.")} />
      {services.length > VISIBLE + 2 && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={tr("Cerca un servizio", "Search services")}
          placeholder={tr("Cerca un servizio…", "Search services…")}
          className="mb-3 min-h-11 w-full rounded-xl border border-zinc-200 px-4 outline-none focus:border-[var(--brand-ink)]"
        />
      )}
      <ul className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200">
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s)} className="flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-zinc-50 sm:px-4">
              {s.image_path ? (
                <Image src={mediaUrl(s.image_path)!} alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl object-cover" />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[var(--brand)]/10 text-[var(--brand-ink)]">
                  <IconScissors size={22} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{s.name}</span>
                <span className="line-clamp-2 text-[13px] text-zinc-500">
                  {s.duration_minutes} min{s.description ? ` · ${s.description}` : ""}
                </span>
              </span>
              {s.price_minor != null && <span className="shrink-0 font-bold tabular-nums">{formatEUR(s.price_minor)}</span>}
              <IconChevronRight size={18} className="shrink-0 text-[var(--brand-ink)]" />
            </button>
          </li>
        ))}
      </ul>
      {q && list.length === 0 && <p className="py-6 text-center text-sm text-zinc-500">{tr("Nessun servizio con questo nome.", "No service with that name.")}</p>}
      {!q && toggle}
    </>
  );
}


/** Planos e promoções: a linha mostra nome e preço; o toque abre os detalhes. */
function PlanList({ plans, whatsapp, businessName }: { plans: PublicPlan[]; whatsapp: string | null; businessName: string }) {
  const tr = useT();
  const { visible, toggle } = useCollapsed(plans);
  return (
    <>
      <SectionTitle title={tr("Piani e promozioni", "Plans and promotions")} hint={tr("Tocca un piano per vedere cosa include.", "Tap a plan to see what's included.")} />
      <ul className="space-y-2.5">
        {visible.map((p, i) => (
          <li key={p.id}>
            <details name="planos" open={i === 0} className="group rounded-2xl border border-zinc-200 open:border-[var(--brand-ink)]">
              <summary className="flex min-h-16 list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold break-words">{p.name}</span>
                    {p.badge && <span className="rounded-full bg-[var(--brand-ink)] px-2 py-0.5 text-[11px] font-semibold text-white">{p.badge}</span>}
                  </span>
                  {p.price_minor !== null && (
                    <span className="mt-0.5 block font-bold tabular-nums">
                      {formatEUR(p.price_minor)}
                      {p.price_suffix && <span className="text-sm font-normal text-zinc-500"> {p.price_suffix}</span>}
                    </span>
                  )}
                </span>
                <IconChevronDown size={20} className="shrink-0 text-[var(--brand-ink)] transition-transform group-open:rotate-180" />
              </summary>
              <div className="border-t border-zinc-200 px-4 py-3.5">
                {p.description && <p className="text-sm text-zinc-600">{p.description}</p>}
                {p.features.length > 0 && (
                  <ul className="mt-2 space-y-1.5 text-sm text-zinc-700">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <IconCheck size={16} className="mt-0.5 shrink-0 text-[var(--brand-ink)]" />
                        <span className="min-w-0 break-words">{f}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {whatsapp ? (
                  <a
                    href={whatsappUrl(whatsapp, tr(`Ciao! Mi interessa il piano "${p.name}" di ${businessName}.`, `Hi! I'm interested in the "${p.name}" plan at ${businessName}.`))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3.5 flex min-h-11 items-center justify-center rounded-xl bg-[var(--brand-ink)] px-4 text-sm font-semibold text-white"
                  >
                    {tr("Voglio questo piano", "I want this plan")}
                  </a>
                ) : (
                  <p className="mt-3 text-sm text-zinc-500">{tr("Contatta l'attività per attivarlo.", "Contact the business to get it.")}</p>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
      {toggle}
    </>
  );
}

/** Produtos à venda no local, em grade. */
function ProductList({ products, whatsapp }: { products: PublicProduct[]; whatsapp: string | null }) {
  const tr = useT();
  const { visible, toggle } = useCollapsed(products);
  return (
    <>
      <SectionTitle title={tr("Prodotti", "Products")} hint={whatsapp ? tr("Ordina su WhatsApp e ritira sul posto.", "Order on WhatsApp and pick up on site.") : tr("In vendita sul posto.", "On sale on site.")} />
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {visible.map((p) => (
          <li key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200">
            {p.image_path ? (
              <Image src={mediaUrl(p.image_path)!} alt="" width={480} height={480} sizes="(min-width: 640px) 200px, 45vw" className="aspect-square w-full border-b border-zinc-100 bg-white object-contain p-2.5" />
            ) : (
              <span className="grid aspect-square w-full place-items-center bg-[var(--brand)]/10 text-[var(--brand-ink)]"><IconBag size={34} /></span>
            )}
            <div className="flex flex-1 flex-col p-3">
              <p className="text-sm font-semibold break-words">{p.name}</p>
              {p.description && <p className="line-clamp-2 text-xs text-zinc-500">{p.description}</p>}
              <p className="mt-1 mb-2.5 font-bold tabular-nums">{formatEUR(p.price_minor)}</p>
              {whatsapp && (
                <a
                  href={whatsappUrl(whatsapp, tr(`Ciao! Vorrei il prodotto "${p.name}" (${formatEUR(p.price_minor)}).`, `Hi! I'd like the product "${p.name}" (${formatEUR(p.price_minor)}).`))}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={tr(`Ordina ${p.name} su WhatsApp`, `Order ${p.name} on WhatsApp`)}
                  className="mt-auto flex min-h-11 items-center justify-center rounded-xl border border-[var(--brand-ink)] px-2 text-[13px] font-semibold text-[var(--brand-ink)] transition-colors hover:bg-[var(--brand-ink)] hover:text-white"
                >
                  {tr("Ordina", "Order")}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      {toggle}
    </>
  );
}

function StepShell({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack?: () => void;
  children: React.ReactNode;
}) {
  const tr = useT();
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={tr("Indietro", "Back")}
            className="rounded-lg px-2 py-1 text-zinc-500 hover:bg-zinc-100"
          >
            ←
          </button>
        )}
        <h2 className="font-semibold">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function ChoiceButton({
  label,
  sublabel,
  imageUrl,
  onClick,
}: {
  label: string;
  sublabel?: string;
  imageUrl?: string | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border border-zinc-200 px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand-ink)] hover:shadow-md"
    >
      {imageUrl && (
        <Image
          src={imageUrl}
          alt=""
          width={44}
          height={44}
          className="size-11 shrink-0 rounded-full object-cover"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{label}</span>
        {sublabel && (
          <span className="block text-sm text-zinc-500">{sublabel}</span>
        )}
      </span>
    </button>
  );
}

function Summary({
  serviceName,
  when,
  priceMinor,
}: {
  serviceName: string;
  when: string;
  priceMinor: number | null;
}) {
  const tr = useT();
  return (
    <div className="rounded-xl bg-zinc-50 p-3 text-sm">
      <p className="font-medium">{serviceName}</p>
      <p className="text-zinc-600">{when}</p>
      <p className="mt-1 text-zinc-600">
        {priceMinor != null && (
          <>
            {tr("Totale:", "Total:")} <strong>{formatEUR(priceMinor)}</strong> ·{" "}
          </>
        )}
        {tr("Pagamento sul posto", "Pay on site")}
      </p>
    </div>
  );
}
