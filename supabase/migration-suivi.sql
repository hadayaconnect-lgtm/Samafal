-- TaxiBell : suivi GPS en arrière-plan (application Android).
-- À exécuter UNE fois dans Supabase > SQL Editor.
--
-- Le téléphone envoie sa position directement à la fonction « driver-location » avec un secret
-- propre au chauffeur (valable 16 h). Ici on ne garde que l'EMPREINTE du secret, jamais le secret.
-- Les positions continuent d'être écrites dans public.drivers (lat, lng, location_updated_at).

create table if not exists public.driver_tracking_secrets (
  driver_id uuid primary key references public.drivers (id) on delete cascade,
  secret_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Table fermée : aucun accès depuis l'application (ni client, ni chauffeur, ni administrateur).
-- Seules les fonctions Supabase (clé service_role côté serveur) la lisent et l'écrivent.
alter table public.driver_tracking_secrets enable row level security;
revoke all on public.driver_tracking_secrets from anon, authenticated;
