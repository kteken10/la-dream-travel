-- Schéma de base de L.A Dream Travel.
-- Montants en centimes entiers (EUR). Les règles d'intégrité sont portées par la base :
-- contraintes, index uniques et déclencheurs (voir docs/02-donnees-et-securite.md).

create extension if not exists pgcrypto with schema extensions;
create schema if not exists app;

-- ---------------------------------------------------------------------------
-- Utilisateurs, entreprises, rôles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  full_name     text not null check (length(trim(full_name)) between 1 and 120),
  platform_role text check (platform_role in ('agent', 'platform_admin')),
  created_at    timestamptz not null default now()
);

create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 2 and 120),
  slug       text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  created_at timestamptz not null default now()
);

create table public.memberships (
  id                   uuid primary key default gen_random_uuid(),
  org_id               uuid not null references public.organizations (id) on delete cascade,
  user_id              uuid not null unique references public.profiles (id) on delete cascade,
  role                 text not null check (role in ('org_admin', 'manager', 'collaborator')),
  approval_limit_cents integer check (approval_limit_cents is null or approval_limit_cents > 0),
  active               boolean not null default true,
  created_at           timestamptz not null default now()
);
create index memberships_org_idx on public.memberships (org_id);

create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id) on delete cascade,
  email       text not null,
  role        text not null check (role in ('org_admin', 'manager', 'collaborator')),
  token_hash  text not null unique,
  invited_by  uuid references public.profiles (id),
  expires_at  timestamptz not null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);
create index invitations_org_idx on public.invitations (org_id);

-- ---------------------------------------------------------------------------
-- Tarification et offres
-- ---------------------------------------------------------------------------

create table public.pricing_settings (
  id                         smallint primary key default 1 check (id = 1),
  margin_bp                  integer not null check (margin_bp between 0 and 5000),
  margin_fixed_per_pax_cents integer not null check (margin_fixed_per_pax_cents between 0 and 100000),
  updated_by                 uuid references public.profiles (id),
  updated_at                 timestamptz not null default now()
);
comment on column public.pricing_settings.margin_bp is 'Marge en points de base : 500 = 5 %';

create table public.flight_searches (
  id                uuid primary key default gen_random_uuid(),
  query             jsonb not null,
  provider_statuses jsonb not null default '[]',
  created_at        timestamptz not null default now(),
  expires_at        timestamptz not null
);

create table public.flight_offers (
  id                    uuid primary key default gen_random_uuid(),
  search_id             uuid not null references public.flight_searches (id) on delete cascade,
  provider              text not null check (provider in ('duffel', 'demo')),
  provider_offer_id     text not null,
  itinerary             jsonb not null,
  provider_passengers   jsonb not null default '[]', -- identifiants des voyageurs chez le fournisseur
  provider_meta         jsonb not null default '{}', -- prix d'origine et devise, pour l'émission
  provider_amount_cents integer not null check (provider_amount_cents > 0),
  margin_cents          integer not null check (margin_cents >= 0),
  total_cents           integer not null,
  currency              char(3) not null default 'EUR' check (currency = 'EUR'),
  expires_at            timestamptz not null,
  created_at            timestamptz not null default now(),
  check (total_cents = provider_amount_cents + margin_cents)
);
create index flight_offers_search_idx on public.flight_offers (search_id);

-- ---------------------------------------------------------------------------
-- Réservations et voyageurs
-- ---------------------------------------------------------------------------

create sequence public.booking_reference_seq start 4; -- RES-001 à RES-003 : données du test

create function app.next_booking_reference() returns text
language sql volatile set search_path = '' as $$
  select 'RES-' || lpad(n::text, greatest(3, length(n::text)), '0')
  from (select nextval('public.booking_reference_seq') as n) s
$$;

create table public.bookings (
  id                         uuid primary key default gen_random_uuid(),
  reference                  text not null unique default app.next_booking_reference(),
  channel                    text not null check (channel in ('b2c', 'b2b', 'agency')),
  org_id                     uuid references public.organizations (id),
  created_by                 uuid references public.profiles (id),
  customer_name              text not null check (length(trim(customer_name)) between 1 and 160),
  customer_email             text,
  customer_phone             text,
  description                text,
  status                     text not null check (status in (
                               'draft', 'pending_payment', 'payment_failed', 'paid', 'confirmed',
                               'needs_review', 'expired', 'cancelled', 'partially_refunded', 'refunded')),
  amount_cents               integer not null check (amount_cents > 0),
  currency                   char(3) not null default 'EUR' check (currency = 'EUR'),
  offer_id                   uuid references public.flight_offers (id) on delete set null,
  offer_snapshot             jsonb,
  price_accepted_at          timestamptz,
  provider                   text check (provider in ('duffel', 'demo')),
  provider_order_id          text,
  provider_booking_reference text,
  review_reason              text,
  expires_at                 timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  check (channel <> 'b2b' or org_id is not null)
);
create index bookings_status_idx on public.bookings (status);
create index bookings_org_idx on public.bookings (org_id) where org_id is not null;
create index bookings_created_idx on public.bookings (created_at desc);

create table public.passengers (
  id                    uuid primary key default gen_random_uuid(),
  booking_id            uuid not null references public.bookings (id) on delete cascade,
  position              smallint not null check (position between 1 and 9),
  type                  text not null check (type in ('adult', 'child', 'infant')),
  title                 text not null check (title in ('mr', 'ms', 'mrs')),
  given_name            text not null check (length(given_name) between 1 and 20),
  family_name           text not null check (length(family_name) between 1 and 20),
  born_on               date not null,
  gender                text not null check (gender in ('m', 'f')),
  provider_passenger_id text,
  unique (booking_id, position)
);

-- ---------------------------------------------------------------------------
-- Demandes de voyage (B2B)
-- ---------------------------------------------------------------------------

create table public.travel_requests (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations (id),
  requester_id     uuid not null references public.profiles (id),
  traveler         jsonb not null,
  offer_id         uuid references public.flight_offers (id) on delete set null,
  offer_snapshot   jsonb not null,
  total_cents      integer not null check (total_cents > 0),
  justification    text not null check (length(trim(justification)) between 3 and 500),
  status           text not null check (status in (
                     'pending_approval', 'price_changed', 'approved', 'booked',
                     'rejected', 'cancelled', 'expired')),
  decided_by       uuid references public.profiles (id),
  decided_at       timestamptz,
  decision_comment text,
  booking_id       uuid unique references public.bookings (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index travel_requests_org_idx on public.travel_requests (org_id, created_at desc);
create index travel_requests_requester_idx on public.travel_requests (requester_id);

-- ---------------------------------------------------------------------------
-- Paiements
-- ---------------------------------------------------------------------------

create table public.payments (
  id                    uuid primary key default gen_random_uuid(),
  booking_id            uuid not null references public.bookings (id),
  provider              text not null default 'stripe',
  source                text not null default 'checkout' check (source in ('checkout', 'external')),
  attempt               smallint not null,
  idempotency_key       text not null unique,
  checkout_session_id   text unique,
  checkout_url          text,
  payment_intent_id     text unique,
  amount_cents          integer not null check (amount_cents > 0),
  amount_received_cents integer,
  currency              char(3) not null default 'EUR',
  status                text not null check (status in (
                          'creating', 'open', 'failed', 'processing', 'succeeded',
                          'expired', 'canceled', 'partially_refunded', 'refunded')),
  failure_reason        text,
  refunded_cents        integer not null default 0 check (refunded_cents >= 0),
  expires_at            timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (booking_id, attempt)
);
-- Un seul paiement actif par réservation (R-PAY-4).
create unique index payments_one_active_per_booking
  on public.payments (booking_id) where status in ('creating', 'open', 'failed', 'processing');

create table public.payment_events (
  id                bigint generated always as identity primary key,
  provider          text not null,
  provider_event_id text not null,
  type              text not null,
  booking_id        uuid references public.bookings (id),
  booking_reference text,
  payment_intent_id text,
  amount_cents      integer,
  currency          char(3),
  outcome           text not null check (outcome in (
                      'processed', 'orphan', 'mismatch', 'stale', 'ignored', 'failed')),
  detail            text,
  delivery_count    integer not null default 1,
  payload           jsonb not null,
  received_at       timestamptz not null default now(),
  last_received_at  timestamptz not null default now(),
  -- Une notification n'est traitée qu'une fois (R-PAY-2).
  unique (provider, provider_event_id)
);
create index payment_events_booking_idx on public.payment_events (booking_id);
create index payment_events_outcome_idx on public.payment_events (outcome, received_at desc);

create table public.refunds (
  id                 uuid primary key default gen_random_uuid(),
  payment_id         uuid not null references public.payments (id),
  provider_refund_id text unique,
  idempotency_key    text not null unique,
  amount_cents       integer not null check (amount_cents > 0),
  reason             text not null,
  status             text not null check (status in ('pending', 'succeeded', 'failed')),
  requested_by       uuid references public.profiles (id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Facturation (mécanismes dans la migration dédiée)
-- ---------------------------------------------------------------------------

create table public.document_counters (
  series      text not null check (series in ('F', 'AV')),
  year        integer not null check (year between 2000 and 2100),
  last_number integer not null default 0 check (last_number >= 0),
  primary key (series, year)
);

create table public.invoices (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in ('invoice', 'credit_note')),
  series              text not null,
  year                integer not null,
  number              integer not null check (number > 0),
  display_number      text not null unique,
  booking_id          uuid not null references public.bookings (id),
  org_id              uuid references public.organizations (id),
  corrects_invoice_id uuid references public.invoices (id),
  refund_id           uuid unique references public.refunds (id),
  seller              jsonb not null,
  bill_to             jsonb not null,
  currency            char(3) not null default 'EUR',
  total_cents         integer not null check (total_cents > 0),
  reason              text,
  issued_at           timestamptz not null default now(),
  issued_by           uuid references public.profiles (id),
  prev_hash           text,
  hash                text not null,
  unique (series, year, number),
  check ((kind = 'invoice' and series = 'F') or (kind = 'credit_note' and series = 'AV')),
  check ((kind = 'credit_note') = (corrects_invoice_id is not null))
);
create unique index invoices_one_per_booking on public.invoices (booking_id) where kind = 'invoice';
create index invoices_org_idx on public.invoices (org_id) where org_id is not null;

create table public.invoice_lines (
  id                uuid primary key default gen_random_uuid(),
  invoice_id        uuid not null references public.invoices (id),
  position          smallint not null,
  label             text not null,
  quantity          integer not null check (quantity > 0),
  unit_amount_cents integer not null check (unit_amount_cents >= 0),
  total_cents       integer not null,
  unique (invoice_id, position),
  check (total_cents = quantity * unit_amount_cents)
);

-- ---------------------------------------------------------------------------
-- Journal des opérations et événements sortants
-- ---------------------------------------------------------------------------

create table public.audit_logs (
  id           bigint generated always as identity primary key,
  occurred_at  timestamptz not null default now(),
  org_id       uuid references public.organizations (id),
  actor_type   text not null check (actor_type in ('user', 'guest', 'system', 'provider')),
  actor_id     uuid,
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  entity_label text,
  from_status  text,
  to_status    text,
  severity     text not null default 'info' check (severity in ('info', 'warning', 'error')),
  data         jsonb not null default '{}'
);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, occurred_at desc);
create index audit_logs_org_idx on public.audit_logs (org_id, occurred_at desc);
create index audit_logs_time_idx on public.audit_logs (occurred_at desc);

create table public.domain_events (
  id             bigint generated always as identity primary key,
  type           text not null,
  aggregate_type text not null,
  aggregate_id   uuid not null,
  payload        jsonb not null,
  occurred_at    timestamptz not null default now(),
  published_at   timestamptz
);
create index domain_events_unpublished_idx on public.domain_events (id) where published_at is null;

-- ---------------------------------------------------------------------------
-- Contexte de l'acteur, historique automatique des statuts
-- ---------------------------------------------------------------------------

-- Le serveur déclare qui agit, pour la durée de la transaction.
create function app.set_actor(p_actor_type text, p_actor_id uuid default null, p_reason text default null)
returns void language sql volatile set search_path = '' as $$
  select set_config('app.actor_type', p_actor_type, true),
         set_config('app.actor_id', coalesce(p_actor_id::text, ''), true),
         set_config('app.reason', coalesce(p_reason, ''), true);
$$;

create function app.actor_type() returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('app.actor_type', true), ''),
                  case when auth.uid() is not null then 'user' else 'system' end)
$$;

create function app.actor_id() returns uuid language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('app.actor_id', true), '')::uuid, auth.uid())
$$;

create function app.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger bookings_touch before update on public.bookings
  for each row execute function app.touch_updated_at();
create trigger travel_requests_touch before update on public.travel_requests
  for each row execute function app.touch_updated_at();
create trigger payments_touch before update on public.payments
  for each row execute function app.touch_updated_at();
create trigger refunds_touch before update on public.refunds
  for each row execute function app.touch_updated_at();

-- Chaque création et chaque changement de statut est historisé, quel que soit le chemin du code (R-B2B-4).
create function app.log_status_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := to_jsonb(new);
  v_entity text := tg_argv[0];
  v_reason text := nullif(current_setting('app.reason', true), '');
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  insert into public.audit_logs (org_id, actor_type, actor_id, action, entity_type, entity_id,
                                 entity_label, from_status, to_status, severity, data)
  values (
    nullif(v_new ->> 'org_id', '')::uuid,
    app.actor_type(),
    app.actor_id(),
    v_entity || case when tg_op = 'INSERT' then '.created' else '.status_changed' end,
    v_entity,
    new.id,
    v_new ->> 'reference',
    case when tg_op = 'UPDATE' then old.status end,
    new.status,
    case when new.status in ('needs_review', 'payment_failed', 'failed') then 'warning' else 'info' end,
    case when v_reason is null then '{}'::jsonb else jsonb_build_object('reason', v_reason) end
  );
  return new;
end $$;

create trigger bookings_status_history after insert or update of status on public.bookings
  for each row execute function app.log_status_change('booking');
create trigger travel_requests_status_history after insert or update of status on public.travel_requests
  for each row execute function app.log_status_change('travel_request');
create trigger payments_status_history after insert or update of status on public.payments
  for each row execute function app.log_status_change('payment');

-- Le journal ne fait que s'allonger.
create function app.forbid_modification() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception '%', tg_argv[0] using errcode = 'P0001';
end $$;

create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function app.forbid_modification('Journal des opérations : modification interdite');
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function app.forbid_modification('Journal des opérations : modification interdite');
