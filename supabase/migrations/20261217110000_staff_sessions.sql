-- Connexion des comptes (agence, entreprises) : sessions serveur.
--
-- Choix (docs/05-securite-roles-permissions.md, §5.5) : les mots de passe restent dans auth.users, au format
-- bcrypt de Supabase Auth ; la session est un jeton aléatoire de 256 bits dont seule l'empreinte SHA-256
-- est stockée. Le même code fonctionne sur Supabase et sur le PostgreSQL local des tests.

create table app.sessions (
  token_hash bytea primary key check (length(token_hash) = 32),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text check (length(user_agent) <= 300)
);
create index sessions_user_idx on app.sessions (user_id);
create index sessions_expires_idx on app.sessions (expires_at);

-- Aucun accès pour les rôles exposés par l'API : seul le serveur lit et écrit les sessions.
alter table app.sessions enable row level security;
revoke all on app.sessions from public, anon, authenticated;

-- Vérifie un couple email / mot de passe. Renvoie l'identifiant du compte, ou null.
-- Un email inconnu coûte un calcul bcrypt comme un email connu : la durée de la réponse
-- ne révèle pas quels comptes existent.
create function app.verify_password(p_email text, p_password text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id   uuid;
  v_hash text;
begin
  select u.id, u.encrypted_password into v_id, v_hash
    from auth.users u
   where lower(u.email) = lower(trim(p_email));

  if v_id is null or v_hash is null or v_hash = '' then
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10));
    return null;
  end if;
  if v_hash = extensions.crypt(p_password, v_hash) then
    return v_id;
  end if;
  return null;
end;
$$;
revoke all on function app.verify_password(text, text) from public, anon, authenticated;
