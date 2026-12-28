import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { requireManager } from "@/lib/panel/guards";
import { ImportForm } from "./import-form";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return { title: tr("Importa clienti — Agenda Easy", "Import clients — Agenda Easy") };
}

export default async function ImportClientsPage() {
  const tr = await getT();
  await requireManager();
  return (
    <div className="space-y-4">
      <PageHero title={tr("Importa clienti", "Import clients")} subtitle={tr("Porta la tua lista da un altro sistema, dal foglio di calcolo o dal telefono.", "Bring your list from another system, a spreadsheet or your phone.")} />
      <ImportForm />
      <Link href="/app/clienti" className="inline-flex min-h-10 items-center text-sm font-semibold text-[var(--tint)]">
        {tr("Torna a Clienti", "Back to Clients")}
      </Link>
    </div>
  );
}
