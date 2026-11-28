-- Sambil : livraison de colis avec les chauffeurs TaxiBell.
-- À exécuter une fois dans Supabase (SQL Editor).
alter table public.rides add column if not exists kind text not null default 'taxi' check (kind in ('taxi','sambil'));
alter table public.rides add column if not exists parcel text not null default '' check (char_length(parcel) <= 80);
grant insert (kind, parcel) on public.rides to authenticated;
