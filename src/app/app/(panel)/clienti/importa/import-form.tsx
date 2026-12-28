"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { parseContacts } from "@/lib/contacts-import";
import { importCustomers } from "../actions";
import { plural } from "@/lib/plural";
import { useT } from "@/lib/i18n/use-lang";

const BATCH = 500;
const MAX_BYTES = 5 * 1024 * 1024;

/** Planilhas antigas do Excel saem em Windows-1252, não em UTF-8. */
async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function ImportForm() {
  const tr = useT();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<{ created: number; existing: number } | null>(null);
  const result = useMemo(() => parseContacts(text, tr), [text, tr]);
  const { contacts, skipped, duplicates } = result;

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) {
      return setError(tr("Apri il foglio di calcolo e usa “Salva con nome” o “Scarica” in formato CSV. Oppure copia le colonne e incollale qui sotto.", "Open the spreadsheet and use “Save as” or “Download” as CSV. Or copy the columns and paste them below."));
    }
    if (file.size > MAX_BYTES) return setError(tr("File troppo grande (massimo 5 MB).", "File too large (5 MB maximum)."));
    setText(await readText(file));
    setFileName(file.name);
  }

  async function submit() {
    setError(null);
    let created = 0;
    setProgress(0);
    for (let i = 0; i < contacts.length; i += BATCH) {
      const batch = contacts.slice(i, i + BATCH);
      const r = await importCustomers(batch).catch(() => ({ error: tr("Connessione assente. Riprova.", "No connection. Please try again."), created: undefined }));
      if (r.error) {
        setProgress(null);
        // Repetir é seguro: quem já entrou é ignorado.
        return setError(created > 0 ? tr(`${created} importati prima dell'errore. ${r.error}`, `${created} imported before the error. ${r.error}`) : r.error);
      }
      created += r.created ?? 0;
      setProgress(Math.min(contacts.length, i + BATCH));
    }
    setProgress(null);
    setDone({ created, existing: contacts.length - created });
  }

  if (done) {
    return (
      <section role="status" className="space-y-3 rounded-[22px] bg-card p-5">
        <h3 className="ios-title3">{plural(done.created, tr("cliente importato", "client imported"), tr("clienti importati", "clients imported"))} ✓</h3>
        {done.existing > 0 && (
          <p className="text-sm text-[var(--label-2)]">{done.existing} {tr("erano già presenti e non sono stati modificati.", "were already there and weren't changed.")}</p>
        )}
        <Link href="/app/clienti" className="bg-tint inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold text-white">
          {tr("Vedi clienti", "See clients")}
        </Link>
      </section>
    );
  }

  const busy = progress !== null;
  return (
    <section className="space-y-4 rounded-[22px] bg-card p-4 sm:p-6">
      <div>
        <label className="ui-press flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-[var(--tint-soft)] px-4 text-center text-sm font-semibold text-[var(--tint)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
          {fileName ?? tr("Scegli file (CSV o contatti .vcf)", "Choose file (CSV or .vcf contacts)")}
          <input type="file" accept=".csv,.txt,.vcf,.xls,.xlsx,text/csv,text/vcard,text/plain" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} className="sr-only" />
        </label>
        <p className="mt-2 text-xs text-[var(--label-2)]">
          {tr("Dal telefono: apri Contatti, usa “Esporta” o “Condividi” e scegli qui il file .vcf.", "On your phone: open Contacts, use “Export” or “Share” and choose the .vcf file here.")}
        </p>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Oppure incolla la lista", "Or paste the list")}</span>
        <textarea
          rows={6}
          value={text}
          disabled={busy}
          onChange={(e) => {
            setText(e.target.value);
            setFileName(null);
          }}
          placeholder={"Maria Rossi; 333 123 4567\nLuca Bianchi; 347 765 4321"}
          className="w-full px-3 py-2.5"
        />
      </label>

      {text.trim() !== "" && (
        <div className="rounded-[16px] bg-[var(--fill-2)] p-4 text-sm">
          <p className="font-semibold" aria-live="polite">
            {plural(contacts.length, tr("cliente pronto", "client ready"), tr("clienti pronti", "clients ready"))} {tr("da importare", "to import")}
          </p>
          {duplicates > 0 && <p className="text-[var(--label-2)]">{duplicates === 1 ? tr("1 ripetuto nella lista, contato", "1 repeated in the list, counted") : tr(`${duplicates} ripetuti nella lista, contati`, `${duplicates} repeated in the list, counted`)} {tr("una volta.", "once.")}</p>}
          {contacts.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[var(--label-2)]">
              {contacts.slice(0, 5).map((c) => (
                <li key={c.phone} className="truncate">
                  {c.name} · {c.phone}
                </li>
              ))}
              {contacts.length > 5 && <li>{tr("e altri", "and")} {contacts.length - 5}…</li>}
            </ul>
          )}
          {skipped.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer font-medium text-amber-800">
                {plural(skipped.length, tr("riga", "row"), tr("righe", "rows"))} {tr("senza nome o numero di telefono valido", "without a name or valid phone number")}
              </summary>
              <ul className="mt-1 space-y-0.5 text-[var(--label-2)]">
                {skipped.slice(0, 30).map((s, i) => (
                  <li key={i} className="truncate">{s}</li>
                ))}
                {skipped.length > 30 && <li>{tr("e altri", "and")} {skipped.length - 30}…</li>}
              </ul>
            </details>
          )}
        </div>
      )}

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <button
        type="button"
        onClick={submit}
        disabled={busy || contacts.length === 0}
        className="bg-tint min-h-11 w-full rounded-full px-5 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto"
      >
        {busy ? tr(`Importo ${progress} di ${contacts.length}`, `Importing… ${progress} of ${contacts.length}`) : contacts.length ? tr(`Importa ${plural(contacts.length, tr("cliente", "client"), tr("clienti", "clients"))}`, `Import ${plural(contacts.length, tr("cliente", "client"), tr("clienti", "clients"))}`) : tr("Importa clienti", "Import clients")}
      </button>
      <p className="text-xs text-[var(--label-2)]">
        {tr("Importa solo persone che sono già tue clienti. L'importazione non invia messaggi a nessuno.", "Only import people who are already your clients. Importing doesn't send anyone a message.")}
      </p>
    </section>
  );
}
