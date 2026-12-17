-- Référence lisible d'une demande de voyage (« DV-0042 »), comme RES-xxx pour les réservations :
-- c'est elle qu'on se dit au téléphone et qu'on lit dans l'historique.
create sequence public.travel_request_reference_seq;

create function app.next_request_reference() returns text
language sql volatile set search_path = '' as $$
  select 'DV-' || lpad(n::text, greatest(4, length(n::text)), '0')
  from (select nextval('public.travel_request_reference_seq') as n) s
$$;

alter table public.travel_requests add column reference text unique;
update public.travel_requests set reference = app.next_request_reference()
 where reference is null and id in (select id from public.travel_requests order by created_at);
alter table public.travel_requests
  alter column reference set default app.next_request_reference(),
  alter column reference set not null;

