-- Annonce de l'administrateur aux chauffeurs : notification sur leur téléphone.
-- À exécuter une fois dans Supabase (SQL Editor).

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  audience text not null check (audience in ('all', 'offline')),
  recipients int not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
alter table public.announcements enable row level security;
-- Aucune règle : personne n'y accède directement, tout passe par la fonction ci-dessous.

create or replace function public.admin_send_announcement(p_message text, p_audience text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
  msg text := trim(p_message);
begin
  if not public.is_union() then
    raise exception 'forbidden';
  end if;
  if msg = '' or char_length(msg) > 200 then
    raise exception 'message invalide';
  end if;
  if p_audience not in ('all', 'offline') then
    raise exception 'destinataires invalides';
  end if;
  select count(*) into n
  from public.drivers d
  where d.status = 'verified'
    and (p_audience = 'all' or not d.available or d.location_updated_at < now() - interval '10 minutes');
  insert into public.announcements (message, audience, recipients, created_by)
  values (msg, p_audience, n, auth.uid());
  return n;
end;
$$;
revoke all on function public.admin_send_announcement(text, text) from public, anon;
grant execute on function public.admin_send_announcement(text, text) to authenticated;

-- Même branchement que pour les courses : chaque annonce déclenche la fonction d'envoi des notifications.
drop trigger if exists announcements_push_webhook on public.announcements;

do $$
declare
  d text;
begin
  select pg_get_triggerdef(t.oid) into d
  from pg_trigger t
  where t.tgrelid = 'public.rides'::regclass
    and not t.tgisinternal
    and pg_get_triggerdef(t.oid) ilike '%http_request%'
  limit 1;

  if d is null then
    raise exception 'Webhook des courses introuvable : prévenir Claude';
  end if;

  d := regexp_replace(d, '^CREATE TRIGGER \S+', 'CREATE TRIGGER announcements_push_webhook');
  d := regexp_replace(d, ' AFTER [A-Z ]+ ON ', ' AFTER INSERT ON ');
  d := replace(d, ' ON public.rides ', ' ON public.announcements ');
  execute d;
end $$;
