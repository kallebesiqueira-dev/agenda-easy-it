/**
 * Aiuto del pannello: video tutorial e passi per configurare l'attività. La vedono sia i
 * gestori sia i collaboratori. La chat di supporto resta nel layout.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { IconCheckCircle, IconChevronRight, IconHelp } from "@/components/icons";
import { Panel } from "@/components/panel/ui";
import { PageHero } from "@/components/page-hero";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return { title: tr("Aiuto — Agenda Easy", "Help — Agenda Easy") };
}

const STEPS = perLang((tr: Tr) => ([
  { href: "/app/settings", label: tr("Impostazioni", "Settings"), desc: tr("Nome, logo, copertina, colore e pubblicazione della pagina", "Name, logo, cover, colour and publishing your page") },
  { href: "/app/services", label: tr("Servizi", "Services"), desc: tr("Cosa offri (prezzo facoltativo) e la durata", "What you offer (price optional) and how long it takes") },
  { href: "/app/professionals", label: "Team", desc: tr("Chi lavora e compare in agenda", "Who works and shows in the calendar") },
  { href: "/app/hours", label: tr("Orari", "Hours"), desc: tr("I giorni e gli orari in cui lavori", "The days and hours you work") },
]));

export default async function AiutoPage() {
  const tr = await getT();
  return (
    <div className="space-y-4">
      <PageHero title={tr("Aiuto", "Help")} subtitle={tr("Impara a usare ogni parte di Agenda Easy", "Learn how to use every part of Agenda Easy")} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel flush icon={IconHelp} title="Video tutorial" subtitle={tr("Tutte le funzioni in tre minuti e mezzo. Puoi attivare i sottotitoli e guardarlo a schermo intero.", "Every feature in three and a half minutes, in Italian with Italian subtitles.")}>
          <video
            controls
            preload="metadata"
            playsInline
            poster="/tutorial/come-si-usa-agenda-easy.webp"
            className="aspect-video w-full bg-black"
          >
            <source src="/tutorial/come-si-usa-agenda-easy.mp4" type="video/mp4" />
            <track kind="captions" src="/tutorial/come-si-usa-agenda-easy.vtt" srcLang="it" label="Italiano" />
            {tr("Il tuo browser non riesce a riprodurre il video.", "Your browser can't play this video.")}{" "}
            <a href="/tutorial/come-si-usa-agenda-easy.mp4">{tr("Scarica il tutorial.", "Download the tutorial.")}</a>
          </video>
        </Panel>

        <Panel flush icon={IconCheckCircle} title={tr("Da dove iniziare", "Where to start")}>
          <ol className="divide-y divide-[var(--separator)] border-t border-[var(--separator)]">
            {STEPS(tr).map((s, i) => (
              <li key={s.href}>
                <Link href={s.href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-[var(--fill-2)] sm:px-5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--tint-soft)] text-sm font-bold text-[var(--tint-deep)]">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{s.label}</span>
                    <span className="block text-[13px] text-[var(--label-2)]">{s.desc}</span>
                  </span>
                  <IconChevronRight size={18} className="shrink-0 text-[var(--label-3)]" />
                </Link>
              </li>
            ))}
          </ol>
          <p className="border-t border-[var(--separator)] bg-[var(--tint-wash)] px-4 py-3.5 text-sm sm:px-5">
            <strong>{tr("Hai ancora dubbi?", "Still have questions?")}</strong> {tr("Tocca il pulsante di supporto, in basso a destra sullo schermo.", "Tap the support button at the bottom right of the screen.")}
          </p>
        </Panel>
      </div>
    </div>
  );
}
