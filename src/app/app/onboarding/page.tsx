import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { LanguageSwitcher } from "@/components/language-switcher";
import { OnboardingForm } from "./onboarding-form";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return { title: tr("Crea attività — Agenda Easy", "Create business — Agenda Easy") };
}

export default async function OnboardingPage() {
  const tr = await getT();
  // Quem já tem negócio não passa por aqui de novo
  const ctx = await getCurrentBusiness();
  if (ctx) redirect("/app");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 text-[var(--label)]">
      <div className="w-full max-w-sm rounded-[24px] bg-card p-6">
        <div className="flex items-start justify-between gap-2">
          <h1 className="ios-title1">{tr("Crea la tua attività", "Create your business")}</h1>
          <LanguageSwitcher current={tr.lang} />
        </div>
        <p className="mb-4 mt-1 text-sm text-[var(--label-2)]">
          {tr("Questi dati compaiono sulla tua pagina di prenotazione. Puoi cambiarli dopo.", "These details show on your booking page. You can change them later.")}
        </p>
        <OnboardingForm />
      </div>
    </main>
  );
}
