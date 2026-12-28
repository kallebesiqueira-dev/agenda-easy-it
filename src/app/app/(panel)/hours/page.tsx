import type { Break, BusinessHour } from "@/types/database";
import { requireManager } from "@/lib/panel/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TimeOffSection, type TimeOffRow } from "./time-off-section";
import { todayInTz } from "@/lib/dates";
import { nextHolidays } from "@/lib/holidays";
import { PageHero } from "@/components/page-hero";
import { TabPanels } from "@/components/panel/client";
import { BreaksManager, HoursManager } from "./hours-manager";
import { getT } from "@/lib/i18n/server";

export default async function HoursPage() {
  const tr = await getT();
  const ctx = await requireManager();
  const supabase = await createSupabaseServerClient();

  const todayISO = todayInTz(ctx.business.timezone);

  const [hoursRes, breaksRes, prosRes, timeOffRes] = await Promise.all([
    supabase
      .from("business_hours")
      .select("weekday, opens_at, closes_at, is_closed")
      .eq("business_id", ctx.business.id),
    supabase
      .from("breaks")
      .select("id, weekday, starts_at, ends_at, professional_id")
      .eq("business_id", ctx.business.id)
      .order("weekday")
      .order("starts_at"),
    supabase
      .from("professionals")
      .select("id, display_name")
      .eq("business_id", ctx.business.id)
      .eq("active", true)
      .order("display_name"),
    supabase
      .from("time_off")
      .select("id, professional_id, starts_on, ends_on, starts_at, ends_at, reason")
      .eq("business_id", ctx.business.id)
      .gte("ends_on", todayISO)
      .order("starts_on"),
  ]);
  const professionals = (prosRes.data ?? []) as { id: string; display_name: string }[];

  return (
    <div className="space-y-4">
      <PageHero title={tr("Orari", "Hours")} subtitle={tr("Quando lavori: è ciò che il cliente vede per prenotare", "When you work: this is what clients see when booking")} />
      <TabPanels
        label={tr("Orari", "Hours")}
        tabs={[
          {
            key: "semana",
            label: tr("Apertura", "Opening"),
            content: (
              <HoursManager
      hours={
        (hoursRes.data ?? []) as Pick<
          BusinessHour,
          "weekday" | "opens_at" | "closes_at" | "is_closed"
        >[]
      }
              />
            ),
          },
          {
            key: "pausas",
            label: tr("Pause", "Breaks"),
            count: breaksRes.data?.length ?? 0,
            content: (
              <BreaksManager
      breaks={
        (breaksRes.data ?? []) as Pick<
          Break,
          "id" | "weekday" | "starts_at" | "ends_at" | "professional_id"
        >[]
      }
                professionals={professionals}
              />
            ),
          },
          {
            key: "folgas",
            label: tr("Festività e ferie", "Holidays and time off"),
            count: timeOffRes.data?.length ?? 0,
            content: (
    <TimeOffSection
      items={(timeOffRes.data ?? []) as TimeOffRow[]}
      professionals={professionals}
      holidays={nextHolidays(todayISO, 3, tr)}
      todayISO={todayISO}
    />
            ),
          },
        ]}
      />
    </div>
  );
}
