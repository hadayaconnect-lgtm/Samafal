-- Blocage des clients par l'administration.
alter table public.profiles add column if not exists blocked boolean not null default false;

-- Seul le syndicat bloque ou débloque (les clients ne peuvent pas modifier cette colonne).
create or replace function public.admin_set_blocked(p_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_union() then
    raise exception 'forbidden';
  end if;
  update public.profiles set blocked = p_blocked where id = p_id and role <> 'union';
end;
$$;
revoke all on function public.admin_set_blocked(uuid, boolean) from public, anon;
grant execute on function public.admin_set_blocked(uuid, boolean) to authenticated;

-- Un client bloqué ne peut plus commander de course.
drop policy if exists rides_insert on public.rides;
create policy rides_insert on public.rides
  for insert to authenticated
  with check (
    client_id = auth.uid()
    and not exists (select 1 from public.profiles where id = auth.uid() and blocked)
  );

-- Correction du nom d'un client ou d'un chauffeur par l'administration.
create or replace function public.admin_set_name(p_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_union() then
    raise exception 'forbidden';
  end if;
  if p_name is null or length(trim(p_name)) < 2 then
    raise exception 'bad name';
  end if;
  update public.profiles set full_name = trim(p_name) where id = p_id and role <> 'union';
  update public.drivers set full_name = trim(p_name) where id = p_id;
end;
$$;
revoke all on function public.admin_set_name(uuid, text) from public, anon;
grant execute on function public.admin_set_name(uuid, text) to authenticated;

-- Un utilisateur corrige son propre nom (profil et fiche chauffeur).
create or replace function public.set_my_name(p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  n text := trim(coalesce(p_name, ''));
begin
  if length(n) < 2 or n like '%@%' or length(regexp_replace(n, '\D', '', 'g')) >= 4 then
    raise exception 'bad name';
  end if;
  update public.profiles set full_name = n where id = auth.uid() and role <> 'union';
  update public.drivers set full_name = n where id = auth.uid();
end;
$$;
revoke all on function public.set_my_name(text) from public, anon;
grant execute on function public.set_my_name(text) to authenticated;
