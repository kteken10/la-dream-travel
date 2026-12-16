-- Sécurité : fonctions de rôle, politiques RLS et privilèges.
-- Principe (docs/05-securite-roles-permissions.md) :
--   * les utilisateurs lisent avec leur session (rôle authenticated) et la RLS filtre chaque ligne ;
--   * aucune écriture directe : les écritures passent par le serveur ou par des fonctions SQL contrôlées ;
--   * le rôle anon (clé publique) n'a accès à rien.

-- ---------------------------------------------------------------------------
-- Fonctions de rôle (security definer : elles lisent profiles et memberships sans dépendre de la RLS)
-- ---------------------------------------------------------------------------

create function app.is_platform_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and platform_role is not null)
$$;

create function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and platform_role = 'platform_admin')
$$;

create function app.current_org_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select org_id from public.memberships where user_id = auth.uid() and active
$$;

create function app.current_org_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.memberships where user_id = auth.uid() and active
$$;

create function app.is_org_supervisor() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.current_org_role() in ('org_admin', 'manager'), false)
$$;

-- ---------------------------------------------------------------------------
-- Privilèges : lecture seule pour authenticated, rien pour anon
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema app from public, anon;

grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;
grant select on
  public.profiles, public.organizations, public.memberships, public.invitations,
  public.bookings, public.passengers, public.travel_requests,
  public.invoices, public.invoice_lines, public.audit_logs,
  public.payments, public.payment_events, public.refunds, public.pricing_settings
to authenticated;

-- ---------------------------------------------------------------------------
-- Activation de la RLS sur toutes les tables
-- ---------------------------------------------------------------------------

alter table public.profiles          enable row level security;
alter table public.organizations     enable row level security;
alter table public.memberships       enable row level security;
alter table public.invitations       enable row level security;
alter table public.pricing_settings  enable row level security;
alter table public.flight_searches   enable row level security;
alter table public.flight_offers     enable row level security;
alter table public.bookings          enable row level security;
alter table public.passengers        enable row level security;
alter table public.travel_requests   enable row level security;
alter table public.payments          enable row level security;
alter table public.payment_events    enable row level security;
alter table public.refunds           enable row level security;
alter table public.document_counters enable row level security;
alter table public.invoices          enable row level security;
alter table public.invoice_lines     enable row level security;
alter table public.audit_logs        enable row level security;
alter table public.domain_events     enable row level security;
-- flight_searches, flight_offers, document_counters, domain_events : aucune politique,
-- donc aucune ligne pour authenticated. Seul le serveur y accède.

-- ---------------------------------------------------------------------------
-- Politiques de lecture
-- ---------------------------------------------------------------------------

create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid()
  or app.is_platform_staff()
  or exists (select 1 from public.memberships m
             where m.user_id = profiles.id and m.org_id = app.current_org_id())
);

create policy organizations_read on public.organizations for select to authenticated using (
  app.is_platform_staff() or id = app.current_org_id()
);

create policy memberships_read on public.memberships for select to authenticated using (
  app.is_platform_staff() or org_id = app.current_org_id()
);

create policy invitations_read on public.invitations for select to authenticated using (
  app.is_platform_staff()
  or (org_id = app.current_org_id() and app.current_org_role() = 'org_admin')
);

create policy pricing_read on public.pricing_settings for select to authenticated using (
  app.is_platform_staff()
);

-- Réservations : personnel de l'agence, ou dans son entreprise (encadrants : toutes ; autres : les siennes).
create policy bookings_read on public.bookings for select to authenticated using (
  app.is_platform_staff()
  or (org_id is not null and org_id = app.current_org_id()
      and (app.is_org_supervisor() or created_by = auth.uid()))
);

-- Les voyageurs suivent la visibilité de leur réservation (la RLS de bookings s'applique dans la sous-requête).
create policy passengers_read on public.passengers for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = passengers.booking_id)
);

create policy travel_requests_read on public.travel_requests for select to authenticated using (
  app.is_platform_staff()
  or (org_id = app.current_org_id() and (app.is_org_supervisor() or requester_id = auth.uid()))
);

create policy payments_read on public.payments for select to authenticated using (app.is_platform_staff());
create policy payment_events_read on public.payment_events for select to authenticated using (app.is_platform_staff());
create policy refunds_read on public.refunds for select to authenticated using (app.is_platform_staff());

create policy invoices_read on public.invoices for select to authenticated using (
  app.is_platform_staff()
  or (org_id is not null and org_id = app.current_org_id() and app.is_org_supervisor())
);

create policy invoice_lines_read on public.invoice_lines for select to authenticated using (
  exists (select 1 from public.invoices i where i.id = invoice_lines.invoice_id)
);

-- Historique : l'agence voit tout ; dans une entreprise, l'administrateur voit tout le journal
-- de l'entreprise, et chacun voit l'historique des demandes et réservations qu'il peut lire.
create policy audit_logs_read on public.audit_logs for select to authenticated using (
  app.is_platform_staff()
  or (org_id is not null and org_id = app.current_org_id() and (
        app.current_org_role() = 'org_admin'
        or (entity_type = 'travel_request'
            and exists (select 1 from public.travel_requests t where t.id = audit_logs.entity_id))
        or (entity_type = 'booking'
            and exists (select 1 from public.bookings b where b.id = audit_logs.entity_id))))
);
