/** GET /api/app/clienti: lista de clientes em CSV (só owner/manager; a RLS confirma). */

import { getCurrentBusiness } from "@/lib/panel/current-business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

const PAGE = 1000;

/** Aspas sempre; o apóstrofo impede a planilha de executar um nome como fórmula. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
  const tr = await getT();
  const ctx = await getCurrentBusiness();
  if (!ctx?.isManager) return new Response(tr("Non autorizzato", "Not authorised"), { status: 403 });
  const supabase = await createSupabaseServerClient();

  const lines = [[tr("Nome", "Name"), tr("Telefono", "Phone"), tr("Cliente dal", "Client since")].map(cell).join(";")];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("customers")
      .select("id, name, phone, created_at")
      .eq("business_id", ctx.business.id)
      .order("name")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) {
      console.error("export customers error", error.code);
      return new Response(tr("Esportazione non riuscita. Riprova.", "Couldn't export. Please try again."), { status: 500 });
    }
    for (const c of data) {
      const since = c.created_at.slice(0, 10).split("-").reverse().join("/");
      lines.push([c.name, c.phone, since].map(cell).join(";"));
    }
    if (data.length < PAGE) break;
  }

  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": tr("attachment; filename=\"clienti-agenda-easy.csv\"", "attachment; filename=\"agenda-easy-clients.csv\""),
      "Cache-Control": "no-store",
    },
  });
}
