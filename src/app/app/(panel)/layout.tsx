import { ShareLink } from "@/components/share-link";
import { SITE_URL } from "@/lib/site";
import { AccentStyle } from "@/components/accent";
import { AuthWaves } from "@/components/auth/auth-waves";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSubscriptionAccess, hasPremium, isComped } from "@/lib/billing";
import { getCurrentBusiness } from "@/lib/panel/current-business";
import { SupportChat } from "@/components/support-chat";
import { IconAlert, IconChevronRight, IconCrown, IconExternal, IconLock, IconSparkle } from "@/components/icons";
import { type Group, NavBar, Sidebar, TabBar } from "./panel-nav";
import { PanelMotion } from "./panel-motion";
import { UserMenu } from "./user-menu";
import { plural } from "@/lib/plural";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getT } from "@/lib/i18n/server";
import { perLang, type Tr } from "@/lib/i18n";

/** Dono/gestor: tudo, incluindo o painel administrativo. Agrupado por seção. */
const MANAGER_NAV = perLang((tr: Tr): Group[] => ([
  {
    items: [
      { href: "/app", label: tr("Agenda", "Calendar") },
      { href: "/app/admin", label: tr("Pannello titolare", "Admin panel"), short: tr("Pannello", "Admin") },
      { href: "/app/clienti", label: tr("Clienti", "Clients") },
    ],
  },
  {
    label: tr("Catalogo", "Catalogue"),
    items: [
      { href: "/app/services", label: tr("Servizi", "Services") },
      { href: "/app/prodotti", label: tr("Prodotti", "Products") },
      { href: "/app/plans", label: tr("Piani", "Plans") },
      { href: "/app/abbonamenti", label: tr("Abbonamenti", "Memberships") },
    ],
  },
  {
    label: tr("Crescita", "Growth"),
    items: [
      { href: "/app/rewards", label: "Easy Rewards" },
      { href: "/app/automazioni", label: tr("Automazioni", "Automations") },
      { href: "/app/report", label: tr("Report", "Reports") },
    ],
  },
  {
    label: "Team",
    items: [
      { href: "/app/professionals", label: "Team" },
      { href: "/app/hours", label: tr("Orari", "Hours") },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/app/billing", label: tr("Il mio piano", "My plan") },
      { href: "/app/settings", label: tr("Impostazioni", "Settings") },
      { href: "/app/aiuto", label: tr("Aiuto", "Help") },
    ],
  },
]));
const MANAGER_TABS = ["/app", "/app/admin", "/app/services", "/app/professionals"];

/** Funcionário convidado: só a própria agenda e os próprios números (sem seções). */
const STAFF_NAV = perLang((tr: Tr): Group[] => ([
  {
    items: [
      { href: "/app", label: tr("La mia agenda", "My calendar") },
      { href: "/app/report", label: tr("I miei numeri", "My numbers") },
      { href: "/app/aiuto", label: tr("Aiuto", "Help") },
    ],
  },
]));
const STAFF_TABS = ["/app", "/app/report"];

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tr = await getT();
  const ctx = await getCurrentBusiness();
  if (!ctx) redirect("/app/onboarding");

  const access = await getSubscriptionAccess(
    ctx.business.id,
    ctx.business.created_at,
    isComped(ctx.business)
  );
  if (!access.allowed) {
    if (ctx.isManager) redirect("/app/billing");
    // Funcionário não paga nem vê a cobrança: só avisa e aguarda o dono.
    return (
      <main className="ui-panel relative flex min-h-dvh items-center justify-center px-4 text-[var(--label)]">
        <AuthWaves variant="panel" />
        <div className="glass relative z-[1] w-full max-w-sm rounded-[24px] p-6 text-center">
          <IconLock size={28} className="mx-auto text-[var(--tint)]" />
          <h1 className="ios-title2 mt-3">{tr("Accesso in pausa", "Access paused")}</h1>
          <p className="ios-subhead mt-2 text-[var(--label-2)]">
            {tr("L'abbonamento di", "The subscription for")} <strong>{ctx.business.name}</strong> {tr("è da rinnovare. Chiedi al responsabile dell'attività di riattivare l'accesso.", "needs renewing. Ask the business manager to restore access.")}
          </p>
        </div>
      </main>
    );
  }

  const NAV = ctx.isManager ? MANAGER_NAV(tr) : STAFF_NAV(tr);
  const NAV_FLAT = NAV.flatMap((g) => g.items);
  const publicPath =
    !ctx.isManager && ctx.professional?.slug
      ? `/${ctx.business.slug}/${ctx.professional.slug}`
      : `/${ctx.business.slug}`;

  const firstName = (ctx.name || ctx.professional?.display_name || ctx.business.name).trim().split(/\s+/)[0];
  const today = new Intl.DateTimeFormat(tr.locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: ctx.business.timezone,
  }).format(new Date());
  const initial = ctx.business.name.trim().charAt(0).toUpperCase() || "A";

  const brand = (
    <Link href="/app" className="flex min-h-0 items-center gap-2.5 rounded-[10px]">
      <span className="brand-tile grid size-8 shrink-0 place-items-center rounded-[9px] text-[15px] font-semibold text-[var(--on-tint)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12),inset_0_1px_0_rgb(255_255_255/0.15)]">
        {initial}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold tracking-[-0.02em]">{ctx.business.name}</span>
        <span className="block text-[10.5px] font-semibold tracking-[0.1em] text-[var(--label-3)] uppercase">
          {ctx.isManager ? "AgendaEasy" : ctx.professional?.display_name ?? "Team"}
        </span>
      </span>
    </Link>
  );

  const pageLink = (
    <Link
      href={publicPath}
      target="_blank"
      className="glass group flex min-h-0 items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-[12px]"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          className={`size-1.5 shrink-0 rounded-full ${ctx.business.published ? "bg-[var(--green)] shadow-[0_0_8px_var(--green)]" : "bg-[var(--label-3)]"}`}
        />
        <span className="truncate text-[var(--label-2)]">
          {publicPath}
          {!ctx.business.published && tr(" · non pubblicata", " · not published")}
        </span>
      </span>
      <IconExternal size={14} className="shrink-0 text-[var(--tint)]" />
    </Link>
  );

  // Só com a página no ar: antes disso o link abriria "não encontrado".
  const shareLink = ctx.business.published && (
    <ShareLink url={`${SITE_URL}${publicPath}`} className="mt-2" />
  );

  const premium = hasPremium(ctx.business, access.subscription);
  const planCard = ctx.isManager && (
    <Link href="/app/billing" className="brand-fill ui-press flex items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-[var(--on-tint)]">
      <IconCrown size={22} className="shrink-0 text-[#ffd66b]" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] leading-tight font-bold">
          {isComped(ctx.business) ? tr("Account gratuito", "Free account") : premium ? tr("Piano Premium", "Premium plan") : tr("Piano Pro", "Pro plan")}
          {access.status === "trialing" && tr(` · ${plural(access.trialDaysLeft ?? 0, tr("giorno", "day"), tr("giorni", "days"))} gratis`, ` · ${plural(access.trialDaysLeft ?? 0, tr("giorno", "day"), tr("giorni", "days"))} free`)}
        </span>
        <span className="block text-[12px] leading-tight opacity-90">{tr("Gestisci piano", "Manage plan")}</span>
      </span>
      <IconChevronRight size={16} className="shrink-0" />
    </Link>
  );

  const banner = "ios-subhead flex items-start gap-3 rounded-[16px] px-4 py-3";

  return (
    <div className="ui-panel relative min-h-dvh text-[var(--label)]">
      <AuthWaves variant="panel" />
      <AccentStyle color={ctx.business.brand_primary} />
      <div className="relative z-[1] flex w-full">
        {/* Sidebar compacta (desktop) */}
        <aside className="glass sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-1.5rem)] w-[220px] shrink-0 flex-col gap-3 rounded-[18px] px-2.5 pt-4 pb-3 lg:flex">
          <div className="px-1.5">{brand}</div>
          {/* A nav rola se o viewport for baixo: logo e rodapé ficam sempre visíveis */}
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            <Sidebar groups={NAV} />
          </div>
          <div className="space-y-2 px-0.5">{planCard}<div>{pageLink}{shareLink}</div></div>
        </aside>

        <div className="min-w-0 flex-1 pb-28 lg:pb-0">
          <NavBar
            actions={
              <div className="flex items-center gap-1">
                <LanguageSwitcher current={tr.lang} variant="bare" />
                <UserMenu name={ctx.name} email={ctx.email} avatarUrl={ctx.avatarUrl} />
              </div>
            }
          >
            <div className="lg:hidden">{brand}</div>
            <p className="hidden truncate text-[14px] text-[var(--label-2)] lg:block">
              {tr("Ciao,", "Hi,")} <strong className="text-[var(--label)]">{firstName}</strong> · {today}
            </p>
          </NavBar>

          <div className="mx-auto w-full max-w-7xl space-y-2 px-4 pt-2 lg:px-8">
            <div className="flex items-stretch gap-2 lg:hidden">
              <div className="min-w-0 flex-1 *:h-full">{pageLink}</div>
              {ctx.business.published && <ShareLink url={`${SITE_URL}${publicPath}`} compact />}
            </div>
            {!ctx.isManager && (
              <p className={`${banner} bg-[var(--fill-2)] text-[var(--label)]`}>
                <IconLock size={18} className="mt-0.5 shrink-0 text-[var(--tint)]" />
                <span>
                  {tr("Stai usando un", "You're using a")} <strong>{tr("account collaboratore", "team member account")}</strong>
                  {ctx.email ? ` (${ctx.email})` : ""} {tr("di", "of")} {ctx.business.name}{tr(": qui vedi solo la tua agenda e i tuoi numeri. Sei il titolare? Esci dal menu dell'account e accedi con il tuo login.", ": here you only see your own calendar and numbers. Are you the owner? Sign out from the account menu and use the owner login.")}
                </span>
              </p>
            )}
            {ctx.isManager && !ctx.business.published && (
              <p className={`${banner} glass text-[var(--label)]`}>
                <IconLock size={18} className="mt-0.5 shrink-0 text-[var(--tint)]" />
                <span>
                  {tr("La tua pagina", "Your page")}{" "}
                  <strong>{tr("non è ancora pubblica", "isn't public yet")}</strong>
                  {tr(": i clienti non possono prenotare. Quando hai finito di inserire servizi, team e orari,", ": clients can't book. Once you've added services, team and hours,")}{" "}
                  <Link href="/app/settings" className="font-semibold text-[var(--tint)]">
                    {tr("pubblicala dalle Impostazioni", "publish it from Settings")}
                  </Link>
                  .
                </span>
              </p>
            )}
            {ctx.isManager && access.status === "trialing" && (
              <p className={`${banner} bg-[var(--tint-soft)] text-[var(--label)]`}>
                <IconSparkle size={18} className="mt-0.5 shrink-0 text-[var(--tint)]" />
                <span>
                  {tr("Prova gratuita", "Free trial")}
                  : {plural(access.trialDaysLeft ?? 0, tr("giorno rimasto", "day left"), tr("giorni rimasti", "days left"))}.{" "}
                  <Link href="/app/billing" className="font-semibold text-[var(--tint)]">
                    {access.subscription?.stripe_subscription_id ? tr("Il mio piano", "My plan") : tr("Abbonati ora", "Subscribe now")}
                  </Link>
                </span>
              </p>
            )}
            {ctx.isManager && access.status === "canceled" && access.subscription?.access_until && (
              <p className={`${banner} bg-[var(--fill-2)] text-[var(--label)]`}>
                <IconAlert size={18} className="mt-0.5 shrink-0" />
                <span>
                  {tr("Abbonamento disdetto: accesso fino al", "Subscription cancelled: access until")}{" "}
                  {new Date(access.subscription.access_until).toLocaleDateString(tr.locale, {
                    timeZone: "Europe/Rome",
                  })}
                  .{" "}
                  <Link href="/app/billing" className="font-semibold text-[var(--tint)]">
                    {tr("Riattiva", "Resume")}
                  </Link>
                </span>
              </p>
            )}
            {ctx.isManager && access.status === "past_due" && (
              <p className={`${banner} bg-red-50 text-[var(--red)]`}>
                <IconAlert size={18} className="mt-0.5 shrink-0" />
                <span>
                  {tr("L'ultimo addebito non è riuscito: l'accesso verrà bloccato a breve.", "The last charge failed: access will be blocked soon.")}{" "}
                  <Link href="/app/billing" className="font-semibold underline underline-offset-4">
                    {tr("Paga ora", "Pay now")}
                  </Link>
                </span>
              </p>
            )}
          </div>

          <main className="mx-auto w-full max-w-7xl px-4 pt-3 pb-10 lg:px-8 lg:pt-1 lg:pb-16">
            <PanelMotion>{children}</PanelMotion>
          </main>
        </div>
      </div>
      <TabBar items={NAV_FLAT} moreLabel={tr("Altro", "More")} tabHrefs={ctx.isManager ? MANAGER_TABS : STAFF_TABS} sheetHeader={planCard} />
      <SupportChat offsetTabBar />
    </div>
  );
}
