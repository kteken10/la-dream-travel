-- Montants écrits par la base (motifs d'écart, historique, libellés d'avoir) au format de l'interface :
-- « 1 250,00 € » plutôt que « 1250,00 EUR ». Signature et privilèges inchangés (create or replace).
create or replace function app.format_amount(p_cents integer, p_currency text) returns text
language sql immutable set search_path = '' as $$
  select case when p_cents is null then '?'
              else replace(replace(replace(to_char(p_cents / 100.0, 'FM999,999,990.00'), ',', ' '), '.', ','), ' ', chr(160))
                   || chr(160) || case upper(coalesce(p_currency, '')) when 'EUR' then '€' when '' then '' else upper(p_currency) end
         end
$$;
