"use client";

/**
 * Painel administrativo (owner/manager): visão geral da empresa, números de
 * cada funcionário no mês e gestão do acesso próprio de cada um
 * (convite por link, cancelar convite, remover acesso).
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  IconAlert,
  IconCalendar,
  IconChart,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconLink,
  IconMail,
    IconTrash,
  IconUsers,
  IconWallet } from "@/components/icons";
import { ErrorNote, Modal } from "@/components/panel/client";
import { Avatar, Badge, BTN_GHOST, BTN_ICON, EmptyState, Panel, StatGrid, StatTile, type Tone } from "@/components/panel/ui";
import { HeroButton, IconPlus, PageHero } from "@/components/page-hero";
import { formatEUR } from "@/lib/money";
import { mediaUrl } from "@/lib/storage";
import { CommissionForm } from "./commission-form";
import { createInvite, deleteMember, removeAccess, revokeInvite } from "./actions";
import { plural } from "@/lib/plural";
import { useT } from "@/lib/i18n/use-lang";
import type { Tr } from "@/lib/i18n";

export interface AdminStats {
  booked: number;
  completed: number;
  noShow: number;
  cancelled: number;
  expectedMinor: number;
  realizedMinor: number;
  commissionMinor: number;
  today: number;
}

export interface AdminTotals extends AdminStats {
  activeProfessionals: number;
}

export interface AdminMember {
  id: string;
  name: string;
  active: boolean;
  imagePath: string | null;
  slug: string | null;
  access: "member" | "invited" | "none";
  email: string | null;
  isMe: boolean;
  commissionPercent: number | null;
  invite: { id: string; token: string; expiresAt: string } | null;
  stats: AdminStats;
}

interface Billing {
  comped: boolean;
  trialing: boolean;
  seats: number;
  /** Pro cobra por funcionário; Premium é valor fixo. */
  seatsBilled: boolean;
  planMinor: number;
  seatMinor: number;
  totalMinor: number;
}

const inviteUrl = (token: string) => `${window.location.origin}/invito/${token}`;

function useCopy() {
  const tr = useT();
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Sem permissão de clipboard: mostra o texto para copiar manualmente
      window.prompt(tr("Copia il link:", "Copy the link:"), text);
    }
    setCopied(key);
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
  }
  return { copied, copy };
}

export function AdminPanel({
  businessName,
  businessSlug,
  published,
  monthLabel,
  prevHref,
  nextHref,
  totals,
  members,
  billing,
}: {
  businessName: string;
  businessSlug: string;
  published: boolean;
  monthLabel: string;
  prevHref: string;
  nextHref: string | null;
  totals: AdminTotals;
  members: AdminMember[];
  billing: Billing;
}) {
  const tr = useT();
  const router = useRouter();
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [freshInvite, setFreshInvite] = useState<{ name: string; token: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const { copied, copy } = useCopy();

  function run(action: () => Promise<{ error?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  function invite(input: { professionalId?: string; name?: string }, label: string) {
    setError(null);
    startTransition(async () => {
      const result = await createInvite(input);
      if (result.error || !result.token) {
        setError(result.error ?? tr("Non riesco a creare l'invito.", "Couldn't create the invite."));
        return;
      }
      setFreshInvite({ name: label, token: result.token });
      setInviting(false);
      router.refresh();
    });
  }

  const withoutAccess = members.filter((m) => m.access !== "member" && m.active);
  const cancelRate =
    totals.booked + totals.noShow + totals.cancelled > 0
      ? Math.round(
          ((totals.noShow + totals.cancelled) /
            (totals.booked + totals.noShow + totals.cancelled)) *
            100
        )
      : 0;

  const selected = members.find((m) => m.id === openId) ?? null;

  return (
    <div className="space-y-4">
      <PageHero
        title={tr("Pannello titolare", "Admin panel")}
        subtitle={tr(`Panoramica di ${businessName} e di tutto il team`, `Overview of ${businessName} and the whole team`)}
        action={
          <HeroButton onClick={() => { setInviting(true); setFreshInvite(null); }}>
            <IconPlus />
            {tr("Invita collaboratore", "Invite team member")}
          </HeroButton>
        }
      />

      <ErrorNote>{!inviting && !selected && error}</ErrorNote>

      {freshInvite && (
        <Modal title={tr(`Invito pronto${freshInvite.name ? tr(` per ${freshInvite.name}`, ` for ${freshInvite.name}`) : ""}`, `Invite ready${freshInvite.name ? tr(` per ${freshInvite.name}`, ` for ${freshInvite.name}`) : ""}`)} onClose={() => setFreshInvite(null)}>
          <InviteLink name={freshInvite.name} url={inviteUrl(freshInvite.token)} businessName={businessName} />
        </Modal>
      )}

      {inviting && (
        <Modal title={tr("Invita collaboratore", "Invite team member")} onClose={() => setInviting(false)}>
          <InviteForm
            candidates={withoutAccess}
            pending={pending}
            billing={billing}
            onCancel={() => setInviting(false)}
            onInvite={invite}
          />
          <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
        </Modal>
      )}

      {selected && (
        <Modal wide title={selected.name} subtitle={tr(`I numeri di ${monthLabel}`, `${monthLabel}'s numbers`)} onClose={() => setOpenId(null)}>
          <MemberCard
            key={selected.id}
            member={selected}
            businessSlug={businessSlug}
            published={published}
            pending={pending}
            copied={copied}
            onCopy={copy}
            onInvite={() => { setOpenId(null); invite({ professionalId: selected.id }, selected.name); }}
            onRevoke={() => selected.invite && run(() => revokeInvite(selected.invite!.id))}
            onRemove={() => run(() => removeAccess(selected.id))}
            onDelete={() => run(() => deleteMember(selected.id))}
          />
          <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
        </Modal>
      )}

      <div className="flex items-center gap-1.5">
        <Link href={prevHref} className={BTN_ICON} aria-label={tr("Mese precedente", "Previous month")}><IconChevronLeft size={18} /></Link>
        <h3 className="min-w-44 text-center text-[16px] font-bold first-letter:uppercase">{monthLabel}</h3>
        {nextHref && <Link href={nextHref} className={BTN_ICON} aria-label={tr("Mese successivo", "Next month")}><IconChevronRight size={18} /></Link>}
      </div>

      <StatGrid>
        <StatTile icon={IconCalendar} tone="info" label={tr("Appuntamenti del mese", "Appointments this month")} value={totals.booked} hint={tr(`${totals.today} oggi`, `${totals.today} today`)} />
        <StatTile icon={IconChart} label={tr("Incasso previsto", "Expected revenue")} value={formatEUR(totals.expectedMinor)} />
        <StatTile icon={IconCheck} tone="ok" label={tr("Incasso realizzato", "Earned revenue")} value={formatEUR(totals.realizedMinor)} />
        <StatTile icon={IconAlert} tone={cancelRate > 0 ? "warn" : "muted"} label={tr("Assenze e annullamenti", "No-shows and cancellations")} value={`${cancelRate}%`} />
      </StatGrid>

      <Panel
        flush
        icon={IconUsers}
        title="Team"
        subtitle={
          totals.commissionMinor > 0
            ? tr(`Provvigioni del mese: ${formatEUR(totals.commissionMinor)} · restano ${formatEUR(totals.realizedMinor - totals.commissionMinor)} dei servizi`, `Commissions this month: ${formatEUR(totals.commissionMinor)} · ${formatEUR(totals.realizedMinor - totals.commissionMinor)} left from services`)
            : tr("Tocca una persona per vedere numeri, provvigione e accesso", "Tap a person to see their numbers, commission and access")
        }
      >
        {members.length === 0 ? (
          <EmptyState icon={IconUsers}>
            {tr("Ancora nessun collaboratore. Usa", "No team members yet. Use")} <strong>{tr("Invita collaboratore", "Invite team member")}</strong> {tr("per creare il primo e inviare il link di accesso.", "to create the first one and send the access link.")}
          </EmptyState>
        ) : (
          <table className="crm-table">
            <thead>
              <tr>
                <th>{tr("Collaboratore", "Team member")}</th>
                <th className="num hidden xl:table-cell">{tr("Prenotati", "Booked")}</th>
                <th className="num hidden xl:table-cell">{tr("Conclusi", "Completed")}</th>
                <th className="num">{tr("Realizzato", "Earned")}</th>
                <th className="num hidden xl:table-cell">{tr("Provvigione", "Commission")}</th>
                <th className="hidden sm:table-cell">{tr("Accesso", "Access")}</th>
                <th><span className="sr-only">{tr("Apri", "Open")}</span></th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const badge = accessBadge(m, tr);
                return (
                  <tr key={m.id}>
                    <td>
                      <button type="button" onClick={() => { setError(null); setOpenId(m.id); }} className="flex min-w-0 items-center gap-3 text-left">
                        <Avatar name={m.name} src={mediaUrl(m.imagePath)} />
                        <span className="min-w-0">
                          <span className="block font-semibold [overflow-wrap:anywhere]">{m.name}</span>
                          <span className="block text-[13px] text-[var(--label-2)] xl:hidden">{plural(m.stats.booked, tr("prenotato", "booked"), tr("prenotati", "booked"))}</span>
                          <span className="mt-1 block sm:hidden"><Badge tone={badge.tone}>{badge.text}</Badge></span>
                        </span>
                      </button>
                    </td>
                    <td className="num hidden xl:table-cell">{m.stats.booked}</td>
                    <td className="num hidden xl:table-cell">{m.stats.completed}</td>
                    <td className="num font-semibold">{formatEUR(m.stats.realizedMinor)}</td>
                    <td className="num hidden xl:table-cell">
                      {m.commissionPercent != null || m.stats.commissionMinor > 0 ? formatEUR(m.stats.commissionMinor) : "—"}
                    </td>
                    <td className="hidden sm:table-cell"><Badge tone={badge.tone}>{badge.text}</Badge></td>
                    <td className="w-12">
                      <button type="button" onClick={() => { setError(null); setOpenId(m.id); }} aria-label={tr(`Apri ${m.name}`, `Open ${m.name}`)} className="grid size-10 place-items-center rounded-full text-[var(--label-2)] hover:bg-[var(--fill)]">
                        <IconChevronRight size={18} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel
        icon={IconWallet}
        title={tr(`Costo dell'app: ${billing.comped ? "cortesia" : tr(`${formatEUR(billing.totalMinor)} al mese`, `${formatEUR(billing.totalMinor)} per month`)}`, `App subscription: ${billing.comped ? "cortesia" : tr(`${formatEUR(billing.totalMinor)} al mese`, `${formatEUR(billing.totalMinor)} per month`)}`)}
        subtitle={
          <>
            {plural(billing.seats, tr("collaboratore", "team member"), tr("collaboratori", "team members"))} {tr("con accesso proprio.", "with their own login.")}{" "}
            {billing.comped
              ? tr("Nessun costo, né per l'app né per i collaboratori.", "No charge for the app or for team members.")
              : !billing.seatsBilled
                ? tr("Piano Premium: prezzo fisso, collaboratori inclusi", "Premium plan: fixed price, team members included")
                : tr(`${formatEUR(billing.planMinor)} del piano + ${billing.seats} × ${formatEUR(billing.seatMinor)} per collaboratore`, `${formatEUR(billing.planMinor)} plan + ${billing.seats} × ${formatEUR(billing.seatMinor)} per team member`)}
            {!billing.comped && billing.trialing && tr(" · si paga dalla fine della prova gratuita", " · charged from the end of the free trial")}
          </>
        }
        actions={<Link href="/app/billing" className={BTN_GHOST}>{tr("Gestisci piano", "Manage plan")}</Link>}
      />
    </div>
  );
}

function accessBadge(m: AdminMember, tr: Tr): { text: string; tone: Tone } {
  if (!m.active) return { text: tr("Non attivo", "Inactive"), tone: "muted" };
  if (m.access === "member") return { text: m.isMe ? tr("Tu", "You") : tr("Con accesso", "Has access"), tone: "ok" };
  return m.access === "invited" ? { text: tr("Invito in attesa", "Invite pending"), tone: "warn" } : { text: tr("Senza accesso", "No access"), tone: "muted" };
}

function InviteForm({
  candidates,
  pending,
  billing,
  onCancel,
  onInvite,
}: {
  candidates: AdminMember[];
  pending: boolean;
  billing: Billing;
  onCancel: () => void;
  onInvite: (input: { professionalId?: string; name?: string }, label: string) => void;
}) {
  const tr = useT();
  const [choice, setChoice] = useState<string>(candidates[0]?.id ?? "new");
  const [name, setName] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (choice === "new") onInvite({ name: name.trim() }, name.trim());
    else onInvite({ professionalId: choice }, candidates.find((c) => c.id === choice)?.name ?? "");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-[var(--label-2)]">
        {tr("Riceve un link per creare l'account. Quando entra vede solo la sua agenda e i suoi numeri, e ha il suo link di prenotazione.", "They get a link to create an account. Once in, they only see their own calendar and numbers, and get their own booking link.")}
      </p>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Chi vuoi invitare?", "Who do you want to invite?")}</span>
        <select value={choice} onChange={(e) => setChoice(e.target.value)} className="w-full">
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.access === "invited" ? tr(" (crea un nuovo invito)", " (create a new invite)") : ""}
            </option>
          ))}
          <option value="new">{tr("+ Nuovo collaboratore", "+ New team member")}</option>
        </select>
      </label>

      {choice === "new" && (
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Nome del collaboratore", "Team member's name")}</span>
          <input
            required
            minLength={2}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full"
            placeholder={tr("Es.: Marco Rossi", "E.g. Marco Rossi")}
          />
          <span className="mt-1 block text-xs text-[var(--label-2)]">
            {tr("Entra nel Team con i turni degli orari di apertura (li cambi poi in Team).", "They join the Team with shifts matching your opening hours (change them later in Team).")}
          </span>
        </label>
      )}

      {!billing.comped && billing.seatsBilled && (
        <p className="flex items-start gap-2 rounded-[14px] bg-[var(--tint-soft)] px-3 py-2.5 text-sm">
          <IconAlert size={18} className="mt-0.5 shrink-0 text-[var(--tint)]" />
          <span>
            {tr("Quando accetta l'invito, il tuo abbonamento aumenta di", "When the invite is accepted, your subscription goes up by")}{" "}
            <strong>+{formatEUR(billing.seatMinor)}{tr("/mese", "/month")}</strong> {tr("per questo collaboratore (totale con lui:", "for this team member (total with them:")} {formatEUR(billing.totalMinor + billing.seatMinor)}{tr("/mese).", "/month).")}
          </span>
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending || (choice === "new" && name.trim().length < 2)}
          className="bg-tint rounded-full px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? tr("Creazione…", "Creating…") : tr("Crea link di invito", "Create invite link")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium"
        >
          {tr("Annulla", "Cancel")}
        </button>
      </div>
    </form>
  );
}

function InviteLink({ name, url, businessName }: { name: string; url: string; businessName: string }) {
  const tr = useT();
  const { copied, copy } = useCopy();
  const message = tr(`Ciao${name ? `, ${name.split(" ")[0]}` : ""}! Questo è il tuo invito per l'agenda di ${businessName} su Agenda Easy: ${url}`, `Hi${name ? `, ${name.split(" ")[0]}` : ""}! Here's your invite to ${businessName}'s calendar on Agenda Easy: ${url}`);
  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--label-2)]">
        {tr("Invia il link al collaboratore. Vale 7 giorni e si può usare una volta sola.", "Send the link to your team member. It lasts 7 days and works only once.")}
      </p>
      <p className="truncate rounded-[12px] bg-[var(--fill-2)] px-3 py-3 font-mono text-[13px] select-all">{url}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => copy("fresh", url)}
          className="bg-tint inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white"
        >
          <IconLink size={16} />
          {copied === "fresh" ? tr("Copiato!", "Copied!") : tr("Copia link", "Copy link")}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium"
        >
          <IconMail size={16} />
          {tr("Invia su WhatsApp", "Send on WhatsApp")}
        </a>
      </div>
    </div>
  );
}

function MemberCard({
  member: m,
  businessSlug,
  published,
  pending,
  copied,
  onCopy,
  onInvite,
  onRevoke,
  onRemove,
  onDelete,
}: {
  member: AdminMember;
  businessSlug: string;
  published: boolean;
  pending: boolean;
  copied: string | null;
  onCopy: (key: string, text: string) => void;
  onInvite: () => void;
  onRevoke: () => void;
  onRemove: () => void;
  onDelete: () => void;
}) {
  const tr = useT();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canDelete = !m.isMe;
  const dim = m.active ? "" : "opacity-60";
  const ownLink = m.slug ? `/${businessSlug}/${m.slug}` : null;

  const badge = accessBadge(m, tr);

  const stats = [
    { label: tr("Prenotati", "Booked"), value: String(m.stats.booked) },
    { label: tr("Conclusi", "Completed"), value: String(m.stats.completed) },
    { label: tr("Assenze", "No-shows"), value: String(m.stats.noShow) },
    { label: tr("Oggi", "Today"), value: String(m.stats.today) },
    { label: tr("Previsto", "Expected"), value: formatEUR(m.stats.expectedMinor) },
    { label: tr("Realizzato", "Earned"), value: formatEUR(m.stats.realizedMinor) },
    ...(m.commissionPercent != null || m.stats.commissionMinor > 0
      ? [{ label: tr("Provvigione", "Commission"), value: formatEUR(m.stats.commissionMinor) }]
      : []),
  ];

  const ghost = "rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium disabled:opacity-60";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className={`flex min-w-0 flex-1 items-center gap-3 ${dim}`}>
          <Avatar name={m.name} src={mediaUrl(m.imagePath)} size={48} />
          <div className="min-w-0 flex-1"><Badge tone={badge.tone}>{badge.text}</Badge></div>
        </div>
        {canDelete && (
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirmDelete((v) => !v)}
            aria-label={tr(`Elimina ${m.name} dal team`, `Delete ${m.name} from the team`)}
            aria-expanded={confirmDelete}
            title={tr("Elimina dal team", "Delete from team")}
            className={`ui-press -mr-1 grid size-10 shrink-0 place-items-center self-start rounded-full text-[var(--red)] disabled:opacity-60 ${
              confirmDelete ? "bg-red-50" : "hover:bg-red-50"
            }`}
          >
            <IconTrash size={19} />
          </button>
        )}
      </div>

      <div className={`flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4 ${dim}`}>
        <p className="ios-footnote min-w-0 text-[var(--label-2)] [overflow-wrap:anywhere]">
          {m.access === "member"
            ? (m.email ?? tr("Account collegato", "Account linked"))
            : m.access === "invited"
              ? tr(`Invito valido fino al ${new Date(m.invite!.expiresAt).toLocaleDateString(tr.locale)}`, `Invite valid until ${new Date(m.invite!.expiresAt).toLocaleDateString(tr.locale)}`)
              : tr("Non ha ancora un accesso proprio", "No login of their own yet")}
        </p>
        {ownLink && (
          <button
            type="button"
            onClick={() => onCopy(`link-${m.id}`, `${window.location.origin}${ownLink}`)}
            className="inline-flex max-w-full min-w-0 items-start gap-2 self-start rounded-[14px] bg-[var(--fill-2)] px-3 py-1.5 text-left text-[13px] text-[var(--label-2)] md:max-w-[55%] md:shrink-0 md:self-auto"
            title={published ? tr("Copia link di prenotazione", "Copy booking link") : tr("La pagina non è ancora pubblicata", "The page isn't published yet")}
          >
            <IconLink size={15} className="mt-0.5 shrink-0 text-[var(--tint)]" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{copied === `link-${m.id}` ? tr("Link copiato!", "Link copied!") : ownLink}</span>
          </button>
        )}
      </div>

      {canDelete && confirmDelete && (
        <div className="flex flex-wrap items-center gap-2 rounded-[14px] bg-red-50 px-3 py-2.5">
          <span className="w-full text-sm text-red-800 sm:mr-auto sm:w-auto sm:flex-1">
            {tr("Elimina", "Delete")} <strong>{m.name}</strong> {tr("dal team? Sparisce da qui e dalla pagina di prenotazione", "from the team? They disappear from here and from the booking page")}
            {m.access === "invited" ? tr("; l'invito non vale più", "; the invite stops working") : ""}
            {m.access === "member" ? tr(" e perde subito l'accesso all'app", " and they lose app access right away") : ""}{tr(". Lo storico dei numeri resta.", ". The history of their numbers is kept.")}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => { setConfirmDelete(false); onDelete(); }}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--red)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            <IconTrash size={16} />
            {tr("Elimina", "Delete")}
          </button>
          <button type="button" onClick={() => setConfirmDelete(false)} className={ghost}>
            {tr("Mantieni", "Keep")}
          </button>
        </div>
      )}

      <dl className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${dim}`}>
        {stats.map((s) => (
          <div key={s.label} className="rounded-[14px] bg-[var(--fill-2)] px-3 py-2">
            <dt className="text-[11px] text-[var(--label-2)]">{s.label}</dt>
            <dd className="truncate text-[15px] font-semibold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/app?pro=${m.id}`}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium"
        >
          <IconCalendar size={16} className="text-[var(--tint)]" />
          {tr("Vedi e gestisci agenda", "View and manage calendar")}
        </Link>
        <CommissionForm professionalId={m.id} name={m.name} percent={m.commissionPercent} />
        {m.access === "none" && (
          <button type="button" disabled={pending} onClick={onInvite} className="bg-tint rounded-full px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {tr("Invita nell'app", "Invite to the app")}
          </button>
        )}
        {m.access === "invited" && m.invite && (
          <>
            <button
              type="button"
              onClick={() => onCopy(`inv-${m.id}`, inviteUrl(m.invite!.token))}
              className="bg-tint inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white"
            >
              <IconLink size={16} />
              {copied === `inv-${m.id}` ? tr("Copiato!", "Copied!") : tr("Copia invito", "Copy invite")}
            </button>
            <button type="button" disabled={pending} onClick={onRevoke} className={ghost}>
              {tr("Annulla invito", "Cancel invite")}
            </button>
          </>
        )}
        {m.access === "member" && !m.isMe && (
          confirmRemove ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() => { setConfirmRemove(false); onRemove(); }}
                className="rounded-full bg-[var(--red)] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {tr("Conferma rimozione", "Confirm removal")}
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className={ghost}>
                {tr("Mantieni", "Keep")}
              </button>
              <span className="self-center text-xs text-[var(--label-2)]">
                {tr("Perde l'accesso; agenda e storico restano.", "They lose their login; calendar and history stay.")}
              </span>
            </>
          ) : (
            <button type="button" disabled={pending} onClick={() => setConfirmRemove(true)} className={ghost}>
              {tr("Togli accesso", "Remove access")}
            </button>
          )
        )}
      </div>
    </div>
  );
}
