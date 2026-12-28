import Link from "next/link";
import type { ReactNode } from "react";
import { BTN_PRIMARY, EmptyState, type IconType, Panel } from "@/components/panel/ui";
import { getT } from "@/lib/i18n/server";

/** Recurso do plano Premium, para quem está no Pro. */
export async function PremiumGate({ icon, children }: { icon: IconType; children: ReactNode }) {
  const tr = await getT();
  return (
    <Panel>
      <EmptyState icon={icon} action={<Link href="/app/billing" className={BTN_PRIMARY}>{tr("Vedi i piani", "See plans")}</Link>}>
        <strong className="ios-headline mb-1 block text-[var(--label)]">{tr("Funzione del piano Premium", "Premium plan feature")}</strong>
        {children}
      </EmptyState>
    </Panel>
  );
}
