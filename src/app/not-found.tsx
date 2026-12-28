import Link from "next/link";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const tr = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-zinc-100 px-4 text-center text-zinc-900">
      <p className="text-6xl font-bold text-zinc-300">404</p>
      <h1 className="mt-2 text-xl font-bold">{tr("Pagina non trovata", "Page not found")}</h1>
      <p className="mt-1 max-w-sm text-sm text-zinc-500">
        {tr("L'indirizzo potrebbe essere sbagliato o la pagina di prenotazione non è ancora pubblicata.", "The address may be wrong, or the booking page isn't published yet.")}
      </p>
      <Link
        href="/"
        className="mt-6 rounded-xl bg-zinc-900 px-5 py-2.5 font-semibold text-white"
      >
        {tr("Vai all'inizio", "Go to the home page")}
      </Link>
    </main>
  );
}
