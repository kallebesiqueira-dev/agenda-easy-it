"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatEUR, parseEURToMinor } from "@/lib/money";
import { redeemCashback } from "@/app/app/(panel)/rewards/actions";
import { useT } from "@/lib/i18n/use-lang";

export function CashbackWallet({
  customerId,
  balanceMinor,
}: {
  customerId: string;
  balanceMinor: number;
}) {
  const tr = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(
    (balanceMinor / 100).toFixed(2).replace(".", ",")
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function redeem(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const minor = parseEURToMinor(amount);
    if (minor === null || minor <= 0) return setError(tr("Importo non valido.", "Invalid amount."));
    if (minor > balanceMinor) return setError(tr("Più del saldo disponibile.", "More than the available balance."));
    startTransition(async () => {
      const r = await redeemCashback({
        customer_id: customerId,
        amount_minor: minor,
        note: note.trim() || null,
      });
      if (r.error) setError(r.error);
      else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="rounded-[18px] bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-[var(--label-3)]">{tr("Saldo cashback", "Cashback balance")}</p>
          <p className="text-lg font-bold text-[var(--tint)]">{formatEUR(balanceMinor)}</p>
        </div>
        {balanceMinor > 0 && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="bg-tint rounded-full px-4 py-1.5 text-sm font-semibold text-white"
          >
            {tr("Usa", "Redeem")}
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={redeem} className="mt-3 space-y-2 border-t border-[var(--separator)] pt-3">
          <div className="flex flex-wrap gap-2">
            <label className="block min-w-28 flex-1">
              <span className="mb-1 block text-xs font-medium">{tr("Prezzo (€)", "Price (€)")}</span>
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full" />
            </label>
            <label className="block min-w-28 flex-[2]">
              <span className="mb-1 block text-xs font-medium">{tr("Nota (facoltativa)", "Note (optional)")}</span>
              <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className="w-full" placeholder={tr("Sconto sul taglio di oggi", "Discount on today's cut")} />
            </label>
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="bg-tint rounded-full px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {pending ? tr("Un attimo…", "Redeeming…") : tr("Conferma utilizzo", "Confirm")}
          </button>
        </form>
      )}
    </div>
  );
}
