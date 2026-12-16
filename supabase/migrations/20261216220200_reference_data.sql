-- Paramètres indispensables au fonctionnement : marge commerciale par défaut (5 % + 9 € par voyageur).
-- Modifiable ensuite par l'administrateur plateforme.
insert into public.pricing_settings (id, margin_bp, margin_fixed_per_pax_cents)
values (1, 500, 900)
on conflict (id) do nothing;
