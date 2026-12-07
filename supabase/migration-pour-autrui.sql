-- Course pour quelqu'un d'autre : prénom et numéro de la personne transportée.
-- À exécuter une fois dans Supabase (SQL Editor).
alter table public.rides add column if not exists for_name text not null default '' check (char_length(for_name) <= 40);
alter table public.rides add column if not exists for_phone text not null default '' check (char_length(for_phone) <= 20);
grant insert (for_name, for_phone) on public.rides to authenticated;
