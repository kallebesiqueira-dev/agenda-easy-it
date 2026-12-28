-- Agenda Easy Italia, versione 2: tutte le funzioni nuove in una sola migrazione.
--
-- Aggiunge soltanto: nessuna riga esistente viene cancellata e la versione
-- precedente del sito continua a funzionare. APPLICARE PRIMA DEL DEPLOY.

-- ---------------------------------------------------------------------------
-- 1) Prodotti: tabella propria, con magazzino e vendite
-- ---------------------------------------------------------------------------

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 500),
  price_minor integer not null check (price_minor > 0 and price_minor <= 100000000),
  currency text not null default 'EUR' check (currency = 'EUR'),
  image_path text,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists products_business_idx on public.products (business_id, sort_order);

alter table public.products enable row level security;

create policy products_select on public.products
  for select using (
    public.is_business_member(business_id)
    or (active and public.is_business_published(business_id))
  );
create policy products_manage on public.products
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

-- I prodotti vivevano in services (item_type = 'product'): si copiano con lo
-- stesso id. Gli originali restano finché è online la versione precedente
-- (li toglie la migrazione successiva, dopo il deploy).
insert into public.products (id, business_id, name, description, price_minor, currency, image_path, active)
select id, business_id, name, description, price_minor, 'EUR', image_path, active
from public.services
where item_type = 'product' and price_minor is not null
on conflict (id) do nothing;

create table public.product_sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  qty integer not null default 1 check (qty between 1 and 999),
  unit_price_minor integer not null check (unit_price_minor > 0 and unit_price_minor <= 100000000),
  sold_at timestamptz not null default now(),
  recorded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index product_sales_business_sold_idx
  on public.product_sales (business_id, sold_at);

alter table public.product_sales enable row level security;

create policy product_sales_member_select on public.product_sales
  for select using (public.is_business_member(business_id));
create policy product_sales_member_insert on public.product_sales
  for insert with check (public.is_business_member(business_id));
create policy product_sales_manager_delete on public.product_sales
  for delete using (public.is_business_manager(business_id));

alter table public.plans
  add column if not exists features text[] not null default '{}'
    check (array_length(features, 1) is null or array_length(features, 1) <= 12);

-- ---------------------------------------------------------------------------
-- 2) Team: accesso dei collaboratori, link personale e inviti
-- ---------------------------------------------------------------------------

alter table public.professionals
  add column if not exists user_id uuid references auth.users (id) on delete set null;

create unique index if not exists professionals_business_user_uidx
  on public.professionals (business_id, user_id)
  where user_id is not null;

alter table public.professionals
  add column if not exists slug text
    check (slug is null or (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60));

create unique index if not exists professionals_business_slug_uidx
  on public.professionals (business_id, slug)
  where slug is not null;

create or replace function public.slugify(p_text text)
returns text
language sql immutable
set search_path = ''
as $$
  select coalesce(
    nullif(
      trim(both '-' from left(
        regexp_replace(
          translate(lower(coalesce(p_text, '')),
            'áàâãäéèêëíìîïóòôõöúùûüçñ',
            'aaaaaeeeeiiiiooooouuuucn'),
          '[^a-z0-9]+', '-', 'g'),
        50)),
      ''),
    'professionista');
$$;

create or replace function public.professionals_set_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_base text;
  v_candidate text;
  v_n integer := 1;
begin
  if new.slug is not null then
    return new;
  end if;
  v_base := public.slugify(new.display_name);
  if char_length(v_base) < 2 then
    v_base := 'professionista';
  end if;
  v_candidate := v_base;
  while exists (
    select 1 from public.professionals p
    where p.business_id = new.business_id
      and p.slug = v_candidate
      and p.id <> new.id
  ) loop
    v_n := v_n + 1;
    v_candidate := v_base || '-' || v_n;
  end loop;
  new.slug := v_candidate;
  return new;
end;
$$;

drop trigger if exists professionals_set_slug on public.professionals;
create trigger professionals_set_slug
  before insert or update on public.professionals
  for each row execute function public.professionals_set_slug();

do $$
declare
  r record;
begin
  for r in select id from public.professionals where slug is null order by business_id, display_name loop
    update public.professionals set slug = null where id = r.id;
  end loop;
end;
$$;

create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  token text not null unique check (char_length(token) between 24 and 64),
  status public.member_invite_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '7 days',
  created_by uuid not null references auth.users (id),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists team_invites_business_idx
  on public.team_invites (business_id, created_at desc);

create unique index if not exists team_invites_one_pending_uidx
  on public.team_invites (professional_id)
  where status = 'pending';

alter table public.team_invites enable row level security;

drop policy if exists team_invites_manager_all on public.team_invites;
create policy team_invites_manager_all on public.team_invites
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create or replace function public.accept_team_invite(p_token text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.team_invites%rowtype;
  v_prof public.professionals%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_invite
  from public.team_invites i
  where i.token = p_token
  for update;

  if not found or v_invite.status = 'revoked' then
    raise exception 'invite_invalid';
  end if;
  if v_invite.status = 'accepted' then
    if v_invite.accepted_by = v_uid then
      return v_invite.business_id;
    end if;
    raise exception 'invite_used';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'invite_expired';
  end if;

  if exists (
    select 1 from public.business_members m
    where m.user_id = v_uid and m.invite_status = 'accepted'
  ) then
    raise exception 'already_member';
  end if;

  select * into v_prof
  from public.professionals p
  where p.id = v_invite.professional_id
    and p.business_id = v_invite.business_id
  for update;
  if not found then
    raise exception 'invite_invalid';
  end if;
  if v_prof.user_id is not null and v_prof.user_id <> v_uid then
    raise exception 'professional_taken';
  end if;

  insert into public.business_members (business_id, user_id, role, invite_status)
  values (v_invite.business_id, v_uid, 'professional', 'accepted');

  update public.professionals
     set user_id = v_uid, active = true
   where id = v_prof.id;

  update public.team_invites
     set status = 'accepted', accepted_by = v_uid, accepted_at = now()
   where id = v_invite.id;

  return v_invite.business_id;
end;
$$;


revoke execute on function public.accept_team_invite from public, anon;
grant execute on function public.accept_team_invite to authenticated;

create or replace function public.is_own_professional(target_professional uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.professionals p
    join public.business_members m
      on m.business_id = p.business_id
     and m.user_id = p.user_id
     and m.invite_status = 'accepted'
    where p.id = target_professional
      and p.user_id = (select auth.uid())
  );
$$;

drop policy if exists appointments_member_select on public.appointments;
drop policy if exists appointments_member_write on public.appointments;
drop policy if exists appointments_member_update on public.appointments;

create policy appointments_select on public.appointments
  for select using (
    public.is_business_manager(business_id)
    or (public.is_business_member(business_id) and public.is_own_professional(professional_id))
  );
create policy appointments_manager_insert on public.appointments
  for insert with check (public.is_business_manager(business_id));
create policy appointments_update on public.appointments
  for update using (
    public.is_business_manager(business_id)
    or (public.is_business_member(business_id) and public.is_own_professional(professional_id))
  )
  with check (
    public.is_business_manager(business_id)
    or (public.is_business_member(business_id) and public.is_own_professional(professional_id))
  );

drop policy if exists customers_member_all on public.customers;
create policy customers_select on public.customers
  for select using (
    public.is_business_manager(business_id)
    or exists (
      select 1 from public.appointments a
      where a.customer_id = customers.id
        and public.is_own_professional(a.professional_id)
    )
  );
create policy customers_manager_write on public.customers
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

drop policy if exists payments_member_select on public.payments;
drop policy if exists payments_member_insert on public.payments;
create policy payments_select on public.payments
  for select using (
    public.is_business_manager(business_id)
    or exists (
      select 1 from public.appointments a
      where a.id = payments.appointment_id
        and public.is_own_professional(a.professional_id)
    )
  );
create policy payments_insert on public.payments
  for insert with check (
    public.is_business_manager(business_id)
    or exists (
      select 1 from public.appointments a
      where a.id = payments.appointment_id
        and public.is_own_professional(a.professional_id)
    )
  );

drop policy if exists product_sales_member_select on public.product_sales;
create policy product_sales_select on public.product_sales
  for select using (
    public.is_business_manager(business_id)
    or (public.is_business_member(business_id) and recorded_by = (select auth.uid()))
  );

alter table public.professionals
  add column if not exists archived_at timestamptz;

create index if not exists professionals_business_live_idx
  on public.professionals (business_id)
  where archived_at is null;

-- Il pubblico legge solo le colonne della vetrina: non l'account collegato.
revoke select on public.professionals from anon;
grant select (id, business_id, display_name, active, image_path, slug, archived_at)
  on public.professionals to anon;

-- ---------------------------------------------------------------------------
-- 3) Porta un amico e nuove attività con orario già salvato
-- ---------------------------------------------------------------------------

alter table public.businesses
  add column if not exists referral_comped boolean not null default false;

create or replace function public.gen_referral_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (
      select 1 from public.businesses where referral_code = code
    );
  end loop;
  return code;
end;
$$;

alter table public.businesses
  add column if not exists referral_code text unique;

do $$
declare r record;
begin
  for r in select id from public.businesses where referral_code is null loop
    update public.businesses
      set referral_code = public.gen_referral_code()
      where id = r.id;
  end loop;
end $$;

alter table public.businesses
  alter column referral_code set default public.gen_referral_code();
alter table public.businesses
  alter column referral_code set not null;

create table if not exists public.referrals (
  referred_business_id uuid primary key references public.businesses (id) on delete cascade,
  referrer_business_id uuid not null references public.businesses (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint referrals_no_self check (referred_business_id <> referrer_business_id)
);
create index if not exists referrals_referrer_idx
  on public.referrals (referrer_business_id);

alter table public.referrals enable row level security;

create policy referrals_referrer_select on public.referrals
  for select using (public.is_business_member(referrer_business_id));

create or replace function public.refresh_referral_comp(p_referrer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal constant int := 10;
  v_active int;
begin
  select count(*) into v_active
  from public.referrals r
  join public.subscriptions s on s.business_id = r.referred_business_id
  where r.referrer_business_id = p_referrer
    and s.status = 'active';

  update public.businesses
  set referral_comped = (v_active >= v_goal)
  where id = p_referrer
    and referral_comped is distinct from (v_active >= v_goal);
end;
$$;

revoke execute on function public.refresh_referral_comp(uuid) from public, anon;

drop function if exists public.create_business(text, text, public.business_type, text);

create or replace function public.create_business(
  p_name text,
  p_slug text,
  p_business_type public.business_type,
  p_timezone text,
  p_ref_code text default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_referrer uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.businesses (name, slug, business_type, timezone, referral_code)
  values (
    p_name, p_slug, p_business_type, p_timezone,
    public.gen_referral_code()
  )
  returning id into v_id;

  insert into public.business_members (business_id, user_id, role, invite_status)
  values (v_id, (select auth.uid()), 'owner', 'accepted');

  insert into public.business_hours (business_id, weekday, opens_at, closes_at, is_closed)
  select v_id, d, '09:00', '18:00', d = 0
  from generate_series(0, 6) as d;

  if p_ref_code is not null and length(trim(p_ref_code)) > 0 then
    select id into v_referrer
    from public.businesses
    where referral_code = upper(trim(p_ref_code));

    if v_referrer is not null and v_referrer <> v_id then
      insert into public.referrals (referred_business_id, referrer_business_id)
      values (v_id, v_referrer)
      on conflict (referred_business_id) do nothing;
    end if;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.create_business(text, text, public.business_type, text, text)
  from public, anon;
grant execute on function public.create_business(text, text, public.business_type, text, text)
  to authenticated;
grant select (referral_comped) on public.businesses to anon;

-- ---------------------------------------------------------------------------
-- 4) Prezzo del servizio facoltativo e foto fino a 15 MB
-- ---------------------------------------------------------------------------

alter table public.services alter column price_minor drop not null;
alter table public.services drop constraint if exists services_price_minor_check;
alter table public.services
  add constraint services_price_minor_check
  check (price_minor is null or (price_minor > 0 and price_minor <= 100000000));

alter table public.appointments alter column service_price_minor drop not null;
alter table public.appointments drop constraint if exists appointments_service_price_minor_check;
alter table public.appointments
  add constraint appointments_service_price_minor_check
  check (service_price_minor is null or service_price_minor > 0);

update storage.buckets
   set file_size_limit = 15728640
 where id = 'media';

-- ---------------------------------------------------------------------------
-- 5) Abbonamenti dei clienti (da non confondere con l'abbonamento ad Agenda Easy)
-- ---------------------------------------------------------------------------

-- Metodi di pagamento usati in Italia. I valori storici restano.
alter type public.payment_method add value if not exists 'contanti';
alter type public.payment_method add value if not exists 'carta';
alter type public.payment_method add value if not exists 'bonifico';
alter type public.payment_method add value if not exists 'altro';

do $$ begin
  create type public.membership_status as enum ('active', 'suspended', 'canceled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.membership_payment_status as enum
    ('pending', 'paid', 'partial', 'canceled');
exception when duplicate_object then null; end $$;


create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 800),
  price_minor integer not null check (price_minor > 0 and price_minor <= 100000000),
  currency text not null default 'EUR' check (currency = 'EUR'),
  period_months integer check (period_months is null or period_months between 1 and 24),
  included_services integer check (included_services is null or included_services between 1 and 999),
  benefits text[] not null default '{}'
    check (array_length(benefits, 1) is null or array_length(benefits, 1) <= 12),
  usage_rules text check (char_length(usage_rules) <= 800),
  default_duration_months integer check (default_duration_months is null or default_duration_months between 1 and 120),
  auto_renew boolean not null default true,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists membership_plans_business_idx
  on public.membership_plans (business_id, sort_order);

alter table public.membership_plans enable row level security;

create policy membership_plans_member_select on public.membership_plans
  for select using (public.is_business_member(business_id));
create policy membership_plans_manage on public.membership_plans
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create table if not exists public.client_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  plan_id uuid not null references public.membership_plans (id) on delete restrict,
  price_minor integer not null check (price_minor > 0 and price_minor <= 100000000),
  period_months integer check (period_months is null or period_months between 1 and 24),
  included_services integer check (included_services is null or included_services between 1 and 999),
  auto_renew boolean not null default true,
  started_at date not null default (now() at time zone 'utc')::date,
  next_due_date date,
  ends_at date,
  status public.membership_status not null default 'active',
  canceled_at timestamptz,
  notes text check (char_length(notes) <= 1000),
  recorded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= started_at)
);

create index if not exists client_memberships_business_idx
  on public.client_memberships (business_id, status);
create index if not exists client_memberships_customer_idx
  on public.client_memberships (customer_id);
create index if not exists client_memberships_due_idx
  on public.client_memberships (business_id, next_due_date)
  where status = 'active';

alter table public.client_memberships enable row level security;

create policy client_memberships_member_select on public.client_memberships
  for select using (public.is_business_member(business_id));
create policy client_memberships_member_insert on public.client_memberships
  for insert with check (public.is_business_member(business_id));
create policy client_memberships_manager_update on public.client_memberships
  for update using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));
create policy client_memberships_manager_delete on public.client_memberships
  for delete using (public.is_business_manager(business_id));

create table if not exists public.membership_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  membership_id uuid not null references public.client_memberships (id) on delete cascade,
  due_date date not null,
  amount_due_minor integer not null check (amount_due_minor > 0 and amount_due_minor <= 100000000),
  amount_paid_minor integer not null default 0
    check (amount_paid_minor >= 0 and amount_paid_minor <= 100000000),
  paid_at timestamptz,
  method public.payment_method,
  transaction_ref text check (char_length(transaction_ref) <= 120),
  status public.membership_payment_status not null default 'pending',
  notes text check (char_length(notes) <= 500),
  recorded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  check (status <> 'paid' or (paid_at is not null and amount_paid_minor >= amount_due_minor)),
  check (status <> 'partial' or (paid_at is not null and amount_paid_minor > 0 and amount_paid_minor < amount_due_minor)),
  check (status <> 'pending' or (paid_at is null and amount_paid_minor = 0))
);

create index if not exists membership_payments_business_idx
  on public.membership_payments (business_id, due_date);
create index if not exists membership_payments_membership_idx
  on public.membership_payments (membership_id, due_date);

alter table public.membership_payments enable row level security;

create policy membership_payments_member_select on public.membership_payments
  for select using (public.is_business_member(business_id));
create policy membership_payments_member_insert on public.membership_payments
  for insert with check (public.is_business_member(business_id));
create policy membership_payments_manager_update on public.membership_payments
  for update using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));
create policy membership_payments_manager_delete on public.membership_payments
  for delete using (public.is_business_manager(business_id));

create table if not exists public.membership_usage (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  membership_id uuid not null references public.client_memberships (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete set null,
  used_at timestamptz not null default now(),
  note text check (char_length(note) <= 300),
  recorded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index if not exists membership_usage_membership_idx
  on public.membership_usage (membership_id, used_at);
create unique index if not exists membership_usage_appointment_uniq
  on public.membership_usage (appointment_id)
  where appointment_id is not null;

alter table public.membership_usage enable row level security;

create policy membership_usage_member_select on public.membership_usage
  for select using (public.is_business_member(business_id));
create policy membership_usage_member_insert on public.membership_usage
  for insert with check (public.is_business_member(business_id));
create policy membership_usage_manager_delete on public.membership_usage
  for delete using (public.is_business_manager(business_id));

create table if not exists public.membership_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  membership_id uuid not null references public.client_memberships (id) on delete cascade,
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'manual')),
  body text not null check (char_length(body) between 1 and 2000),
  sent_at timestamptz not null default now(),
  recorded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index if not exists membership_messages_membership_idx
  on public.membership_messages (membership_id, sent_at);

alter table public.membership_messages enable row level security;

create policy membership_messages_member_select on public.membership_messages
  for select using (public.is_business_member(business_id));
create policy membership_messages_member_insert on public.membership_messages
  for insert with check (public.is_business_member(business_id));
create policy membership_messages_manager_delete on public.membership_messages
  for delete using (public.is_business_manager(business_id));

-- ---------------------------------------------------------------------------
-- 6) Magazzino dei prodotti
-- ---------------------------------------------------------------------------

alter table public.products
  add column if not exists cost_minor integer
    check (cost_minor is null or (cost_minor >= 0 and cost_minor <= 100000000)),
  add column if not exists sku text check (sku is null or char_length(sku) <= 60),
  add column if not exists track_stock boolean not null default false,
  add column if not exists stock integer not null default 0,
  add column if not exists min_stock integer not null default 0 check (min_stock >= 0);

alter table public.product_sales
  add column if not exists customer_id uuid references public.customers (id) on delete set null,
  add column if not exists discount_minor integer not null default 0 check (discount_minor >= 0),
  add column if not exists method public.payment_method;

create index if not exists product_sales_customer_idx
  on public.product_sales (customer_id) where customer_id is not null;

create table if not exists public.product_stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in ('sale', 'undo_sale', 'adjustment', 'restock')),
  sale_id uuid references public.product_sales (id) on delete set null,
  note text check (char_length(note) <= 300),
  recorded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index if not exists product_stock_movements_idx
  on public.product_stock_movements (business_id, product_id, created_at);

alter table public.product_stock_movements enable row level security;

create policy product_stock_movements_member_select on public.product_stock_movements
  for select using (public.is_business_member(business_id));
create policy product_stock_movements_manager_manage on public.product_stock_movements
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create or replace function public.sync_product_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track boolean;
  v_stock integer;
begin
  if tg_op = 'INSERT' then
    select track_stock, stock into v_track, v_stock
    from public.products where id = new.product_id;
    if coalesce(v_track, false) then
      if v_stock < new.qty then
        raise exception 'insufficient_stock' using errcode = 'P0001';
      end if;
      update public.products set stock = stock - new.qty where id = new.product_id;
      insert into public.product_stock_movements
        (business_id, product_id, delta, reason, sale_id, recorded_by)
      values (new.business_id, new.product_id, -new.qty, 'sale', new.id, new.recorded_by);
    end if;
    return new;

  elsif tg_op = 'DELETE' then
    select track_stock into v_track
    from public.products where id = old.product_id;
    if coalesce(v_track, false) then
      update public.products set stock = stock + old.qty where id = old.product_id;
      insert into public.product_stock_movements
        (business_id, product_id, delta, reason, sale_id, recorded_by)
      values (old.business_id, old.product_id, old.qty, 'undo_sale', null, old.recorded_by);
    end if;
    return old;
  end if;
  return null;
end;
$$;

revoke execute on function public.sync_product_stock() from public, anon, authenticated;

drop trigger if exists product_sales_stock_sync on public.product_sales;
create trigger product_sales_stock_sync
  after insert or delete on public.product_sales
  for each row execute function public.sync_product_stock();

revoke select on public.products from anon;
grant select (
  id, business_id, name, description, price_minor, currency, image_path, active, sort_order
) on public.products to anon;

-- ---------------------------------------------------------------------------
-- 7) Piani Pro e Premium: chi è già iscritto riceve il Premium senza pagare di più
-- ---------------------------------------------------------------------------

do $$ begin
  create type public.plan_tier as enum ('pro', 'premium');
exception when duplicate_object then null; end $$;

alter table public.subscriptions
  add column if not exists plan_tier public.plan_tier not null default 'pro';

alter table public.businesses
  add column if not exists premium_grandfathered boolean not null default false;

update public.businesses set premium_grandfathered = true
  where premium_grandfathered = false;

-- ---------------------------------------------------------------------------
-- 8) Easy Rewards: cashback, clienti VIP e automazioni (Premium)
-- ---------------------------------------------------------------------------

create table if not exists public.cashback_config (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  enabled boolean not null default false,
  percent integer not null default 5 check (percent between 1 and 90),
  min_spend_minor integer not null default 0 check (min_spend_minor >= 0),
  validity_days integer check (validity_days is null or validity_days between 1 and 3650),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.cashback_config enable row level security;
create policy cashback_config_member_select on public.cashback_config
  for select using (public.is_business_member(business_id));
create policy cashback_config_manage on public.cashback_config
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create table if not exists public.cashback_credits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  amount_minor integer not null check (amount_minor > 0),
  remaining_minor integer not null check (remaining_minor >= 0),
  source_appointment_id uuid references public.appointments (id) on delete set null,
  earned_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  check (remaining_minor <= amount_minor)
);

create unique index if not exists cashback_credits_appointment_uniq
  on public.cashback_credits (source_appointment_id)
  where source_appointment_id is not null;
create index if not exists cashback_credits_wallet_idx
  on public.cashback_credits (business_id, customer_id, expires_at);

alter table public.cashback_credits enable row level security;
create policy cashback_credits_member_select on public.cashback_credits
  for select using (public.is_business_member(business_id));
create policy cashback_credits_manage on public.cashback_credits
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create table if not exists public.cashback_redemptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  amount_minor integer not null check (amount_minor > 0),
  note text check (char_length(note) <= 300),
  recorded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists cashback_redemptions_wallet_idx
  on public.cashback_redemptions (business_id, customer_id, created_at);

alter table public.cashback_redemptions enable row level security;
create policy cashback_redemptions_member_select on public.cashback_redemptions
  for select using (public.is_business_member(business_id));
create policy cashback_redemptions_manage on public.cashback_redemptions
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create or replace function public.grant_cashback_on_complete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.cashback_config%rowtype;
  v_base integer;
  v_amount integer;
  v_expires timestamptz;
begin
  if new.status <> 'completed' or old.status = 'completed' then
    return new;
  end if;

  select * into v_cfg from public.cashback_config where business_id = new.business_id;
  if not found or not v_cfg.enabled then
    return new;
  end if;

  v_base := coalesce(new.service_price_minor, 0);
  if v_base < greatest(v_cfg.min_spend_minor, 1) then
    return new;
  end if;

  if exists (
    select 1 from public.membership_usage u where u.appointment_id = new.id
  ) then
    return new;
  end if;

  v_amount := floor(v_base * v_cfg.percent / 100.0);
  if v_amount <= 0 then
    return new;
  end if;

  v_expires := case
    when v_cfg.validity_days is null then null
    else now() + make_interval(days => v_cfg.validity_days)
  end;

  insert into public.cashback_credits
    (business_id, customer_id, amount_minor, remaining_minor, source_appointment_id, expires_at)
  values
    (new.business_id, new.customer_id, v_amount, v_amount, new.id, v_expires)
  on conflict (source_appointment_id) where source_appointment_id is not null do nothing;

  return new;
end;
$$;

revoke execute on function public.grant_cashback_on_complete() from public, anon, authenticated;

drop trigger if exists appointments_grant_cashback on public.appointments;
create trigger appointments_grant_cashback
  after update of status on public.appointments
  for each row execute function public.grant_cashback_on_complete();

create table if not exists public.vip_config (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  enabled boolean not null default false,
  metric text not null default 'spend' check (metric in ('spend', 'visits')),
  window_days integer not null default 365 check (window_days between 30 and 3650),
  threshold_argento integer not null default 20000 check (threshold_argento >= 0),
  threshold_oro integer not null default 50000 check (threshold_oro >= 0),
  threshold_diamante integer not null default 100000 check (threshold_diamante >= 0),
  benefit_bronzo text check (char_length(benefit_bronzo) <= 200),
  benefit_argento text check (char_length(benefit_argento) <= 200),
  benefit_oro text check (char_length(benefit_oro) <= 200),
  benefit_diamante text check (char_length(benefit_diamante) <= 200),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.vip_config enable row level security;
create policy vip_config_member_select on public.vip_config
  for select using (public.is_business_member(business_id));
create policy vip_config_manage on public.vip_config
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

create table if not exists public.automation_config (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  inactive_enabled boolean not null default true,
  inactive_days integer not null default 60 check (inactive_days between 7 and 3650),
  cashback_expiring_enabled boolean not null default true,
  cashback_expiring_days integer not null default 7 check (cashback_expiring_days between 1 and 365),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.automation_config enable row level security;
create policy automation_config_member_select on public.automation_config
  for select using (public.is_business_member(business_id));
create policy automation_config_manage on public.automation_config
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

-- ---------------------------------------------------------------------------
-- 9) Area cliente con codice via e-mail
-- ---------------------------------------------------------------------------

alter table public.customers
  add column if not exists email text
    check (email is null or char_length(email) <= 160);

create table if not exists public.customer_otp (
  customer_id uuid primary key references public.customers (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  code_hash text not null,
  email text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.customer_otp enable row level security;

create table if not exists public.customer_sessions (
  token uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists customer_sessions_customer_idx
  on public.customer_sessions (customer_id);
alter table public.customer_sessions enable row level security;

-- ---------------------------------------------------------------------------
-- 10) I dati economici li legge solo chi gestisce
-- ---------------------------------------------------------------------------

drop policy if exists membership_plans_member_select on public.membership_plans;
drop policy if exists product_stock_movements_member_select on public.product_stock_movements;
drop policy if exists cashback_config_member_select on public.cashback_config;
drop policy if exists cashback_credits_member_select on public.cashback_credits;
drop policy if exists cashback_redemptions_member_select on public.cashback_redemptions;
drop policy if exists vip_config_member_select on public.vip_config;
drop policy if exists automation_config_member_select on public.automation_config;

drop policy if exists client_memberships_member_select on public.client_memberships;
create policy client_memberships_manager_select on public.client_memberships
  for select using (public.is_business_manager(business_id));

drop policy if exists membership_payments_member_select on public.membership_payments;
create policy membership_payments_manager_select on public.membership_payments
  for select using (public.is_business_manager(business_id));

drop policy if exists membership_usage_member_select on public.membership_usage;
create policy membership_usage_manager_select on public.membership_usage
  for select using (public.is_business_manager(business_id));

drop policy if exists membership_messages_member_select on public.membership_messages;
create policy membership_messages_manager_select on public.membership_messages
  for select using (public.is_business_manager(business_id));

-- ---------------------------------------------------------------------------
-- 11) Colonne di costo e cortesia: cambiano solo lato server
-- ---------------------------------------------------------------------------

drop trigger if exists businesses_protect_comped on public.businesses;
drop function if exists public.protect_business_comped();

create or replace function public.protect_business_billing_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.comped is distinct from old.comped
      or new.referral_comped is distinct from old.referral_comped
      or new.premium_grandfathered is distinct from old.premium_grandfathered
      or new.referral_code is distinct from old.referral_code
      or new.id is distinct from old.id
      or new.created_at is distinct from old.created_at
    then
      raise exception 'protected_business_columns'
        using errcode = '42501',
              hint = 'comped, referral_comped, premium_grandfathered, referral_code, id e created_at cambiano solo lato server.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists businesses_protect_billing_columns on public.businesses;
create trigger businesses_protect_billing_columns
  before update on public.businesses
  for each row
  execute function public.protect_business_billing_columns();

-- ---------------------------------------------------------------------------
-- 12) Ogni riferimento deve essere della stessa attività
-- ---------------------------------------------------------------------------

create or replace function public.enforce_same_business()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_ref uuid;
  v_ok boolean;
  i int := 0;
begin
  while i < tg_nargs loop
    v_ref := (v_row ->> tg_argv[i])::uuid;
    if v_ref is not null then
      execute format(
        'select exists (select 1 from public.%I r where r.id = $1 and r.business_id = $2)',
        tg_argv[i + 1]
      ) into v_ok using v_ref, new.business_id;
      if not v_ok then
        raise exception 'business_mismatch' using errcode = '42501';
      end if;
    end if;
    i := i + 2;
  end loop;
  return new;
end;
$$;

revoke execute on function public.enforce_same_business() from public, anon, authenticated;

drop trigger if exists professional_shifts_same_business on public.professional_shifts;
create trigger professional_shifts_same_business
  before insert or update of business_id, professional_id on public.professional_shifts
  for each row execute function public.enforce_same_business('professional_id', 'professionals');

drop trigger if exists breaks_same_business on public.breaks;
create trigger breaks_same_business
  before insert or update of business_id, professional_id on public.breaks
  for each row execute function public.enforce_same_business('professional_id', 'professionals');

drop trigger if exists appointments_same_business on public.appointments;
create trigger appointments_same_business
  before insert or update of business_id, customer_id, professional_id, service_id on public.appointments
  for each row execute function public.enforce_same_business('customer_id', 'customers', 'professional_id', 'professionals', 'service_id', 'services');

drop trigger if exists payments_same_business on public.payments;
create trigger payments_same_business
  before insert or update of business_id, appointment_id on public.payments
  for each row execute function public.enforce_same_business('appointment_id', 'appointments');

drop trigger if exists product_sales_same_business on public.product_sales;
create trigger product_sales_same_business
  before insert or update of business_id, customer_id, product_id on public.product_sales
  for each row execute function public.enforce_same_business('customer_id', 'customers', 'product_id', 'products');

drop trigger if exists team_invites_same_business on public.team_invites;
create trigger team_invites_same_business
  before insert or update of business_id, professional_id on public.team_invites
  for each row execute function public.enforce_same_business('professional_id', 'professionals');

drop trigger if exists client_memberships_same_business on public.client_memberships;
create trigger client_memberships_same_business
  before insert or update of business_id, customer_id, plan_id on public.client_memberships
  for each row execute function public.enforce_same_business('customer_id', 'customers', 'plan_id', 'membership_plans');

drop trigger if exists membership_payments_same_business on public.membership_payments;
create trigger membership_payments_same_business
  before insert or update of business_id, membership_id on public.membership_payments
  for each row execute function public.enforce_same_business('membership_id', 'client_memberships');

drop trigger if exists membership_usage_same_business on public.membership_usage;
create trigger membership_usage_same_business
  before insert or update of business_id, membership_id, appointment_id on public.membership_usage
  for each row execute function public.enforce_same_business('membership_id', 'client_memberships', 'appointment_id', 'appointments');

drop trigger if exists membership_messages_same_business on public.membership_messages;
create trigger membership_messages_same_business
  before insert or update of business_id, membership_id on public.membership_messages
  for each row execute function public.enforce_same_business('membership_id', 'client_memberships');

drop trigger if exists product_stock_movements_same_business on public.product_stock_movements;
create trigger product_stock_movements_same_business
  before insert or update of business_id, product_id, sale_id on public.product_stock_movements
  for each row execute function public.enforce_same_business('product_id', 'products', 'sale_id', 'product_sales');

drop trigger if exists cashback_credits_same_business on public.cashback_credits;
create trigger cashback_credits_same_business
  before insert or update of business_id, customer_id, source_appointment_id on public.cashback_credits
  for each row execute function public.enforce_same_business('customer_id', 'customers', 'source_appointment_id', 'appointments');

drop trigger if exists cashback_redemptions_same_business on public.cashback_redemptions;
create trigger cashback_redemptions_same_business
  before insert or update of business_id, customer_id on public.cashback_redemptions
  for each row execute function public.enforce_same_business('customer_id', 'customers');

-- ---------------------------------------------------------------------------
-- 13) Abbonamento ad Agenda Easy: pausa gratuita e disdetta
-- ---------------------------------------------------------------------------

alter table public.subscriptions
  add column if not exists billing_paused_at timestamptz;

alter table public.subscriptions
  add column if not exists access_until timestamptz;

-- ---------------------------------------------------------------------------
-- 14) Provvigioni, promemoria WhatsApp, ferie e chiusure
-- ---------------------------------------------------------------------------

create table if not exists public.professional_commissions (
  professional_id uuid primary key references public.professionals (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  percent smallint not null check (percent between 0 and 100),
  updated_at timestamptz not null default now()
);
create index if not exists professional_commissions_business_idx
  on public.professional_commissions (business_id);

alter table public.professional_commissions enable row level security;
revoke all on public.professional_commissions from anon, authenticated;
grant select, insert, update, delete on public.professional_commissions to authenticated;

drop policy if exists professional_commissions_manage on public.professional_commissions;
create policy professional_commissions_manage on public.professional_commissions
  for all using (public.is_business_manager(business_id))
  with check (public.is_business_manager(business_id));

drop trigger if exists professional_commissions_same_business on public.professional_commissions;
create trigger professional_commissions_same_business
  before insert or update of business_id, professional_id on public.professional_commissions
  for each row execute function public.enforce_same_business('professional_id', 'professionals');

alter table public.appointments
  add column if not exists commission_percent smallint
  check (commission_percent is null or commission_percent between 0 and 100);

create or replace function public.snapshot_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee boolean := (select auth.uid()) is not null
    and not public.is_business_manager(new.business_id);
begin
  if tg_op = 'UPDATE' and v_employee then
    new.service_price_minor := old.service_price_minor;
    new.commission_percent := old.commission_percent;
  end if;

  if new.status <> 'completed' then
    new.commission_percent := null;
  elsif tg_op = 'INSERT' or old.status <> 'completed' then
    new.commission_percent := (
      select c.percent from public.professional_commissions c
      where c.professional_id = new.professional_id
    );
  end if;
  return new;
end;
$$;
revoke execute on function public.snapshot_commission() from public, anon, authenticated;

drop trigger if exists appointments_commission_snapshot on public.appointments;
create trigger appointments_commission_snapshot
  before insert or update on public.appointments
  for each row execute function public.snapshot_commission();

alter table public.appointments
  add column if not exists whatsapp_reminded_at timestamptz;

create table if not exists public.time_off (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  professional_id uuid references public.professionals (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  starts_at time,
  ends_at time,
  reason text check (char_length(reason) between 1 and 60),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 366),
  check (
    (starts_at is null and ends_at is null)
    or (starts_at is not null and ends_at is not null
        and starts_at < ends_at and starts_on = ends_on)
  )
);
create index if not exists time_off_business_idx on public.time_off (business_id, ends_on);

alter table public.time_off enable row level security;
revoke all on public.time_off from anon, authenticated;
grant select, insert, update, delete on public.time_off to authenticated;

drop policy if exists time_off_member_select on public.time_off;
create policy time_off_member_select on public.time_off
  for select using (public.is_business_member(business_id));
drop policy if exists time_off_manager_insert on public.time_off;
create policy time_off_manager_insert on public.time_off
  for insert with check (public.is_business_manager(business_id));
drop policy if exists time_off_manager_delete on public.time_off;
create policy time_off_manager_delete on public.time_off
  for delete using (public.is_business_manager(business_id));

drop trigger if exists time_off_same_business on public.time_off;
create trigger time_off_same_business
  before insert or update of business_id, professional_id on public.time_off
  for each row execute function public.enforce_same_business('professional_id', 'professionals');

-- ---------------------------------------------------------------------------
-- 15) Telefoni italiani e colore iniziale
-- ---------------------------------------------------------------------------

-- Il controllo accettava solo 10-11 cifre: un fisso o un cellulare di 9 cifre
-- faceva fallire la prenotazione. Le righe esistenti restano valide.
alter table public.customers drop constraint if exists customers_phone_check;
alter table public.customers
  add constraint customers_phone_check check (phone ~ '^\d{8,12}$');

-- Le attività NUOVE nascono con il viola di Agenda Easy. Quelle esistenti
-- mantengono il loro colore.
alter table public.businesses alter column brand_primary set default '#7c3aed';
