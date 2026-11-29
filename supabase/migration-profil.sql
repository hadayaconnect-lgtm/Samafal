-- Photo du taxi + suppression de son propre compte.
-- À exécuter une fois dans Supabase (SQL Editor), AVANT de mettre le code en ligne.

-- 1. Photo du taxi
alter table public.drivers add column if not exists photo_url text;
grant insert (photo_url) on public.drivers to authenticated;
grant update (photo_url) on public.drivers to authenticated;

insert into storage.buckets (id, name, public)
values ('taxi-photos', 'taxi-photos', true)
on conflict (id) do update set public = true;

drop policy if exists taxi_photos_read on storage.objects;
create policy taxi_photos_read on storage.objects
  for select using (bucket_id = 'taxi-photos');

drop policy if exists taxi_photos_insert on storage.objects;
create policy taxi_photos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'taxi-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists taxi_photos_update on storage.objects;
create policy taxi_photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'taxi-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 2. Suppression de son propre compte (client ou chauffeur).
--    Les anciennes courses restent (statistiques), mais les données personnelles sont effacées
--    et l'adresse e-mail est libérée pour une éventuelle nouvelle inscription.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Connexion requise';
  end if;
  if public.is_union() then
    raise exception 'Le compte administrateur ne peut pas être supprimé ici';
  end if;

  update public.drivers
  set status = 'deleted', available = false, photo_url = null
  where id = uid;

  delete from public.push_tokens where user_id = uid;

  update public.profiles set full_name = 'Compte supprimé', phone = null, email = null where id = uid;

  delete from auth.sessions where user_id = uid;
  delete from auth.identities where user_id = uid;
  update auth.users
  set email = 'supprime+' || id::text || '@taxibell.invalid',
      phone = null,
      banned_until = 'infinity'
  where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
