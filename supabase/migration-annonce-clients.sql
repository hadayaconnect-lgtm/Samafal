-- Ajoute le choix « Clients » aux annonces.
alter table public.announcements drop constraint if exists announcements_audience_check;
alter table public.announcements add constraint announcements_audience_check check (audience in ('all', 'offline', 'clients'));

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
  if p_audience not in ('all', 'offline', 'clients') then
    raise exception 'destinataires invalides';
  end if;
  if p_audience = 'clients' then
    select count(*) into n
    from public.profiles p
    where p.role = 'client'
      and coalesce(p.full_name, '') <> 'Compte supprimé'
      and not exists (select 1 from public.drivers d where d.id = p.id);
  else
    select count(*) into n
    from public.drivers d
    where d.status = 'verified'
      and (p_audience = 'all' or not d.available or d.location_updated_at < now() - interval '10 minutes');
  end if;
  insert into public.announcements (message, audience, recipients, created_by)
  values (msg, p_audience, n, auth.uid());
  return n;
end;
$$;
revoke all on function public.admin_send_announcement(text, text) from public, anon;
grant execute on function public.admin_send_announcement(text, text) to authenticated;
