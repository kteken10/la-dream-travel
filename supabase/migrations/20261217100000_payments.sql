-- Paiements : tentatives et application des notifications du prestataire (exercice 2, docs/03-reservations-et-paiements.md).
-- Toute la logique qui touche à l'argent est ici, dans des transactions : un traitement interrompu
-- n'applique rien à moitié, et deux traitements concurrents sont sérialisés par le verrou de la réservation.

-- Prestataires : Stripe (mode test) et le simulateur intégré, utilisé quand aucune clé Stripe n'est configurée.
alter table public.payments add constraint payments_provider_check check (provider in ('stripe', 'simulator'));
alter table public.payment_events add constraint payment_events_provider_check check (provider in ('stripe', 'simulator'));
alter table public.payments add column provider_session_expired_at timestamptz;

-- ---------------------------------------------------------------------------
-- Ouverture d'une tentative de paiement
-- ---------------------------------------------------------------------------

-- Verrouille la réservation et ouvre une tentative, ou réutilise la session encore ouverte (R-PAY-4).
-- Le montant vient TOUJOURS de la réservation, jamais de l'appelant.
create function app.begin_payment_attempt(p_booking_id uuid, p_provider text)
returns table (
  payment_id uuid, attempt smallint, idempotency_key text, amount_cents integer,
  reused boolean, checkout_url text, superseded_session_id text
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_booking public.bookings;
  v_active public.payments;
  v_superseded text;
  v_new public.payments;
begin
  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Réservation introuvable' using errcode = 'P0002';
  end if;
  if v_booking.status not in ('draft', 'pending_payment', 'payment_failed') then
    raise exception 'Cette réservation ne peut pas être payée (statut %)', v_booking.status
      using errcode = 'P0001', hint = 'not_payable';
  end if;
  if v_booking.customer_name is null then
    raise exception 'Voyageurs non renseignés' using errcode = 'P0001', hint = 'incomplete';
  end if;

  select * into v_active from public.payments p
   where p.booking_id = p_booking_id and p.status in ('creating', 'open', 'failed', 'processing')
   for update;

  if found then
    if v_active.status = 'processing' then
      raise exception 'Un paiement est en cours de traitement' using errcode = 'P0001', hint = 'processing';
    end if;
    -- Session encore valable, même montant, même prestataire : on renvoie le client dessus (double clic, retour arrière).
    if v_active.status in ('open', 'failed') and v_active.checkout_url is not null
       and v_active.expires_at > now() + interval '2 minutes'
       and v_active.amount_cents = v_booking.amount_cents and v_active.provider = p_provider then
      return query select v_active.id, v_active.attempt, v_active.idempotency_key, v_active.amount_cents,
                          true, v_active.checkout_url, null::text;
      return;
    end if;
    if v_active.status = 'creating' and v_active.created_at > now() - interval '1 minute' then
      raise exception 'Le paiement est déjà en cours de création' using errcode = 'P0001', hint = 'in_progress';
    end if;
    -- Tentative close avant d'en ouvrir une autre ; sa session sera expirée chez le prestataire par l'appelant.
    update public.payments p set status = case when p.status = 'creating' then 'canceled' else 'expired' end
     where p.id = v_active.id;
    v_superseded := v_active.checkout_session_id;
  end if;

  insert into public.payments as p (booking_id, provider, attempt, idempotency_key, amount_cents, status)
  select p_booking_id, p_provider, n, p_booking_id::text || ':' || n, v_booking.amount_cents, 'creating'
    from (select coalesce(max(x.attempt), 0) + 1 as n from public.payments x where x.booking_id = p_booking_id) s
  returning * into v_new;

  -- Payer, c'est accepter le montant affiché : l'acceptation est datée.
  if v_booking.status in ('draft', 'payment_failed') then
    update public.bookings b set status = 'pending_payment', price_accepted_at = coalesce(b.price_accepted_at, now())
     where b.id = p_booking_id;
  end if;

  return query select v_new.id, v_new.attempt, v_new.idempotency_key, v_new.amount_cents, false, null::text, v_superseded;
end $$;

-- ---------------------------------------------------------------------------
-- Application d'une notification
-- ---------------------------------------------------------------------------

-- Point d'extension : ce qui se passe quand une réservation est payée. La facturation le complète.
create function app.on_booking_paid(p_booking_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.domain_events (type, aggregate_type, aggregate_id, payload)
  select 'booking.paid', 'booking', b.id,
         jsonb_build_object('reference', b.reference, 'amount_cents', b.amount_cents, 'currency', b.currency)
    from public.bookings b where b.id = p_booking_id;
end $$;

create function app.apply_payment_event(
  p_provider text,
  p_event_id text,
  p_type text,
  p_payload jsonb,
  p_booking_id uuid,
  p_booking_reference text,
  p_session_id text,
  p_payment_intent_id text,
  p_amount_cents integer,
  p_currency text,
  p_failure_reason text
)
returns table (outcome text, detail text, booking_id uuid, booking_reference text, booking_status text, duplicate boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_event public.payment_events;
  v_event_id bigint;
  v_inserted boolean;
  v_booking public.bookings;
  v_payment public.payments;
  v_outcome text := 'ignored';
  v_detail text;
  v_ref text := nullif(upper(trim(p_booking_reference)), '');
  v_currency text := upper(nullif(trim(p_currency), ''));
begin
  perform app.set_actor('provider', null, initcap(p_provider) || ' · ' || p_type);

  -- 1. Une notification n'est traitée qu'une fois (R-PAY-2) : l'identifiant du prestataire est unique.
  insert into public.payment_events as e
    (provider, provider_event_id, type, booking_reference, payment_intent_id, amount_cents, currency, outcome, payload)
  values (p_provider, p_event_id, p_type, v_ref, p_payment_intent_id, p_amount_cents, v_currency, 'ignored', p_payload)
  on conflict (provider, provider_event_id) do update
    set delivery_count = e.delivery_count + 1, last_received_at = now()
  returning e.id, (e.xmax = 0) into v_event_id, v_inserted; -- xmax = 0 : ligne insérée, sinon déjà connue
  select * into v_event from public.payment_events e where e.id = v_event_id;

  if not v_inserted then
    insert into public.audit_logs (actor_type, action, entity_type, entity_id, entity_label, severity, data)
    select 'provider', 'payment_event.duplicate', 'booking', v_event.booking_id, b.reference, 'info',
           jsonb_build_object('event_id', p_event_id, 'type', p_type, 'delivery_count', v_event.delivery_count,
                              'first_outcome', v_event.outcome)
      from (select 1) one left join public.bookings b on b.id = v_event.booking_id;
    return query select v_event.outcome,
                        'Notification déjà reçue (' || v_event.delivery_count || ' réceptions) : rien n''est rejoué',
                        v_event.booking_id, b.reference, b.status, true
                   from (select 1) one left join public.bookings b on b.id = v_event.booking_id;
    return;
  end if;

  -- 2. Rattachement à une réservation : identifiant, référence, puis paiement connu.
  if p_booking_id is not null then
    select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  end if;
  if v_booking.id is null and v_ref is not null then
    select * into v_booking from public.bookings b where b.reference = v_ref for update;
  end if;
  if v_booking.id is null and (p_session_id is not null or p_payment_intent_id is not null) then
    select b.* into v_booking
      from public.payments p join public.bookings b on b.id = p.booking_id
     where p.checkout_session_id = p_session_id or p.payment_intent_id = p_payment_intent_id
     limit 1 for update of b;
  end if;

  if v_booking.id is null then
    v_outcome := 'orphan';
    v_detail := 'Aucune réservation ne correspond à ' || coalesce(v_ref, 'cette notification (référence absente)');
    update public.payment_events e set outcome = v_outcome, detail = v_detail where e.id = v_event.id;
    insert into public.audit_logs (actor_type, action, entity_type, entity_label, severity, data)
    values ('provider', 'payment_event.orphan', 'payment_event', v_ref, 'warning',
            jsonb_build_object('event_id', p_event_id, 'type', p_type, 'amount_cents', p_amount_cents, 'currency', v_currency));
    return query select v_outcome, v_detail, null::uuid, v_ref, null::text, false;
    return;
  end if;

  -- 3. Paiement concerné : par session ou PaymentIntent, sinon la tentative active.
  select * into v_payment from public.payments p
   where p.booking_id = v_booking.id
     and ((p_session_id is not null and p.checkout_session_id = p_session_id)
       or (p_payment_intent_id is not null and p.payment_intent_id = p_payment_intent_id))
   order by p.attempt desc limit 1 for update;
  if v_payment.id is null and p_type like 'payment_intent.%' then
    select * into v_payment from public.payments p
     where p.booking_id = v_booking.id and p.status in ('creating', 'open', 'failed', 'processing')
       and p.payment_intent_id is null and p.provider = p_provider
     order by p.attempt desc limit 1 for update;
  end if;
  if v_payment.id is not null and v_payment.payment_intent_id is null and p_payment_intent_id is not null then
    update public.payments p set payment_intent_id = p_payment_intent_id where p.id = v_payment.id;
  end if;

  -- 4. Transition selon l'évènement ; un statut plus avancé n'est jamais écrasé (R-PAY-5).
  if p_type = 'checkout.session.completed' then
    v_outcome := 'processed';
    v_detail := 'Session de paiement terminée ; le montant est confirmé par l''évènement du PaymentIntent';

  elsif p_type = 'checkout.session.expired' then
    if v_payment.id is not null and v_payment.status in ('creating', 'open', 'failed') then
      update public.payments p set status = 'expired', provider_session_expired_at = now() where p.id = v_payment.id;
      if v_booking.channel = 'b2c' and v_booking.status in ('pending_payment', 'payment_failed') then
        perform app.set_actor('provider', null, 'Session de paiement expirée sans paiement');
        update public.bookings b set status = 'expired' where b.id = v_booking.id;
        v_detail := 'Session expirée sans paiement : la réservation expire';
      else
        v_detail := 'Session expirée sans paiement : la réservation reste payable';
      end if;
      v_outcome := 'processed';
    else
      v_outcome := 'stale';
      v_detail := 'Session déjà close : rien à faire';
    end if;

  elsif p_type = 'payment_intent.processing' then
    if v_payment.id is not null and v_payment.status in ('creating', 'open', 'failed') then
      update public.payments p set status = 'processing' where p.id = v_payment.id;
      v_outcome := 'processed';
      v_detail := 'Paiement en cours de traitement par la banque';
    else
      v_outcome := 'stale';
      v_detail := 'Évènement dépassé : le paiement est déjà ' || coalesce(v_payment.status, 'inconnu');
    end if;

  elsif p_type = 'payment_intent.payment_failed' then
    if v_booking.status in ('paid', 'confirmed', 'needs_review', 'partially_refunded', 'refunded')
       or v_payment.status = 'succeeded' then
      v_outcome := 'stale';
      v_detail := 'Échec reçu après un paiement réussi : ignoré';
    else
      if v_payment.id is not null then
        update public.payments p set status = 'failed', failure_reason = p_failure_reason where p.id = v_payment.id;
      end if;
      if v_booking.status = 'pending_payment' then
        perform app.set_actor('provider', null, coalesce(p_failure_reason, 'Paiement refusé'));
        update public.bookings b set status = 'payment_failed' where b.id = v_booking.id;
      end if;
      v_outcome := 'processed';
      v_detail := 'Paiement refusé : ' || coalesce(p_failure_reason, 'raison non communiquée');
    end if;

  elsif p_type = 'payment_intent.succeeded' then
    -- De l'argent a été reçu : il est toujours enregistré, même s'il ne correspond à aucune tentative.
    if v_payment.id is null then
      insert into public.payments as p (booking_id, provider, source, attempt, idempotency_key, payment_intent_id,
                                        amount_cents, status)
      select v_booking.id, p_provider, 'external', n, 'external:' || coalesce(p_payment_intent_id, p_event_id),
             p_payment_intent_id, v_booking.amount_cents, 'creating'
        from (select coalesce(max(x.attempt), 0) + 1 as n from public.payments x where x.booking_id = v_booking.id) s
      returning * into v_payment;
    end if;
    update public.payments p
       set status = 'succeeded', amount_received_cents = p_amount_cents, currency = coalesce(v_currency, p.currency)
     where p.id = v_payment.id;

    if v_currency is distinct from v_booking.currency or p_amount_cents is distinct from v_booking.amount_cents then
      -- Montant ou devise inattendus : jamais de confirmation automatique (R-PAY-3).
      v_outcome := 'mismatch';
      v_detail := format('Montant reçu %s %s, attendu %s %s', coalesce(p_amount_cents::text, '?'), coalesce(v_currency, '?'),
                         v_booking.amount_cents, v_booking.currency);
      perform app.set_actor('provider', null, v_detail);
      update public.bookings b set status = 'needs_review', review_reason = v_detail
       where b.id = v_booking.id and b.status <> 'needs_review';
    elsif v_booking.status in ('paid', 'confirmed', 'partially_refunded', 'refunded', 'needs_review') then
      -- Second encaissement pour une réservation déjà réglée (R-PAY-4).
      v_outcome := 'mismatch';
      v_detail := 'Double encaissement : la réservation avait déjà été payée';
      perform app.set_actor('provider', null, v_detail);
      update public.bookings b set status = 'needs_review', review_reason = v_detail
       where b.id = v_booking.id and b.status in ('paid', 'confirmed');
    elsif v_booking.status in ('expired', 'cancelled') then
      v_outcome := 'mismatch';
      v_detail := 'Paiement reçu pour une réservation ' || case v_booking.status when 'expired' then 'expirée' else 'annulée' end;
      perform app.set_actor('provider', null, v_detail);
      update public.bookings b set status = 'needs_review', review_reason = v_detail where b.id = v_booking.id;
    else
      v_outcome := 'processed';
      v_detail := 'Paiement reçu, montant conforme';
      perform app.set_actor('provider', null, v_detail);
      update public.bookings b set status = 'paid', review_reason = null where b.id = v_booking.id;
      perform app.on_booking_paid(v_booking.id);
    end if;

  else
    v_outcome := 'ignored';
    v_detail := 'Type d''évènement non utilisé';
  end if;

  update public.payment_events e set outcome = v_outcome, detail = v_detail, booking_id = v_booking.id
   where e.id = v_event.id;

  return query select v_outcome, v_detail, v_booking.id, v_booking.reference, b.status, false
                 from public.bookings b where b.id = v_booking.id;
end $$;

revoke all on function app.begin_payment_attempt(uuid, text) from public, anon, authenticated;
revoke all on function app.on_booking_paid(uuid) from public, anon, authenticated;
revoke all on function app.apply_payment_event(text, text, text, jsonb, uuid, text, text, text, integer, text, text)
  from public, anon, authenticated;
