"use client";

import { useState, useTransition } from "react";
import { cancelBookingPublic } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

export function CancelPanel({
  appointmentId,
  token,
  alreadyCancelled,
  finished,
}: {
  appointmentId: string;
  token: string;
  alreadyCancelled: boolean;
  finished: boolean;
}) {
  const tr = useT();
  const [done, setDone] = useState(alreadyCancelled);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (finished) {
    return (
      <p className="mt-4 rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-600">
        {tr("Questa prenotazione è già chiusa.", "This booking is already closed.")}
      </p>
    );
  }

  if (done) {
    return (
      <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
        {tr("Prenotazione annullata. L'orario è di nuovo libero: se cambi idea, prenota quando vuoi.", "Booking cancelled. The time is free again: if you change your mind, just book again.")}
      </p>
    );
  }

  return (
    <div className="mt-4">
      <p className="text-sm text-zinc-500">
        {tr("Si può annullare fino a 2 ore prima dell'orario.", "You can cancel up to 2 hours before the appointment.")}
      </p>
      {error && (
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await cancelBookingPublic(appointmentId, token);
            if (result.error) setError(result.error);
            else setDone(true);
          });
        }}
        className="mt-3 w-full rounded-xl bg-red-600 py-3 font-semibold text-white disabled:opacity-60"
      >
        {pending ? tr("Annullamento…", "Cancelling…") : tr("Annulla la mia prenotazione", "Cancel my booking")}
      </button>
    </div>
  );
}
