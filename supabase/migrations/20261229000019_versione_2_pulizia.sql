-- APPLICARE SOLO DOPO IL DEPLOY della versione 2.

-- 1) I prodotti ora stanno in public.products: via le copie rimaste in services
--    (quelle con vecchie prenotazioni restano, ma disattivate).
delete from public.services s
 where s.item_type = 'product'
   and exists (select 1 from public.products p where p.id = s.id)
   and not exists (select 1 from public.appointments a where a.service_id = s.id);
update public.services set active = false where item_type = 'product' and active;

-- 2) I dati dell'abbonamento li legge solo chi gestisce l'attività. Prima del
--    deploy il codice li leggeva anche con l'accesso del collaboratore.
drop policy if exists subscriptions_member_select on public.subscriptions;
drop policy if exists subscriptions_manager_select on public.subscriptions;
create policy subscriptions_manager_select on public.subscriptions
  for select using (public.is_business_manager(business_id));
