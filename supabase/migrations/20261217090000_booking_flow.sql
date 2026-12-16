-- Parcours de réservation invité (exercice 1).

-- Un brouillon existe dès le choix de l'offre, avant que le client ait saisi son nom (R-RES-1).
alter table public.bookings alter column customer_name drop not null;
alter table public.bookings add constraint bookings_customer_required
  check (status in ('draft', 'cancelled', 'expired') or customer_name is not null);

-- Décomposition du prix accepté par le client : prix du fournisseur + marge (R-PRIX-1).
-- Absente pour les réservations saisies par l'agence (RES-001 à RES-003).
alter table public.bookings
  add column provider_amount_cents integer check (provider_amount_cents > 0),
  add column margin_cents integer check (margin_cents >= 0),
  add constraint bookings_price_breakdown check (
    provider_amount_cents is null or margin_cents is null or amount_cents = provider_amount_cents + margin_cents);

-- Un brouillon a toujours une échéance : passé ce délai, il expire.
alter table public.bookings add constraint bookings_draft_expires
  check (status <> 'draft' or expires_at is not null);

-- Coordonnées du client : format vérifié en base aussi, pas seulement dans le formulaire.
alter table public.bookings add constraint bookings_customer_email_format
  check (customer_email is null or customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table public.bookings add constraint bookings_customer_phone_format
  check (customer_phone is null or customer_phone ~ '^\+[1-9][0-9]{6,14}$');

-- Recherche d'une réservation par référence et email (« Retrouver ma réservation »).
create index bookings_reference_email_idx on public.bookings (reference, lower(customer_email));

-- Expire les brouillons abandonnés. Appelée à l'accès d'une réservation et depuis le back-office :
-- aucune tâche planifiée n'est nécessaire pour que l'état affiché soit juste.
create function app.expire_stale_drafts() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_prev_type text := current_setting('app.actor_type', true);
  v_prev_id text := current_setting('app.actor_id', true);
  v_prev_reason text := current_setting('app.reason', true);
begin
  perform app.set_actor('system', null, 'Brouillon abandonné : délai dépassé');
  update public.bookings set status = 'expired'
   where status = 'draft' and expires_at < now();
  get diagnostics v_count = row_count;
  -- L'acteur de la transaction appelante est rétabli.
  perform set_config('app.actor_type', coalesce(v_prev_type, ''), true),
          set_config('app.actor_id', coalesce(v_prev_id, ''), true),
          set_config('app.reason', coalesce(v_prev_reason, ''), true);
  return v_count;
end $$;
revoke all on function app.expire_stale_drafts() from public, anon, authenticated;
