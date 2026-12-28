"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconMail } from "@/components/icons";
import { requestCustomerOtp, verifyCustomerOtp } from "./actions";
import { whatsappUrl } from "@/lib/phone";
import { useT } from "@/lib/i18n/use-lang";

const CODE_LENGTH = 6;
/** Mesmo intervalo que o servidor exige entre dois envios. */
const RESEND_SECONDS = 60;

const BUTTON =
  "flex min-h-12 w-full items-center justify-center rounded-2xl bg-[var(--brand-ink)] px-5 font-semibold text-white transition hover:brightness-110 disabled:opacity-60";
const FIELD = "min-h-12 w-full rounded-2xl! px-4 text-base!";

export function CustomerLogin({ slug, whatsapp }: { slug: string; whatsapp: string | null }) {
  const tr = useT();
  const router = useRouter();
  const [step, setStep] = useState<"id" | "code">("id");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [wait, setWait] = useState(0);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  function request(again = false) {
    setError(null);
    setResent(false);
    startTransition(async () => {
      const r = await requestCustomerOtp({ slug, phone, email });
      if (r.error) return setError(r.error);
      setSentTo(r.email ?? email);
      setCode("");
      setWait(RESEND_SECONDS);
      setResent(again);
      setStep("code");
      codeInput.current?.focus();
    });
  }

  function verify(value: string) {
    setError(null);
    startTransition(async () => {
      const r = await verifyCustomerOtp({ slug, phone, code: value });
      if (r.error) {
        setError(r.error);
        setCode("");
        codeInput.current?.focus();
        return;
      }
      router.refresh();
    });
  }

  function typeCode(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    // Completou (digitando ou colando): entra sozinho.
    if (digits.length === CODE_LENGTH && !pending) verify(digits);
  }

  const errorNote = error && (
    <p role="alert" className="rounded-2xl bg-[var(--bad-bg)] px-4 py-3 text-sm text-[var(--bad)]">{error}</p>
  );

  if (step === "code") {
    return (
      <form
        // Formulário novo (não reaproveita os campos do anterior): o cursor já cai no código.
        key="code"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === CODE_LENGTH) verify(code);
        }}
        className="space-y-5"
      >
        <div>
          <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-[var(--brand)]/12 text-[var(--brand-ink)]">
            <IconMail size={24} />
          </span>
          <h1 className="text-2xl font-bold tracking-tight">{tr("Controlla la tua e-mail", "Check your e-mail")}</h1>
          <p className="mt-1 text-[15px] text-zinc-600">
            {tr("Abbiamo inviato un codice di 6 cifre a", "We've sent a 6-digit code to")} <strong className="[overflow-wrap:anywhere] text-zinc-900">{sentTo}</strong>{tr(". Non lo trovi? Guarda nello spam.", ". Can't find it? Check your spam folder.")}
          </p>
        </div>

        <label className="relative block">
          <span className="sr-only">{tr("Codice di 6 cifre", "6-digit code")}</span>
          <input
            ref={codeInput}
            autoFocus
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => typeCode(e.target.value)}
            readOnly={pending}
            className="peer absolute inset-0 z-10 h-full w-full cursor-text text-base! opacity-0"
          />
          <span
            aria-hidden
            className="grid grid-cols-6 gap-2 [&>*]:border-zinc-200 peer-focus:[&>[data-next]]:border-[var(--brand-ink)] peer-focus:[&>[data-next]]:ring-4 peer-focus:[&>[data-next]]:ring-[var(--brand)]/20"
          >
            {Array.from({ length: CODE_LENGTH }, (_, i) => (
              <span
                key={i}
                data-next={i === Math.min(code.length, CODE_LENGTH - 1) ? "" : undefined}
                className={`grid h-14 place-items-center rounded-2xl border-2 text-2xl font-bold tabular-nums transition ${code[i] ? "bg-[var(--brand)]/8" : "bg-white"}`}
              >
                {code[i] ?? ""}
              </span>
            ))}
          </span>
        </label>

        {errorNote}
        <button type="submit" disabled={pending || code.length < CODE_LENGTH} className={BUTTON}>
          {pending ? tr("Attendi…", "Please wait…") : tr("Accedi", "Sign in")}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
          <button
            type="button"
            onClick={() => {
              setStep("id");
              setError(null);
            }}
            className="min-h-11 font-semibold text-zinc-600 hover:text-zinc-900"
          >
            {tr("Cambia telefono o e-mail", "Change phone or e-mail")}
          </button>
          <button
            type="button"
            disabled={pending || wait > 0}
            onClick={() => request(true)}
            className="min-h-11 font-semibold text-[var(--brand-ink)] tabular-nums disabled:text-zinc-500"
          >
            {wait > 0 ? tr(`Invia di nuovo tra ${wait}s`, `Resend in ${wait}s`) : tr("Invia di nuovo il codice", "Resend code")}
          </button>
        </div>
        <p role="status" className={resent ? "text-center text-sm font-semibold text-[var(--ok)]" : "sr-only"}>
          {resent ? tr("Codice inviato di nuovo ✓", "Code sent again ✓") : ""}
        </p>
      </form>
    );
  }

  return (
    <form
      key="id"
      onSubmit={(e) => {
        e.preventDefault();
        request();
      }}
      className="space-y-5"
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr("Accedi al mio account", "Sign in to my account")}</h1>
        <p className="mt-1 text-[15px] text-zinc-600">{tr("Senza password: ricevi un codice via", "No password: you get a code by")} <span className="whitespace-nowrap">{tr("e-mail", "e-mail")}</span>.</p>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{tr("Il tuo WhatsApp", "Your WhatsApp")}</span>
        <input required type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} className={FIELD} placeholder="333 123 4567" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{tr("E-mail usata nella prenotazione", "E-mail used for your booking")}</span>
        <input required type="email" autoComplete="email" maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} placeholder={tr("tu@esempio.com", "you@example.com")} />
      </label>
      {errorNote}
      <button type="submit" disabled={pending} className={BUTTON}>
        {pending ? tr("Invio in corso…", "Sending…") : tr("Ricevi il codice", "Get the code")}
      </button>

      <details className="group rounded-2xl bg-zinc-100 px-4 text-sm">
        <summary className="flex min-h-12 list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
          {tr("È la prima volta?", "First time here?")}
          <span aria-hidden className="text-lg text-zinc-500 transition-transform group-open:rotate-45">+</span>
        </summary>
        <div className="space-y-2 pb-4 text-zinc-600">
          <p>{tr("Il tuo account si attiva dopo il primo appuntamento. Usa lo stesso telefono e la stessa e-mail della prenotazione.", "Your account opens after your first appointment. Use the same phone and e-mail as in your booking.")}</p>
          <p className="flex flex-wrap gap-x-4">
            <a href={`/${slug}`} className="inline-flex min-h-11 items-center font-semibold text-[var(--brand-ink)]">{tr("Prenota un appuntamento", "Book an appointment")}</a>
            {whatsapp && (
              <a
                href={whatsappUrl(whatsapp, tr("Ciao! Ho bisogno di aiuto per entrare nel mio account.", "Hi! I need help signing in to my account."))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center font-semibold text-[var(--brand-ink)]"
              >
                {tr("Chiedi aiuto su WhatsApp", "Ask for help on WhatsApp")}
              </a>
            )}
          </p>
        </div>
      </details>
    </form>
  );
}
