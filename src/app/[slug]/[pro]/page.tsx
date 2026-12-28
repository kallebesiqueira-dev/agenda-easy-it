import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicBusinessProfile } from "@/lib/public-profile";
import { BookingFlow } from "../booking-flow";
import { getT } from "@/lib/i18n/server";
import type { Tr } from "@/lib/i18n";

interface Props {
  params: Promise<{ slug: string; pro: string }>;
}

/** Link próprio do funcionário: /{negocio}/{profissional}. */
async function load(params: Props["params"], tr: Tr) {
  const { slug, pro } = await params;
  const profile = await getPublicBusinessProfile(slug, tr);
  const professional = profile?.professionals.find((p) => p.slug === pro);
  return profile && professional ? { profile, professional } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getT();
  const data = await load(params, tr);
  if (!data) return { title: "Agenda Easy" };
  return {
    title: tr(`Prenota con ${data.professional.display_name} — ${data.profile.name}`, `Book with ${data.professional.display_name} — ${data.profile.name}`),
    description: tr(`Prenota il tuo appuntamento con ${data.professional.display_name} da ${data.profile.name} su Agenda Easy.`, `Book your appointment with ${data.professional.display_name} at ${data.profile.name} on Agenda Easy.`),
  };
}

export default async function ProfessionalBookingPage({ params }: Props) {
  const tr = await getT();
  const data = await load(params, tr);
  if (!data) notFound();

  // Só esse profissional: o fluxo pula a etapa de escolha e já usa a agenda dele.
  return (
    <BookingFlow
      profile={{ ...data.profile, professionals: [data.professional] }}
    />
  );
}
