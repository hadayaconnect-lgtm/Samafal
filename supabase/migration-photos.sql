-- Deux photos par chauffeur : visage (face_url) et taxi (photo_url).
alter table public.drivers add column if not exists face_url text;
grant update (face_url) on public.drivers to authenticated;

-- Administration : retire la photo du taxi pour que le chauffeur en envoie une nouvelle.
create or replace function public.admin_request_taxi_photo(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_union() then
    raise exception 'forbidden';
  end if;
  update public.drivers set photo_url = null where id = p_id;
end;
$$;
revoke all on function public.admin_request_taxi_photo(uuid) from public, anon;
grant execute on function public.admin_request_taxi_photo(uuid) to authenticated;
