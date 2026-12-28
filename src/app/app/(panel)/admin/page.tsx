import type { Metadata } from "next";
import { countSeats, getSubscriptionAccess, isComped, monthlyTotalMinor, PLANS, SEAT } from "@/lib/billing";
import { commissionTotalMinor } from "@/lib/commission";
import { todayInTz, zonedTimeToUtc } from "@/lib/dates";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AdminPanel, type AdminMember, type AdminTotals } from "./admin-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return { title: tr("Pannello titolare — Agenda Easy", "Admin panel — Agenda Easy") };
}

interface Props {
  searchParams: Promise<{ m?: string }>;
}

type Row = { professional_id: string; status: string; service_price_minor: number | null; commission_percent: number | null; starts_at: string };


export default async function AdminPage({ searchParams }: Props) {
  const tr = await getT();
  const ctx = await requireManager();
  const { business } = ctx;
  const sp = await searchParams;

  const todayISO = todayInTz(business.timezone);
  const currentMonth = todayISO.slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : currentMonth;
  const [yy, mm] = month.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const prevM = mm === 1 ? `${yy - 1}-12` : `${yy}-${pad(mm - 1)}`;
  const nextM = mm === 12 ? `${yy + 1}-01` : `${yy}-${pad(mm + 1)}`;
  const monthStart = zonedTimeToUtc(`${month}-01`, "00:00", business.timezone);
  const monthEnd = zonedTimeToUtc(`${nextM}-01`, "00:00", business.timezone);
  const dayStart = zonedTimeToUtc(todayISO, "00:00", business.timezone);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const supabase = await createSupabaseServerClient();
  const [profsRes, invitesRes, monthRes, todayRes, seats, access, commissionsRes] = await Promise.all([
    supabase
      .from("professionals")
      .select("id, display_name, active, image_path, slug, user_id")
      .eq("business_id", business.id)
      .is("archived_at", null)
      .order("display_name"),
    supabase
      .from("team_invites")
      .select("id, professional_id, token, expires_at")
      .eq("business_id", business.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString()),
    supabase
      .from("appointments")
      .select("professional_id, status, service_price_minor, commission_percent, starts_at")
      .eq("business_id", business.id)
      .gte("starts_at", monthStart.toISOString())
      .lt("starts_at", monthEnd.toISOString()),
    supabase
      .from("appointments")
      .select("professional_id, status, service_price_minor, commission_percent, starts_at")
      .eq("business_id", business.id)
      .in("status", ["confirmed", "completed"])
      .gte("starts_at", dayStart.toISOString())
      .lt("starts_at", dayEnd.toISOString()),
    countSeats(business.id),
    getSubscriptionAccess(business.id, business.created_at, isComped(business)),
    supabase
      .from("professional_commissions")
      .select("professional_id, percent")
      .eq("business_id", business.id),
  ]);

  const profs = profsRes.data ?? [];
  const percents = new Map(
    (commissionsRes.data ?? []).map((c) => [c.professional_id as string, c.percent as number])
  );
  const tier = access.subscription?.plan_tier ?? "pro";
  const invites = invitesRes.data ?? [];
  const monthRows = (monthRes.data ?? []) as Row[];
  const todayRows = (todayRes.data ?? []) as Row[];

  // E-mail da conta vinculada (para o dono saber quem entrou)
  const admin = createSupabaseAdminClient();
  const emails = new Map<string, string>();
  await Promise.all(
    profs
      .filter((p) => p.user_id)
      .map(async (p) => {
        const { data } = await admin.auth.admin.getUserById(p.user_id!);
        if (data.user?.email) emails.set(p.user_id!, data.user.email);
      })
  );

  const sum = (xs: Row[]) => xs.reduce((a, r) => a + (r.service_price_minor ?? 0), 0);
  const isBooked = (r: Row) => r.status === "confirmed" || r.status === "completed";

  const members: AdminMember[] = profs.map((p) => {
    const rows = monthRows.filter((r) => r.professional_id === p.id);
    const invite = invites.find((i) => i.professional_id === p.id);
    return {
      id: p.id,
      name: p.display_name,
      active: p.active,
      imagePath: p.image_path,
      slug: p.slug,
      access: p.user_id ? "member" : invite ? "invited" : "none",
      email: p.user_id ? (emails.get(p.user_id) ?? null) : null,
      isMe: p.user_id === ctx.userId,
      commissionPercent: percents.get(p.id) ?? null,
      invite: invite ? { id: invite.id, token: invite.token, expiresAt: invite.expires_at } : null,
      stats: {
        booked: rows.filter(isBooked).length,
        completed: rows.filter((r) => r.status === "completed").length,
        noShow: rows.filter((r) => r.status === "no_show").length,
        cancelled: rows.filter((r) => r.status === "cancelled").length,
        expectedMinor: sum(rows.filter(isBooked)),
        realizedMinor: sum(rows.filter((r) => r.status === "completed")),
        commissionMinor: commissionTotalMinor(rows),
        today: todayRows.filter((r) => r.professional_id === p.id).length,
      },
    };
  });
  members.sort(
    (a, b) => b.stats.expectedMinor - a.stats.expectedMinor || a.name.localeCompare(b.name, tr.locale)
  );

  const booked = monthRows.filter(isBooked);
  const totals: AdminTotals = {
    booked: booked.length,
    completed: monthRows.filter((r) => r.status === "completed").length,
    noShow: monthRows.filter((r) => r.status === "no_show").length,
    cancelled: monthRows.filter((r) => r.status === "cancelled").length,
    expectedMinor: sum(booked),
    realizedMinor: sum(monthRows.filter((r) => r.status === "completed")),
    commissionMinor: commissionTotalMinor(monthRows),
    today: todayRows.length,
    activeProfessionals: profs.filter((p) => p.active).length,
  };

  const monthLabel = new Intl.DateTimeFormat(tr.locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(yy, mm - 1, 1, 12)));

  return (
    <AdminPanel
      businessName={business.name}
      businessSlug={business.slug}
      published={business.published}
      monthLabel={monthLabel}
      prevHref={`/app/admin?m=${prevM}`}
      nextHref={month < currentMonth ? `/app/admin?m=${nextM}` : null}
      totals={totals}
      members={members}
      billing={{
        comped: isComped(business),
        trialing: access.status === "trialing",
        seats,
        seatsBilled: tier === "pro",
        planMinor: PLANS[tier].priceMinor,
        seatMinor: SEAT.priceMinor,
        totalMinor: monthlyTotalMinor(seats, tier),
      }}
    />
  );
}
