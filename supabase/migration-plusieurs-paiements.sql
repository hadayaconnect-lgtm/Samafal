-- Un chauffeur peut accepter plusieurs paiements mobiles (un numéro par opérateur).
-- À exécuter une fois dans Supabase (SQL Editor). Les chauffeurs déjà inscrits ne changent pas.

do $$
declare c text;
begin
  select conname into c
  from pg_constraint
  where conrelid = 'public.driver_wallets'::regclass and contype = 'p';
  if c is not null then
    execute format('alter table public.driver_wallets drop constraint %I', c);
  end if;
end $$;

alter table public.driver_wallets add primary key (driver_id, operator);

grant delete on public.driver_wallets to authenticated;

drop policy if exists wallets_delete on public.driver_wallets;
create policy wallets_delete on public.driver_wallets
  for delete to authenticated using (driver_id = auth.uid());
