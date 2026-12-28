import { mediaUrl } from "@/lib/storage";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicBusinessProfile } from "@/lib/public-profile";
import { BookingFlow } from "./booking-flow";
import { getT } from "@/lib/i18n/server";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getT();
  const { slug } = await params;
  const profile = await getPublicBusinessProfile(slug, tr);
  if (!profile) return { title: "Agenda Easy" };
  const title = tr(`${profile.name}: prenota il tuo appuntamento`, `${profile.name}: book your appointment`);
  const description = tr("Scegli servizio, professionista e orario. La conferma è immediata.", "Choose the service, professional and time. You're confirmed instantly.");
  // Cartão do link no WhatsApp: a foto do negócio, não a do Agenda Easy.
  const logo = mediaUrl(profile.logo_path);
  return {
    title,
    description,
    openGraph: { type: "website", locale: tr.lang === "en" ? "en_GB" : "it_IT", siteName: profile.name, title, description, images: logo ? [{ url: logo, alt: profile.name }] : ["/opengraph-image.jpg"] },
    twitter: { card: logo ? "summary" : "summary_large_image" },
  };
}

export default async function PublicBookingPage({ params }: Props) {
  const tr = await getT();
  const { slug } = await params;
  const profile = await getPublicBusinessProfile(slug, tr);
  if (!profile) notFound();

  return <BookingFlow profile={profile} />;
}
