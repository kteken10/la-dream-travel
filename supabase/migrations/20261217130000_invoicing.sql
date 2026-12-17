-- Facturation (docs/04-facturation.md) : numérotation sans trou, documents immuables,
-- corrections par avoir, remboursements et rapprochement.
-- Tout ce qui crée un document comptable vit ici, dans des fonctions transactionnelles :
-- une émission interrompue n'attribue aucun numéro, et deux émissions concurrentes passent l'une après l'autre.

-- ---------------------------------------------------------------------------
-- Schéma complémentaire
-- ---------------------------------------------------------------------------

-- Facture de remplacement (correction d'une erreur sans remboursement : avoir total puis nouvelle facture).
alter table public.invoices
  add column replaces_invoice_id uuid unique references public.invoices (id),
  add column cause text not null default 'payment'
    check (cause in ('payment', 'agent_decision', 'refund', 'correction', 'backfill')),
  add constraint invoices_replacement_is_invoice check (replaces_invoice_id is null or kind = 'invoice');

-- Une seule facture d'origine par réservation ; une facture de remplacement en remplace exactement une.
drop index public.invoices_one_per_booking;
create unique index invoices_one_original_per_booking on public.invoices (booking_id)
  where kind = 'invoice' and replaces_invoice_id is null;
create index invoices_corrects_idx on public.invoices (corrects_invoice_id) where corrects_invoice_id is not null;
create index invoices_booking_idx on public.invoices (booking_id, issued_at);

alter table public.refunds
  add column booking_id uuid references public.bookings (id),
  add column failure_reason text,
  add column completed_at timestamptz;
create index refunds_payment_idx on public.refunds (payment_id);

-- Les remboursements ont leur historique, comme les paiements.
create trigger refunds_status_history after insert or update of status on public.refunds
  for each row execute function app.log_status_change('refund');

-- ---------------------------------------------------------------------------
-- Immutabilité (R-FACT-2)
-- ---------------------------------------------------------------------------

-- 1. Déclencheurs : valables pour tous les rôles, propriétaire des tables compris.
create trigger invoices_immutable before update or delete on public.invoices
  for each row execute function app.forbid_modification('Document émis : modification interdite');
create trigger invoices_no_truncate before truncate on public.invoices
  for each statement execute function app.forbid_modification('Document émis : modification interdite');
create trigger invoice_lines_immutable before update or delete on public.invoice_lines
  for each row execute function app.forbid_modification('Document émis : modification interdite');
create trigger invoice_lines_no_truncate before truncate on public.invoice_lines
  for each statement execute function app.forbid_modification('Document émis : modification interdite');

-- Un compteur n'avance que d'un pas, ne recule jamais et ne disparaît pas : sinon un trou ou un doublon deviendrait possible.
create function app.guard_document_counter() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Compteur de numérotation : suppression interdite' using errcode = 'P0001';
  end if;
  if new.series <> old.series or new.year <> old.year or new.last_number <> old.last_number + 1 then
    raise exception 'Compteur de numérotation : il n''avance que d''un numéro à la fois' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger document_counters_guard before update or delete on public.document_counters
  for each row execute function app.guard_document_counter();
create trigger document_counters_no_truncate before truncate on public.document_counters
  for each statement execute function app.forbid_modification('Compteur de numérotation : suppression interdite');

-- 2. Privilèges : aucun rôle applicatif n'écrit directement ; seules les fonctions ci-dessous émettent.
revoke insert, update, delete, truncate on public.invoices, public.invoice_lines, public.document_counters
  from anon, authenticated, service_role;
revoke insert, update, delete, truncate on public.refunds from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Contenu canonique et chaînage (R-FACT-2, point 3)
-- ---------------------------------------------------------------------------

-- Contenu figé d'un document, sous une forme unique : jsonb ordonne ses clés, la date est écrite en UTC.
-- Les lignes sont passées à part, car le document est haché avant leur insertion.
create function app.document_content(i public.invoices, p_lines jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', i.id, 'kind', i.kind, 'number', i.display_number, 'series', i.series, 'year', i.year, 'seq', i.number,
    'booking_id', i.booking_id, 'org_id', i.org_id,
    'corrects', i.corrects_invoice_id, 'replaces', i.replaces_invoice_id, 'refund_id', i.refund_id,
    'seller', i.seller, 'bill_to', i.bill_to, 'currency', i.currency, 'total_cents', i.total_cents,
    'reason', i.reason, 'cause', i.cause, 'issued_by', i.issued_by,
    'issued_at', to_char(i.issued_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'lines', p_lines)
$$;

create function app.document_hash(p_prev_hash text, p_content jsonb) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p_prev_hash, '') || p_content::text, 'UTF8')), 'hex')
$$;

create function app.document_lines(p_invoice_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('position', l.position, 'label', l.label, 'quantity', l.quantity,
                                               'unit_amount_cents', l.unit_amount_cents, 'total_cents', l.total_cents)
                            order by l.position), '[]'::jsonb)
    from public.invoice_lines l where l.invoice_id = p_invoice_id
$$;

-- ---------------------------------------------------------------------------
-- Émission commune : numéro, empreinte, insertion, journal, évènement sortant
-- ---------------------------------------------------------------------------

create function app.invoice_seller() returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'name', 'L.A Dream Travel',
    'activity', 'Agence de voyages',
    'notice', 'Document de démonstration, sans valeur comptable')
$$;

-- p_doc porte tout sauf le numéro, l'empreinte et la date ; p_lines est un tableau de
-- {position, label, quantity, unit_amount_cents, total_cents}.
create function app.emit_document(p_doc public.invoices, p_lines jsonb, p_booking_reference text)
returns public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  v_doc public.invoices := p_doc;
  v_line jsonb;
  v_sum integer := 0;
begin
  select coalesce(sum((l ->> 'total_cents')::integer), 0) into v_sum from jsonb_array_elements(p_lines) l;
  if jsonb_array_length(p_lines) = 0 or v_sum <> v_doc.total_cents then
    raise exception 'Document incohérent : les lignes (%) ne font pas le total (%)', v_sum, v_doc.total_cents
      using errcode = 'P0001';
  end if;

  v_doc.id := gen_random_uuid();
  v_doc.issued_at := now();
  v_doc.year := extract(year from now() at time zone 'Europe/Paris')::integer;
  v_doc.issued_by := app.actor_id();

  -- Numéro : la ligne du compteur est verrouillée jusqu'à la fin de la transaction (R-FACT-1).
  insert into public.document_counters (series, year, last_number) values (v_doc.series, v_doc.year, 0)
  on conflict do nothing;
  update public.document_counters c set last_number = c.last_number + 1
   where c.series = v_doc.series and c.year = v_doc.year
  returning c.last_number into v_doc.number;
  v_doc.display_number := v_doc.series || '-' || v_doc.year || '-' || lpad(v_doc.number::text, 6, '0');

  -- Chaînage : l'empreinte du document précédent de la série entre dans celle-ci.
  select i.hash into v_doc.prev_hash from public.invoices i
   where i.series = v_doc.series and i.year = v_doc.year and i.number = v_doc.number - 1;
  if v_doc.number > 1 and v_doc.prev_hash is null then
    raise exception 'Chaîne %-% rompue : document n° % introuvable', v_doc.series, v_doc.year, v_doc.number - 1
      using errcode = 'P0001';
  end if;
  v_doc.hash := app.document_hash(v_doc.prev_hash, app.document_content(v_doc, p_lines));

  insert into public.invoices select v_doc.*;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    insert into public.invoice_lines (invoice_id, position, label, quantity, unit_amount_cents, total_cents)
    values (v_doc.id, (v_line ->> 'position')::smallint, v_line ->> 'label', (v_line ->> 'quantity')::integer,
            (v_line ->> 'unit_amount_cents')::integer, (v_line ->> 'total_cents')::integer);
  end loop;

  -- Traçabilité (R-FACT-4) : qui, quand, pourquoi, et la cause.
  insert into public.audit_logs (org_id, actor_type, actor_id, action, entity_type, entity_id, entity_label, severity, data)
  values (v_doc.org_id, app.actor_type(), app.actor_id(),
          case v_doc.kind when 'invoice' then 'invoice.issued' else 'credit_note.issued' end,
          'booking', v_doc.booking_id, p_booking_reference, 'info',
          jsonb_strip_nulls(jsonb_build_object(
            'number', v_doc.display_number, 'total_cents', v_doc.total_cents, 'cause', v_doc.cause,
            'reason', coalesce(v_doc.reason, nullif(current_setting('app.reason', true), '')),
            'corrects', (select i.display_number from public.invoices i where i.id = v_doc.corrects_invoice_id),
            'replaces', (select i.display_number from public.invoices i where i.id = v_doc.replaces_invoice_id))));

  -- Évènement sortant, pour la comptabilité : ce qu'il faut pour passer l'écriture (docs/04-facturation.md).
  insert into public.domain_events (type, aggregate_type, aggregate_id, payload)
  values (case v_doc.kind when 'invoice' then 'invoice.issued' else 'credit_note.issued' end, 'invoice', v_doc.id,
          jsonb_strip_nulls(jsonb_build_object(
            'number', v_doc.display_number, 'kind', v_doc.kind, 'issued_at', v_doc.issued_at,
            'booking_reference', p_booking_reference, 'bill_to', v_doc.bill_to,
            'total_cents', v_doc.total_cents, 'currency', v_doc.currency, 'lines', p_lines,
            'corrects', (select i.display_number from public.invoices i where i.id = v_doc.corrects_invoice_id),
            'replaces', (select i.display_number from public.invoices i where i.id = v_doc.replaces_invoice_id))));

  return v_doc;
end $$;

-- ---------------------------------------------------------------------------
-- Facture
-- ---------------------------------------------------------------------------

-- Lignes d'une réservation : billet et frais de service séparés quand la décomposition est connue (docs/04-facturation.md).
create function app.booking_invoice_lines(b public.bookings) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_snapshot jsonb := b.offer_snapshot;
  v_travellers integer;
  v_label text;
begin
  select count(*) into v_travellers from public.passengers p where p.booking_id = b.id;
  if v_snapshot is not null then
    v_label := 'Billets d''avion'
      || coalesce(' ' || nullif(v_snapshot #>> '{itinerary,owner,name}', ''), '')
      || ' · ' || (v_snapshot #>> '{query,origin}') || ' → ' || (v_snapshot #>> '{query,destination}')
      || case when v_snapshot #>> '{query,returnDate}' is not null then ' et retour' else '' end
      || ' · départ le ' || to_char((v_snapshot #>> '{query,departureDate}')::date, 'DD/MM/YYYY')
      || case when v_travellers > 0 then ' · ' || v_travellers || case when v_travellers > 1 then ' voyageurs' else ' voyageur' end else '' end;
  else
    v_label := coalesce(nullif(trim(b.description), ''), 'Prestation de voyage') || ' · réservation ' || b.reference;
  end if;

  if b.provider_amount_cents is not null and b.margin_cents is not null then
    return jsonb_build_array(
      jsonb_build_object('position', 1, 'label', v_label, 'quantity', 1,
                         'unit_amount_cents', b.provider_amount_cents, 'total_cents', b.provider_amount_cents))
      || case when b.margin_cents > 0 then jsonb_build_array(
           jsonb_build_object('position', 2, 'label', 'Frais de service L.A Dream Travel', 'quantity', 1,
                              'unit_amount_cents', b.margin_cents, 'total_cents', b.margin_cents))
         else '[]'::jsonb end;
  end if;
  return jsonb_build_array(jsonb_build_object('position', 1, 'label', v_label, 'quantity', 1,
                                              'unit_amount_cents', b.amount_cents, 'total_cents', b.amount_cents));
end $$;

create function app.booking_bill_to(b public.bookings) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', b.customer_name, 'email', b.customer_email,
    'organization', (select o.name from public.organizations o where o.id = b.org_id)))
$$;

-- Émet la facture d'une réservation payée. Idempotente : une facture déjà émise est renvoyée telle quelle.
create function app.issue_invoice(p_booking_id uuid, p_cause text default 'payment')
returns public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  v_booking public.bookings;
  v_existing public.invoices;
  v_doc public.invoices;
begin
  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Réservation introuvable' using errcode = 'P0002';
  end if;
  select * into v_existing from public.invoices i
   where i.booking_id = p_booking_id and i.kind = 'invoice' and i.replaces_invoice_id is null;
  if found then
    return v_existing;
  end if;
  if v_booking.status not in ('paid', 'confirmed') then
    raise exception 'Seule une réservation payée est facturée (statut %)', v_booking.status
      using errcode = 'P0001', hint = 'not_invoiceable';
  end if;

  v_doc.kind := 'invoice';
  v_doc.series := 'F';
  v_doc.booking_id := v_booking.id;
  v_doc.org_id := v_booking.org_id;
  v_doc.seller := app.invoice_seller();
  v_doc.bill_to := app.booking_bill_to(v_booking);
  v_doc.currency := v_booking.currency;
  v_doc.total_cents := v_booking.amount_cents;
  v_doc.cause := p_cause;
  return app.emit_document(v_doc, app.booking_invoice_lines(v_booking), v_booking.reference);
end $$;

-- Facture en vigueur d'une réservation : la dernière de la chaîne des remplacements.
create function app.current_invoice(p_booking_id uuid) returns public.invoices
language sql stable set search_path = '' as $$
  select i.* from public.invoices i
   where i.booking_id = p_booking_id and i.kind = 'invoice'
     and not exists (select 1 from public.invoices r where r.replaces_invoice_id = i.id)
   order by i.issued_at desc limit 1
$$;

-- ---------------------------------------------------------------------------
-- Avoir (R-FACT-3)
-- ---------------------------------------------------------------------------

create function app.issue_credit_note(p_invoice_id uuid, p_amount_cents integer, p_reason text,
                                      p_refund_id uuid default null, p_cause text default 'refund')
returns public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  v_invoice public.invoices;
  v_credited integer;
  v_doc public.invoices;
  v_reference text;
  v_label text;
begin
  -- Le verrou de la facture d'origine fait passer les avoirs concurrents l'un après l'autre.
  select * into v_invoice from public.invoices i where i.id = p_invoice_id for update;
  if not found or v_invoice.kind <> 'invoice' then
    raise exception 'Facture d''origine introuvable' using errcode = 'P0002';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Le motif de l''avoir est obligatoire' using errcode = 'P0001', hint = 'reason_required';
  end if;
  select coalesce(sum(c.total_cents), 0) into v_credited from public.invoices c where c.corrects_invoice_id = v_invoice.id;
  if p_amount_cents is null or p_amount_cents <= 0 or v_credited + p_amount_cents > v_invoice.total_cents then
    raise exception 'Avoir impossible : % déjà crédités sur %, % demandés',
      app.format_amount(v_credited, v_invoice.currency), app.format_amount(v_invoice.total_cents, v_invoice.currency),
      app.format_amount(p_amount_cents, v_invoice.currency)
      using errcode = 'P0001', hint = 'over_credit';
  end if;

  select b.reference into v_reference from public.bookings b where b.id = v_invoice.booking_id;
  v_label := case when v_credited = 0 and p_amount_cents = v_invoice.total_cents then 'Annulation totale' else 'Annulation partielle' end
             || ' de la facture ' || v_invoice.display_number || ' · ' || trim(p_reason);

  v_doc.kind := 'credit_note';
  v_doc.series := 'AV';
  v_doc.booking_id := v_invoice.booking_id;
  v_doc.org_id := v_invoice.org_id;
  v_doc.corrects_invoice_id := v_invoice.id;
  v_doc.refund_id := p_refund_id;
  v_doc.seller := v_invoice.seller;
  v_doc.bill_to := v_invoice.bill_to;
  v_doc.currency := v_invoice.currency;
  v_doc.total_cents := p_amount_cents;
  v_doc.reason := trim(p_reason);
  v_doc.cause := p_cause;
  return app.emit_document(v_doc,
    jsonb_build_array(jsonb_build_object('position', 1, 'label', v_label, 'quantity', 1,
                                         'unit_amount_cents', p_amount_cents, 'total_cents', p_amount_cents)),
    v_reference);
end $$;

-- Erreur de facturation sans remboursement (une adresse, un nom) : avoir total, puis facture correcte.
-- Les deux documents restent liés et visibles ; rien n'est réécrit (docs/04-facturation.md).
create function app.correct_invoice(p_invoice_id uuid, p_bill_to_name text, p_bill_to_email text, p_reason text)
returns public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  v_invoice public.invoices;
  v_credited integer;
  v_doc public.invoices;
  v_reference text;
begin
  select * into v_invoice from public.invoices i where i.id = p_invoice_id for update;
  if not found or v_invoice.kind <> 'invoice' then
    raise exception 'Facture introuvable' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.invoices r where r.replaces_invoice_id = v_invoice.id) then
    raise exception 'Cette facture a déjà été remplacée' using errcode = 'P0001', hint = 'already_replaced';
  end if;
  select coalesce(sum(c.total_cents), 0) into v_credited from public.invoices c where c.corrects_invoice_id = v_invoice.id;
  if v_credited > 0 then
    raise exception 'Facture déjà corrigée par un avoir : la refaire fausserait le rapprochement'
      using errcode = 'P0001', hint = 'already_credited';
  end if;
  if p_bill_to_name is null or length(trim(p_bill_to_name)) not between 1 and 160 then
    raise exception 'Nom de facturation invalide' using errcode = 'P0001', hint = 'invalid_bill_to';
  end if;
  if p_bill_to_email is not null and p_bill_to_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Email de facturation invalide' using errcode = 'P0001', hint = 'invalid_bill_to';
  end if;

  perform app.issue_credit_note(v_invoice.id, v_invoice.total_cents, p_reason, null, 'correction');

  select b.reference into v_reference from public.bookings b where b.id = v_invoice.booking_id;
  v_doc.kind := 'invoice';
  v_doc.series := 'F';
  v_doc.booking_id := v_invoice.booking_id;
  v_doc.org_id := v_invoice.org_id;
  v_doc.replaces_invoice_id := v_invoice.id;
  v_doc.seller := app.invoice_seller();
  v_doc.bill_to := jsonb_strip_nulls(v_invoice.bill_to
                   || jsonb_build_object('name', trim(p_bill_to_name), 'email', nullif(trim(p_bill_to_email), '')));
  v_doc.currency := v_invoice.currency;
  v_doc.total_cents := v_invoice.total_cents;
  v_doc.reason := trim(p_reason);
  v_doc.cause := 'correction';
  return app.emit_document(v_doc, app.document_lines(v_invoice.id), v_reference);
end $$;

-- ---------------------------------------------------------------------------
-- Vérification de la chaîne (R-FACT-2, point 3)
-- ---------------------------------------------------------------------------

-- Recalcule chaque empreinte d'une série et d'une année ; signale le premier maillon faux et les trous.
create function app.verify_invoice_chain(p_series text, p_year integer)
returns table (documents integer, last_number integer, valid boolean, first_invalid text, problem text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_doc public.invoices;
  v_prev text := null;
  v_expected integer := 1;
  v_count integer := 0;
  v_counter integer;
begin
  for v_doc in select * from public.invoices i where i.series = p_series and i.year = p_year order by i.number loop
    v_count := v_count + 1;
    if v_doc.number <> v_expected then
      return query select v_count, v_doc.number, false, p_series || '-' || p_year || '-' || lpad(v_expected::text, 6, '0'),
                          'Numéro manquant';
      return;
    end if;
    if v_doc.prev_hash is distinct from v_prev
       or v_doc.hash <> app.document_hash(v_prev, app.document_content(v_doc, app.document_lines(v_doc.id))) then
      return query select v_count, v_doc.number, false, v_doc.display_number, 'Contenu ou chaînage modifié après émission';
      return;
    end if;
    v_prev := v_doc.hash;
    v_expected := v_expected + 1;
  end loop;

  select c.last_number into v_counter from public.document_counters c where c.series = p_series and c.year = p_year;
  if coalesce(v_counter, 0) <> v_count then
    return query select v_count, v_count, false, null::text,
                        format('Le compteur indique %s documents, %s trouvés', coalesce(v_counter, 0), v_count);
    return;
  end if;
  return query select v_count, v_count, true, null::text, null::text;
end $$;

-- ---------------------------------------------------------------------------
-- Rapprochement (R-FACT-5)
-- ---------------------------------------------------------------------------

-- Encaissé net (paiements reçus − remboursés) et facturé net (factures en vigueur − avoirs) d'une réservation.
create function app.booking_ledger(p_booking_id uuid)
returns table (collected_cents integer, refunded_cents integer, invoiced_cents integer, credited_cents integer)
language sql stable set search_path = '' as $$
  select
    coalesce((select sum(p.amount_received_cents) from public.payments p
               where p.booking_id = p_booking_id and p.status in ('succeeded', 'partially_refunded', 'refunded')), 0)::integer,
    coalesce((select sum(p.refunded_cents) from public.payments p where p.booking_id = p_booking_id), 0)::integer,
    coalesce((select sum(i.total_cents) from public.invoices i where i.booking_id = p_booking_id and i.kind = 'invoice'), 0)::integer,
    coalesce((select sum(i.total_cents) from public.invoices i where i.booking_id = p_booking_id and i.kind = 'credit_note'), 0)::integer
$$;

-- ---------------------------------------------------------------------------
-- Remboursements
-- ---------------------------------------------------------------------------

-- Ouvre un remboursement : le montant ne dépasse jamais ce qui reste remboursable sur le paiement,
-- remboursements en cours compris. Le prestataire est appelé ensuite, hors transaction, avec la clé d'idempotence.
create function app.begin_refund(p_payment_id uuid, p_amount_cents integer, p_reason text)
returns public.refunds
language plpgsql security definer set search_path = '' as $$
declare
  v_payment public.payments;
  v_pending integer;
  v_refund public.refunds;
  v_n integer;
begin
  select * into v_payment from public.payments p where p.id = p_payment_id for update;
  if not found then
    raise exception 'Paiement introuvable' using errcode = 'P0002';
  end if;
  if v_payment.status not in ('succeeded', 'partially_refunded') or v_payment.amount_received_cents is null then
    raise exception 'Ce paiement n''a pas été encaissé' using errcode = 'P0001', hint = 'not_refundable';
  end if;
  if v_payment.payment_intent_id is null then
    raise exception 'Paiement sans référence chez le prestataire : remboursement à faire depuis son tableau de bord'
      using errcode = 'P0001', hint = 'not_refundable';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Le motif du remboursement est obligatoire' using errcode = 'P0001', hint = 'reason_required';
  end if;
  select coalesce(sum(r.amount_cents), 0), count(*) + 1 into v_pending, v_n
    from public.refunds r where r.payment_id = p_payment_id and r.status = 'pending';
  if p_amount_cents is null or p_amount_cents <= 0
     or p_amount_cents > v_payment.amount_received_cents - v_payment.refunded_cents - v_pending then
    raise exception 'Montant à rembourser invalide : % remboursables au plus',
      app.format_amount(greatest(v_payment.amount_received_cents - v_payment.refunded_cents - v_pending, 0), v_payment.currency)
      using errcode = 'P0001', hint = 'over_refund';
  end if;
  select count(*) + 1 into v_n from public.refunds r where r.payment_id = p_payment_id;

  insert into public.refunds (payment_id, booking_id, idempotency_key, amount_cents, reason, status, requested_by)
  values (v_payment.id, v_payment.booking_id, 'refund:' || v_payment.id || ':' || v_n, p_amount_cents, trim(p_reason),
          'pending', app.actor_id())
  returning * into v_refund;
  return v_refund;
end $$;

-- Applique la réponse du prestataire. Idempotente : un remboursement déjà conclu n'est jamais rejoué.
-- Au succès : paiement et réservation mis à jour, et avoir émis pour la part facturée qui n'est plus encaissée.
create function app.complete_refund(p_refund_id uuid, p_provider_refund_id text, p_succeeded boolean,
                                    p_failure_reason text default null)
returns table (refund_status text, booking_status text, credit_note text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_refund public.refunds;
  v_payment public.payments;
  v_booking public.bookings;
  v_ledger record;
  v_invoice public.invoices;
  v_credit public.invoices;
  v_net integer;
  v_billed integer;
  v_status text;
begin
  select * into v_refund from public.refunds r where r.id = p_refund_id for update;
  if not found then
    raise exception 'Remboursement introuvable' using errcode = 'P0002';
  end if;
  select * into v_booking from public.bookings b where b.id = v_refund.booking_id for update;
  if v_refund.status <> 'pending' then
    return query select v_refund.status, v_booking.status,
                        (select i.display_number from public.invoices i where i.refund_id = v_refund.id);
    return;
  end if;

  if not p_succeeded then
    update public.refunds r set status = 'failed', provider_refund_id = coalesce(p_provider_refund_id, r.provider_refund_id),
                                failure_reason = coalesce(p_failure_reason, 'Refusé par le prestataire'), completed_at = now()
     where r.id = v_refund.id;
    return query select 'failed'::text, v_booking.status, null::text;
    return;
  end if;

  update public.refunds r set status = 'succeeded', provider_refund_id = coalesce(p_provider_refund_id, r.provider_refund_id),
                              completed_at = now()
   where r.id = v_refund.id;
  select * into v_payment from public.payments p where p.id = v_refund.payment_id for update;
  update public.payments p
     set refunded_cents = p.refunded_cents + v_refund.amount_cents,
         status = case when p.refunded_cents + v_refund.amount_cents >= p.amount_received_cents then 'refunded'
                       else 'partially_refunded' end
   where p.id = v_payment.id;

  -- Rapprochement : ce qui est facturé ne dépasse jamais ce qui reste encaissé.
  select * into v_ledger from app.booking_ledger(v_booking.id);
  v_net := v_ledger.collected_cents - v_ledger.refunded_cents;
  v_billed := v_ledger.invoiced_cents - v_ledger.credited_cents;
  if v_billed > v_net then
    v_invoice := app.current_invoice(v_booking.id);
    v_credit := app.issue_credit_note(v_invoice.id, v_billed - v_net,
                                      'Remboursement de ' || app.format_amount(v_refund.amount_cents, v_payment.currency)
                                      || ' · ' || v_refund.reason, v_refund.id, 'refund');
  end if;

  v_status := case
    when v_net <= 0 then 'refunded'
    when v_net < v_booking.amount_cents then 'partially_refunded'
    -- Doublon remboursé : la réservation retrouve son état réglé.
    when v_booking.status = 'needs_review' and v_billed > 0 then
      case when v_booking.provider_order_id is not null then 'confirmed' else 'paid' end
    else v_booking.status end;
  if v_status is distinct from v_booking.status then
    perform app.set_actor(app.actor_type(), app.actor_id(),
                          'Remboursement de ' || app.format_amount(v_refund.amount_cents, v_payment.currency));
    update public.bookings b
       set status = v_status, review_reason = case when v_status in ('paid', 'confirmed') then null else b.review_reason end
     where b.id = v_booking.id;
  end if;

  return query select 'succeeded'::text, v_status, v_credit.display_number;
end $$;

-- ---------------------------------------------------------------------------
-- Décision d'un agent sur une réservation « À vérifier »
-- ---------------------------------------------------------------------------

-- Valide un encaissement conforme reçu hors parcours (après expiration, par exemple) : la réservation
-- est réglée et facturée. Refusé si l'encaissé net diffère du montant attendu : il faut alors rembourser.
create function app.accept_review(p_booking_id uuid, p_reason text)
returns public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  v_booking public.bookings;
  v_ledger record;
begin
  select * into v_booking from public.bookings b where b.id = p_booking_id for update;
  if not found then
    raise exception 'Réservation introuvable' using errcode = 'P0002';
  end if;
  if v_booking.status <> 'needs_review' then
    raise exception 'Cette réservation n''attend pas de décision' using errcode = 'P0001', hint = 'not_in_review';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Le motif de la décision est obligatoire' using errcode = 'P0001', hint = 'reason_required';
  end if;
  select * into v_ledger from app.booking_ledger(p_booking_id);
  if v_ledger.collected_cents - v_ledger.refunded_cents <> v_booking.amount_cents then
    raise exception 'Encaissé net (%) différent du montant attendu (%) : remboursez l''écart d''abord',
      app.format_amount(v_ledger.collected_cents - v_ledger.refunded_cents, v_booking.currency),
      app.format_amount(v_booking.amount_cents, v_booking.currency)
      using errcode = 'P0001', hint = 'amount_mismatch';
  end if;
  if v_ledger.invoiced_cents - v_ledger.credited_cents > 0 then
    raise exception 'Cette réservation est déjà facturée : remboursez le doublon' using errcode = 'P0001', hint = 'already_invoiced';
  end if;

  perform app.set_actor(app.actor_type(), app.actor_id(), trim(p_reason));
  update public.bookings b
     set status = case when b.provider_order_id is not null then 'confirmed' else 'paid' end, review_reason = null
   where b.id = p_booking_id;
  return app.issue_invoice(p_booking_id, 'agent_decision');
end $$;

-- ---------------------------------------------------------------------------
-- Émission automatique au paiement (docs/04-facturation.md)
-- ---------------------------------------------------------------------------

-- Remplace le point d'extension de la migration des paiements : la facture est émise dans la
-- même transaction que le passage à « Payée ». Un échec d'émission annule donc le passage lui-même.
create or replace function app.on_booking_paid(p_booking_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.domain_events (type, aggregate_type, aggregate_id, payload)
  select 'booking.paid', 'booking', b.id,
         jsonb_build_object('reference', b.reference, 'amount_cents', b.amount_cents, 'currency', b.currency)
    from public.bookings b where b.id = p_booking_id;
  perform app.issue_invoice(p_booking_id, 'payment');
end $$;

-- ---------------------------------------------------------------------------
-- Reprise : réservations déjà réglées avant la mise en place de la facturation
-- ---------------------------------------------------------------------------

do $$
declare
  v_id uuid;
begin
  perform app.set_actor('system', null, 'Reprise : réservation réglée avant la mise en place de la facturation');
  for v_id in
    select b.id from public.bookings b
     where b.status in ('paid', 'confirmed')
       and not exists (select 1 from public.invoices i where i.booking_id = b.id)
     order by (select min(p.updated_at) from public.payments p where p.booking_id = b.id and p.status = 'succeeded') nulls last,
              b.created_at
  loop
    perform app.issue_invoice(v_id, 'backfill');
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Privilèges : ces fonctions sont réservées au serveur
-- ---------------------------------------------------------------------------

revoke all on function app.document_content(public.invoices, jsonb) from public, anon, authenticated;
revoke all on function app.document_hash(text, jsonb) from public, anon, authenticated;
revoke all on function app.document_lines(uuid) from public, anon, authenticated;
revoke all on function app.invoice_seller() from public, anon, authenticated;
revoke all on function app.emit_document(public.invoices, jsonb, text) from public, anon, authenticated;
revoke all on function app.booking_invoice_lines(public.bookings) from public, anon, authenticated;
revoke all on function app.booking_bill_to(public.bookings) from public, anon, authenticated;
revoke all on function app.issue_invoice(uuid, text) from public, anon, authenticated;
revoke all on function app.current_invoice(uuid) from public, anon, authenticated;
revoke all on function app.issue_credit_note(uuid, integer, text, uuid, text) from public, anon, authenticated;
revoke all on function app.correct_invoice(uuid, text, text, text) from public, anon, authenticated;
revoke all on function app.verify_invoice_chain(text, integer) from public, anon, authenticated;
revoke all on function app.booking_ledger(uuid) from public, anon, authenticated;
revoke all on function app.begin_refund(uuid, integer, text) from public, anon, authenticated;
revoke all on function app.complete_refund(uuid, text, boolean, text) from public, anon, authenticated;
revoke all on function app.accept_review(uuid, text) from public, anon, authenticated;
revoke all on function app.guard_document_counter() from public, anon, authenticated;
