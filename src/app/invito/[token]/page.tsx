import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AcceptInvite } from "./accept-invite";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return {
  title: tr("Invito — Agenda Easy", "Invite — Agenda Easy"),
  robots: { index: false, follow: false },
};
}

interface Props {
  params: Promise<{ token: string }>;
}

/**
 * Página do link de convite do funcionário. O token é o segredo: a leitura
 * do convite passa pelo service role (o convidado ainda não é membro) e só
 * expõe nome do negócio e do profissional. O aceite é feito pela função
 * accept_team_invite() com a sessão do próprio convidado.
 */
export default async function InvitePage({ params }: Props) {
  const tr = await getT();
  const { token } = await params;
  const safeToken = /^[A-Za-z0-9_-]{24,64}$/.test(token) ? token : null;

  const admin = createSupabaseAdminClient();
  const { data: invite } = safeToken
    ? await admin
        .from("team_invites")
        .select("status, expires_at, business:businesses(name), professional:professionals(display_name)")
        .eq("token", safeToken)
        .maybeSingle()
    : { data: null };

  const info = invite as unknown as {
    status: string;
    expires_at: string;
    business: { name: string } | null;
    professional: { display_name: string } | null;
  } | null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const next = encodeURIComponent(`/invito/${token}`);
  const problem = !info
    ? tr("Questo invito non esiste o è stato annullato dal responsabile.", "This invite doesn't exist or was cancelled by the manager.")
    : info.status === "revoked"
      ? tr("Questo invito è stato annullato dal responsabile. Chiedi un nuovo link.", "This invite was cancelled by the manager. Ask for a new link.")
      : info.status === "accepted"
        ? tr("Questo invito è già stato usato.", "This invite has already been used.")
        : new Date(info.expires_at) < new Date()
          ? tr("Questo invito è scaduto. Chiedi un nuovo link al responsabile.", "This invite has expired. Ask the manager for a new link.")
          : null;

  return (
    <AuthShell lang={tr.lang}>
      <h1>{tr("Invito nel team", "Team invite")}</h1>
      {problem ? (
        <>
          <p className="lede">{problem}</p>
          <p className="mt-4 text-center text-sm">
            <Link href={user ? "/app" : "/login"} className="font-semibold underline underline-offset-4">
              {user ? tr("Vai al pannello", "Go to the dashboard") : tr("Accedi", "Sign in")}
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="lede">
            <strong>{info!.business?.name}</strong> {tr("ti ha invitato nel team", "invited you to the team")}
            {info!.professional?.display_name ? tr(` come ${info!.professional.display_name}`, ` as ${info!.professional.display_name}`) : ""}{tr(". Con il tuo account vedi la tua agenda, i tuoi appuntamenti e hai il tuo link di prenotazione.", ". With your account you see your own calendar and appointments, and get your own booking link.")}
          </p>
          {user ? (
            <AcceptInvite token={token} email={user.email ?? ""} />
          ) : (
            <div className="mt-5 space-y-2">
              <Link
                href={`/signup?next=${next}`}
                className="bg-tint block w-full rounded-full py-3 text-center font-semibold text-white"
              >
                {tr("Crea il mio account", "Create my account")}
              </Link>
              <Link
                href={`/login?next=${next}`}
                className="glass block w-full rounded-full py-3 text-center font-medium"
              >
                {tr("Ho già un account", "I already have an account")}
              </Link>
            </div>
          )}
        </>
      )}
    </AuthShell>
  );
}
