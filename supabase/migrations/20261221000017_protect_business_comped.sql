-- SEC: la colonna comped di businesses cambia solo lato server.
--
-- La policy businesses_manager_update permette al titolare di aggiornare la
-- propria riga di businesses, e il ruolo `authenticated` ha UPDATE sull'intera
-- tabella. Con la anon key (pubblica) e il JWT del proprio login, qualsiasi
-- titolare poteva chiamare PATCH /rest/v1/businesses?id=eq.<id>
-- {"comped": true} e usare l'app gratis per sempre.
--
-- Revocare UPDATE solo su quella colonna non basta in Postgres finché esiste
-- il GRANT di UPDATE sull'intera tabella, quindi il blocco è un trigger. Scatta
-- solo per i ruoli client (authenticated/anon): service_role e le funzioni
-- SECURITY DEFINER continuano a funzionare normalmente.

create or replace function public.protect_business_comped()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.comped is distinct from old.comped
      or new.id is distinct from old.id
      or new.created_at is distinct from old.created_at
    then
      raise exception 'protected_business_columns'
        using errcode = '42501',
              hint = 'comped, id e created_at cambiano solo lato server.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists businesses_protect_comped on public.businesses;
create trigger businesses_protect_comped
  before update on public.businesses
  for each row
  execute function public.protect_business_comped();
