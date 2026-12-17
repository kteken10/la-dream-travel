-- Espace entreprise (exercice 3, docs/02-donnees-et-securite.md) : demandes de voyage, approbation, paiement par l'entreprise, membres.
-- Niveau 3 des contrôles (docs/02-donnees-et-securite.md) : chaque écriture passe par une fonction qui revérifie, à partir de
-- auth.uid(), l'appartenance, le rôle, l'auteur et le plafond. Le code applicatif peut se tromper : la base refuse.
-- Conventions d'erreur : errcode 42501 + hint « forbidden » pour un droit manquant, P0002 pour un objet introuvable,
-- P0001 + hint métier pour une règle (plafond, statut, motif).

alter table public.travel_requests
  add column provider_amount_cents integer check (provider_amount_cents > 0),
  add column margin_cents integer check (margin_cents >= 0),
  add column previous_total_cents integer check (previous_total_cents > 0),
  add constraint travel_requests_price_breakdown check (
    provider_amount_cents is null or margin_cents is null or total_cents = provider_amount_cents + margin_cents);

-- ---------------------------------------------------------------------------
-- Outils
-- ---------------------------------------------------------------------------

create function app.my_membership() returns public.memberships
language sql stable security definer set search_path = '' as $$
  select m.* from public.memberships m where m.user_id = auth.uid() and m.active
$$;

create function app.forbid(p_message text) returns void language plpgsql set search_path = '' as $$
begin
  raise exception '%', p_message using errcode = '42501', hint = 'forbidden';
end $$;

-- Charge une demande verrouillée et vérifie qu'elle appartient à l'entreprise de l'appelant.
-- Une demande d'une autre entreprise est refusée comme si elle n'existait pas pour lui (aucune fuite).
create function app.lock_org_request(p_request_id uuid, p_membership public.memberships) returns public.travel_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.travel_requests;
begin
  if p_membership.id is null then
    perform app.forbid('Réservé aux membres actifs d''une entreprise cliente');
  end if;
  select * into v_request from public.travel_requests t where t.id = p_request_id for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = 'P0002';
  end if;
  if v_request.org_id <> p_membership.org_id then
    perform app.forbid('Cette demande appartient à une autre entreprise');
  end if;
  return v_request;
end $$;

-- ---------------------------------------------------------------------------
-- Création d'une demande (US-42)
-- ---------------------------------------------------------------------------

-- Le prix et l'itinéraire viennent de l'offre ENREGISTRÉE, jamais de l'appelant (R-PRIX-2).
create function app.create_travel_request(p_offer_id uuid, p_traveler jsonb, p_justification text)
returns public.travel_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.memberships := app.my_membership();
  v_offer public.flight_offers;
  v_query jsonb;
  v_request public.travel_requests;
begin
  if v_member.id is null then
    perform app.forbid('Réservé aux membres actifs d''une entreprise cliente');
  end if;
  if p_justification is null or length(trim(p_justification)) not between 3 and 500 then
    raise exception 'Le motif du déplacement est obligatoire (3 à 500 caractères)' using errcode = 'P0001', hint = 'invalid';
  end if;
  if p_traveler is null
     or coalesce(p_traveler ->> 'title', '') not in ('mr', 'ms', 'mrs')
     or length(coalesce(p_traveler ->> 'givenName', '')) not between 1 and 20
     or length(coalesce(p_traveler ->> 'familyName', '')) not between 1 and 20
     or (p_traveler ->> 'bornOn') is null then
    raise exception 'Voyageur incomplet' using errcode = 'P0001', hint = 'invalid';
  end if;

  select o.* into v_offer from public.flight_offers o where o.id = p_offer_id;
  if not found then
    raise exception 'Offre introuvable' using errcode = 'P0002';
  end if;
  if v_offer.expires_at < now() then
    raise exception 'Cette offre a expiré : relancez la recherche' using errcode = 'P0001', hint = 'offer_expired';
  end if;
  if jsonb_array_length(v_offer.provider_passengers) <> 1 then
    raise exception 'Une demande concerne un seul voyageur : relancez la recherche pour 1 adulte'
      using errcode = 'P0001', hint = 'single_traveller';
  end if;
  select s.query into v_query from public.flight_searches s where s.id = v_offer.search_id;

  perform set_config('app.reason', 'Demande créée', true);
  insert into public.travel_requests (org_id, requester_id, traveler, offer_id, offer_snapshot, total_cents,
                                      provider_amount_cents, margin_cents, justification, status)
  values (v_member.org_id, auth.uid(),
          jsonb_build_object('title', p_traveler ->> 'title', 'givenName', trim(p_traveler ->> 'givenName'),
                             'familyName', trim(p_traveler ->> 'familyName'), 'bornOn', (p_traveler ->> 'bornOn')::date),
          v_offer.id,
          jsonb_build_object('itinerary', v_offer.itinerary, 'query', v_query,
                             'passengerTypes', (select jsonb_agg(p ->> 'type') from jsonb_array_elements(v_offer.provider_passengers) p),
                             'isDemo', v_offer.provider = 'demo', 'offeredTotalCents', v_offer.total_cents),
          v_offer.total_cents, v_offer.provider_amount_cents, v_offer.margin_cents, trim(p_justification), 'pending_approval')
  returning * into v_request;
  return v_request;
end $$;

-- ---------------------------------------------------------------------------
-- Décision (US-44, R-B2B-2, R-B2B-3)
-- ---------------------------------------------------------------------------

-- p_quote_* : prix revérifié auprès du fournisseur par le serveur, juste avant la décision.
-- NULL : l'offre n'est plus disponible. Un prix différent n'est jamais approuvé : la demande passe « Prix modifié ».
create function app.decide_travel_request(p_request_id uuid, p_approve boolean, p_comment text,
                                          p_quote_total integer default null, p_quote_provider integer default null,
                                          p_quote_margin integer default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.memberships := app.my_membership();
  v_request public.travel_requests;
  v_comment text := nullif(trim(coalesce(p_comment, '')), '');
begin
  v_request := app.lock_org_request(p_request_id, v_member);
  if v_member.role not in ('manager', 'org_admin') then
    perform app.forbid('Seuls un manager ou l''administrateur de l''entreprise décident des demandes');
  end if;
  if v_request.requester_id = auth.uid() then
    perform app.forbid('Vous ne pouvez pas décider de votre propre demande');
  end if;
  if v_request.status <> 'pending_approval' then
    raise exception 'Cette demande n''attend pas de décision' using errcode = 'P0001', hint = 'not_pending';
  end if;

  if not p_approve then
    if v_comment is null or length(v_comment) < 3 then
      raise exception 'Le motif du refus est obligatoire' using errcode = 'P0001', hint = 'reason_required';
    end if;
    perform set_config('app.reason', v_comment, true);
    update public.travel_requests t
       set status = 'rejected', decided_by = auth.uid(), decided_at = now(), decision_comment = v_comment
     where t.id = v_request.id;
    return 'rejected';
  end if;

  if p_quote_total is null then
    perform set_config('app.reason', 'Offre plus disponible chez le fournisseur au moment de l''approbation', true);
    update public.travel_requests t
       set status = 'expired', decided_by = auth.uid(), decided_at = now(),
           decision_comment = coalesce(v_comment, 'Offre plus disponible chez le fournisseur')
     where t.id = v_request.id;
    return 'expired';
  end if;
  if p_quote_provider is null or p_quote_margin is null or p_quote_total <> p_quote_provider + p_quote_margin then
    raise exception 'Prix revérifié incohérent' using errcode = 'P0001', hint = 'invalid';
  end if;

  -- Plafond de l'approbateur, appliqué au prix du moment.
  if v_member.approval_limit_cents is not null and p_quote_total > v_member.approval_limit_cents then
    raise exception 'Montant au-delà de votre plafond d''approbation (%, plafond %)',
      app.format_amount(p_quote_total, 'EUR'), app.format_amount(v_member.approval_limit_cents, 'EUR')
      using errcode = 'P0001', hint = 'approval_limit_exceeded';
  end if;

  if p_quote_total <> v_request.total_cents then
    perform set_config('app.reason', format('Prix revérifié : %s → %s', app.format_amount(v_request.total_cents, 'EUR'),
                                            app.format_amount(p_quote_total, 'EUR')), true);
    update public.travel_requests t
       set status = 'price_changed', previous_total_cents = t.total_cents, total_cents = p_quote_total,
           provider_amount_cents = p_quote_provider, margin_cents = p_quote_margin
     where t.id = v_request.id;
    return 'price_changed';
  end if;

  perform set_config('app.reason', coalesce(v_comment, 'Approuvée, prix revérifié inchangé'), true);
  update public.travel_requests t
     set status = 'approved', decided_by = auth.uid(), decided_at = now(), decision_comment = v_comment
   where t.id = v_request.id;
  return 'approved';
end $$;

-- L'auteur accepte le nouveau prix : la demande repart en approbation (docs/03-reservations-et-paiements.md).
create function app.accept_travel_request_price(p_request_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.travel_requests := app.lock_org_request(p_request_id, app.my_membership());
begin
  if v_request.requester_id <> auth.uid() then
    perform app.forbid('Seul l''auteur de la demande accepte un nouveau prix');
  end if;
  if v_request.status <> 'price_changed' then
    raise exception 'Le prix de cette demande n''a pas changé' using errcode = 'P0001', hint = 'not_price_changed';
  end if;
  perform set_config('app.reason', 'Nouveau prix accepté par le demandeur : ' || app.format_amount(v_request.total_cents, 'EUR'), true);
  update public.travel_requests t set status = 'pending_approval' where t.id = v_request.id;
  return 'pending_approval';
end $$;

create function app.cancel_travel_request(p_request_id uuid, p_reason text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.travel_requests := app.lock_org_request(p_request_id, app.my_membership());
begin
  if v_request.requester_id <> auth.uid() then
    perform app.forbid('Seul l''auteur peut annuler sa demande');
  end if;
  if v_request.status not in ('pending_approval', 'price_changed') then
    raise exception 'Cette demande ne peut plus être annulée' using errcode = 'P0001', hint = 'not_cancellable';
  end if;
  perform set_config('app.reason', coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Annulée par le demandeur'), true);
  update public.travel_requests t set status = 'cancelled' where t.id = v_request.id;
  return 'cancelled';
end $$;

-- ---------------------------------------------------------------------------
-- Paiement par l'entreprise (US-45)
-- ---------------------------------------------------------------------------

-- Crée la réservation de l'entreprise à partir de la demande approuvée (prix approuvé, voyageur de la demande).
-- Idempotent : une réservation déjà créée et encore payable est renvoyée.
create function app.book_travel_request(p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.memberships := app.my_membership();
  v_request public.travel_requests;
  v_offer public.flight_offers;
  v_booking public.bookings;
  v_requester public.profiles;
begin
  v_request := app.lock_org_request(p_request_id, v_member);
  if v_member.role not in ('manager', 'org_admin') then
    perform app.forbid('Seuls un manager ou l''administrateur paient pour l''entreprise');
  end if;
  if v_request.status <> 'approved' then
    raise exception 'Seule une demande approuvée peut être payée' using errcode = 'P0001', hint = 'not_approved';
  end if;
  if v_request.booking_id is not null then
    select * into v_booking from public.bookings b where b.id = v_request.booking_id;
    if v_booking.status in ('pending_payment', 'payment_failed') then
      return v_booking.id;
    end if;
    raise exception 'Une réservation existe déjà pour cette demande (statut %)', v_booking.status
      using errcode = 'P0001', hint = 'already_booked';
  end if;
  select * into v_offer from public.flight_offers o where o.id = v_request.offer_id;
  if not found or v_request.provider_amount_cents is null then
    raise exception 'L''offre d''origine n''est plus disponible' using errcode = 'P0001', hint = 'offer_unavailable';
  end if;
  select * into v_requester from public.profiles p where p.id = v_request.requester_id;

  perform set_config('app.reason', 'Réservation de l''entreprise pour une demande approuvée', true);
  insert into public.bookings (channel, org_id, created_by, customer_name, customer_email, description, status,
                               amount_cents, provider_amount_cents, margin_cents, offer_id, offer_snapshot, provider,
                               price_accepted_at, expires_at)
  values ('b2b', v_request.org_id, auth.uid(),
          (v_request.traveler ->> 'givenName') || ' ' || (v_request.traveler ->> 'familyName'),
          v_requester.email, 'Demande de voyage approuvée', 'pending_payment',
          v_request.total_cents, v_request.provider_amount_cents, v_request.margin_cents, v_offer.id,
          v_request.offer_snapshot, v_offer.provider, v_request.decided_at, now() + interval '2 hours')
  returning * into v_booking;
  insert into public.passengers (booking_id, position, type, title, given_name, family_name, born_on, gender, provider_passenger_id)
  values (v_booking.id, 1, 'adult', v_request.traveler ->> 'title', v_request.traveler ->> 'givenName',
          v_request.traveler ->> 'familyName', (v_request.traveler ->> 'bornOn')::date,
          case when v_request.traveler ->> 'title' = 'mr' then 'm' else 'f' end,
          v_offer.provider_passengers -> 0 ->> 'id');
  update public.travel_requests t set booking_id = v_booking.id where t.id = v_request.id;
  return v_booking.id;
end $$;

-- Paiement confirmé : la demande liée passe « Réservée », dans la même transaction.
create or replace function app.on_booking_paid(p_booking_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.domain_events (type, aggregate_type, aggregate_id, payload)
  select 'booking.paid', 'booking', b.id,
         jsonb_build_object('reference', b.reference, 'amount_cents', b.amount_cents, 'currency', b.currency)
    from public.bookings b where b.id = p_booking_id;
  perform app.issue_invoice(p_booking_id, 'payment');
  update public.travel_requests t set status = 'booked' where t.booking_id = p_booking_id and t.status = 'approved';
end $$;

-- ---------------------------------------------------------------------------
-- Membres (US-41)
-- ---------------------------------------------------------------------------

create function app.update_membership(p_membership_id uuid, p_role text, p_approval_limit_cents integer, p_active boolean)
returns public.memberships
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.memberships := app.my_membership();
  v_target public.memberships;
  v_updated public.memberships;
begin
  if v_me.id is null or v_me.role <> 'org_admin' then
    perform app.forbid('Seul l''administrateur de l''entreprise gère les membres');
  end if;
  select * into v_target from public.memberships m where m.id = p_membership_id for update;
  if not found then
    raise exception 'Membre introuvable' using errcode = 'P0002';
  end if;
  if v_target.org_id <> v_me.org_id then
    perform app.forbid('Ce membre appartient à une autre entreprise');
  end if;
  if v_target.user_id = auth.uid() and (p_role <> v_target.role or not p_active) then
    perform app.forbid('Vous ne pouvez pas changer votre propre rôle ni désactiver votre compte');
  end if;
  if p_role not in ('org_admin', 'manager', 'collaborator') then
    raise exception 'Rôle inconnu' using errcode = 'P0001', hint = 'invalid';
  end if;
  if p_approval_limit_cents is not null and p_approval_limit_cents <= 0 then
    raise exception 'Plafond invalide' using errcode = 'P0001', hint = 'invalid';
  end if;

  update public.memberships m
     set role = p_role, active = p_active,
         approval_limit_cents = case when p_role = 'collaborator' then null else p_approval_limit_cents end
   where m.id = v_target.id
  returning * into v_updated;

  insert into public.audit_logs (org_id, actor_type, actor_id, action, entity_type, entity_id, entity_label, severity, data)
  select v_me.org_id, 'user', auth.uid(), 'membership.updated', 'membership', v_target.id, p.full_name, 'info',
         jsonb_build_object('from', jsonb_build_object('role', v_target.role, 'limit_cents', v_target.approval_limit_cents, 'active', v_target.active),
                            'to', jsonb_build_object('role', v_updated.role, 'limit_cents', v_updated.approval_limit_cents, 'active', v_updated.active))
    from public.profiles p where p.id = v_target.user_id;
  return v_updated;
end $$;

-- ---------------------------------------------------------------------------
-- Privilèges : ces fonctions agissent au nom de auth.uid() ; elles sont donc ouvertes à authenticated
-- (c'est la fonction qui décide), jamais à anon.
-- ---------------------------------------------------------------------------

revoke all on function app.my_membership() from public, anon;
revoke all on function app.forbid(text) from public, anon, authenticated;
revoke all on function app.lock_org_request(uuid, public.memberships) from public, anon, authenticated;
revoke all on function app.create_travel_request(uuid, jsonb, text) from public, anon;
revoke all on function app.decide_travel_request(uuid, boolean, text, integer, integer, integer) from public, anon;
revoke all on function app.accept_travel_request_price(uuid) from public, anon;
revoke all on function app.cancel_travel_request(uuid, text) from public, anon;
revoke all on function app.book_travel_request(uuid) from public, anon;
revoke all on function app.update_membership(uuid, text, integer, boolean) from public, anon;
grant execute on function app.my_membership(), app.create_travel_request(uuid, jsonb, text),
  app.decide_travel_request(uuid, boolean, text, integer, integer, integer), app.accept_travel_request_price(uuid),
  app.cancel_travel_request(uuid, text), app.book_travel_request(uuid),
  app.update_membership(uuid, text, integer, boolean)
  to authenticated;
