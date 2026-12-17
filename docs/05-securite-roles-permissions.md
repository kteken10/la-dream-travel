# 5. Sécurité, rôles et permissions

## 5.1 Rôles

Deux familles de rôles coexistent :

- **les rôles de l'agence**, `profiles.platform_role`, qui valent `agent` ou `platform_admin` ;
- **les rôles en entreprise**, `memberships.role`, qui valent `org_admin`, `manager` ou `collaborator`.

Un voyageur invité n'a pas de compte. Il accède à sa réservation avec sa référence et son email (§5.5).

## 5.2 Matrice des permissions

| Permission | Coll. | Manager | Admin entreprise | Agent | Admin plateforme |
|---|:-:|:-:|:-:|:-:|:-:|
| Rechercher des vols | ✓ | ✓ | ✓ | ✓ | ✓ |
| `travel_request.create` (pour soi) | ✓ | ✓ | ✓ | – | – |
| `travel_request.read`, ses propres demandes | ✓ | ✓ | ✓ | – | – |
| `travel_request.read`, toutes celles de l'entreprise | – | ✓ | ✓ | – | ✓ (support) |
| `travel_request.cancel`, sa propre demande en attente | ✓ | ✓ | ✓ | – | – |
| `travel_request.decide` : même entreprise, pas sa propre demande, dans la limite du plafond | – | ✓ | ✓ | – | – |
| `org.pay`, payer une demande approuvée | – | ✓ | ✓ | – | – |
| `org.spending.read` | – | ✓ | ✓ | – | ✓ |
| `org.members.manage` : changer un rôle, fixer un plafond, désactiver (inviter : non réalisé, §5.5) | – | – | ✓ | – | ✓ |
| `bookings.read_all` (toutes les réservations de l'agence) | – | – | – | ✓ | ✓ |
| `payments.create_link` | – | – | – | ✓ | ✓ |
| `payments.lab` (mode test uniquement) | – | – | – | ✓ | ✓ |
| `payments.reconcile` (vérifier auprès de Stripe) | – | – | – | ✓ | ✓ |
| `payments.refund` | – | – | – | – | ✓ |
| `bookings.resolve_review` (valider un écart) | – | – | – | ✓ | ✓ |
| `pricing.update` (marge) | – | – | – | – | ✓ |
| `organizations.create` | – | – | – | – | ✓ |
| `invoices.read` | – | entreprise | entreprise | toutes | toutes |

Cette matrice est écrite **une seule fois**, dans `src/modules/access/permissions.ts`. Le même code sert aux contrôles du serveur et à l'affichage.

## 5.3 Quatre niveaux d'application

| Niveau | Rôle | Ce qui se passe s'il manque |
|---|---|---|
| 1. Interface | Masque ce que l'utilisateur ne peut pas faire, par confort | Rien de grave : les niveaux suivants refusent l'action. |
| 2. Serveur : actions et routes | `requireUser()`, puis `authorize(acteur, permission, ressource)` avant chaque cas d'usage, pour refuser tôt avec un message clair | Les niveaux 3 et 4 refusent quand même. |
| 3. Fonctions SQL des écritures sensibles | Les écritures B2B passent par des fonctions SQL (`supabase/migrations/20261217150000_b2b.sql`) : `create_travel_request`, `decide_travel_request`, `accept_travel_request_price`, `cancel_travel_request`, `book_travel_request`, `update_membership`. Chacune revérifie l'appartenance, le rôle, l'auteur, le statut et le plafond à partir de `auth.uid()`. | La base refuse l'écriture, même si le code applicatif a un défaut. |
| 4. RLS (Row Level Security) | Les lectures se font avec la session de l'utilisateur. Les politiques limitent chaque table à son entreprise ou à ses propres lignes. Aucune politique d'écriture directe n'existe pour les utilisateurs. | La base ne renvoie aucune ligne d'une autre entreprise. |

**Politiques RLS principales**, exprimées avec les fonctions `app.is_platform_staff()`, `app.current_org_id()` et `app.current_org_role()` :
- `travel_requests`, `bookings` (B2B) et `invoices` (B2B) : lisibles par le personnel de l'agence, ou si `org_id = app.current_org_id()` **et** que l'utilisateur est manager ou administrateur, ou s'il est l'auteur de la ligne.
- `memberships` et `invitations` : lisibles dans sa propre entreprise. Les modifications passent uniquement par les fonctions SQL.
- `payments`, `payment_events`, `refunds`, `pricing_settings`, `flight_offers` et `domain_events` : personnel de l'agence uniquement. Le serveur y accède avec la clé de service pour les traitements système.
- `audit_logs` : le personnel de l'agence voit tout ; un administrateur d'entreprise voit les lignes de son entreprise.

**L'accès système** (propriétaire de la base, qui contourne la RLS, via `withSystem`) n'est utilisé que dans des modules serveur marqués `server-only` :

- le traitement des notifications de paiement et des remboursements ;
- le parcours invité ;
- l'émission des factures et la vérification de leur chaîne ;
- l'espace entreprise, pour deux lectures seulement : l'offre de vol choisie (table réservée à l'agence) et la réservation créée par `book_travel_request`, **après** que la fonction SQL a vérifié les droits sous l'identité de l'utilisateur ;
- les données de démonstration.

Ils sont listés dans le README.

## 5.4 Preuve de l'isolation entre entreprises

`tests/integration/b2b.test.ts` (18 tests) s'exécute sur un vrai PostgreSQL : chaque lecture passe sous le rôle `authenticated` avec la session de l'utilisateur, la RLS est donc active ; chaque écriture passe par les fonctions SQL de l'application.

| Test | Attendu |
|---|---|
| Un manager d'*Atelier Horizon* lit les demandes de *Nordlys Conseil* | 0 ligne |
| Il approuve une demande de *Nordlys Conseil* (appel direct de la fonction SQL) | Erreur `forbidden` |
| Il lit les réservations, factures, journal et membres de *Nordlys Conseil* | 0 ligne pour chaque table |
| Un collaborateur approuve une demande | Erreur `forbidden` |
| Un manager approuve sa propre demande | Erreur `forbidden` |
| Un manager approuve une demande au-delà de son plafond | Erreur `approval_limit_exceeded` |
| Un collaborateur lit les demandes d'un collègue | 0 ligne |
| Un utilisateur d'entreprise écrit directement dans `travel_requests` ou `bookings` | Refusé (aucune politique d'écriture) |
| Un collaborateur lit la facture de son propre voyage | 0 ligne (réservé aux managers) |
| Un membre désactivé relit les données de son entreprise | 0 ligne |
| Un administrateur change son propre rôle ou désactive son accès | Refusé |
| Un membre ouvre l'adresse d'une demande ou d'une facture d'une autre entreprise | Page « introuvable », identique à celle d'une adresse inexistante (vérifié dans le navigateur) |

Les autres tests du fichier suivent le cycle complet : refus motivé, prix modifié à l'approbation puis accepté par le demandeur, offre expirée, annulation, paiement par l'entreprise et facture émise à son nom.

Note : la page « introuvable » d'une ressource lue après le début du rendu en streaming répond avec le code HTTP 200 (comportement de Next.js) et une balise `noindex`. Son contenu ne révèle rien : même message que pour une adresse inexistante.

## 5.5 Authentification et sessions

- **Comptes** (agence et entreprises) : email et mot de passe. Les mots de passe restent dans `auth.users`, au format bcrypt de Supabase Auth, vérifiés par `app.verify_password` (même durée de calcul pour un email inconnu).
- **Sessions** (écart assumé par rapport au plan initial, qui prévoyait les cookies de Supabase Auth) : jeton aléatoire de 256 bits dans un cookie `httpOnly`, `SameSite=Lax`, préfixé `__Host-` en production, valable 12 h ; la base n'en garde que l'empreinte SHA-256 (`app.sessions`). Raison : le même code fonctionne sur Supabase et sur le PostgreSQL local des tests, et la RLS reçoit l'identité par `request.jwt.claims`, exactement comme avec Supabase.
- **Limitation des essais** : 20 connexions par adresse IP et 8 par compte sur 10 minutes. Le compteur est en mémoire du processus : suffisant pour une instance, à remplacer par un compteur partagé (table ou Redis) sur plusieurs instances.
- **Espaces protégés** : `/admin` et `/entreprise` vérifient la session **et** le rôle côté serveur, dans chaque page et chaque action ; `proxy.ts` ne fait que rediriger vers la connexion.
- **Voyageur invité** :
  - « Retrouver ma réservation » demande la référence et l'email ;
  - si la paire est valide, un cookie signé, `httpOnly`, est posé pour 24 h et limité à cette seule réservation ;
  - les tentatives sont limitées, et le message d'erreur est identique que la référence existe ou non.
- **Invitations : non réalisées.** Les membres de démonstration sont créés par `npm run db:seed`. Conception prévue : lien contenant un jeton aléatoire de 32 octets, seule son empreinte SHA-256 stockée dans `invitations`, valable 7 jours, à usage unique, accepté par une fonction SQL qui crée l'appartenance.

## 5.6 Secrets et configuration

- `.env.example` ne contient que des noms de variables. Les valeurs ne sont jamais versionnées.
- Les secrets (clé de service Supabase, clé secrète Stripe, secret du webhook, jeton Duffel) ne sont lus que dans des modules `server-only`. Seules l'URL Supabase et sa clé publique sont exposées au navigateur.
- Au démarrage, la configuration est validée. L'application **refuse** une clé `sk_live_` ou `rk_live_`, un jeton `duffel_live_`, ou un secret manquant.
- Les journaux ne contiennent ni secrets, ni données de carte (aucune ne transite par l'application), ni contenu complet des notifications. Seuls l'identifiant, le type et le résultat de chaque notification sont journalisés.

## 5.7 Autres mesures

| Menace | Mesure |
|---|---|
| Fausse notification de paiement | Signature Stripe vérifiée sur le corps brut, avec une tolérance de 5 minutes. Signature invalide : erreur 400 et événement de sécurité journalisé. |
| Rejeu d'une notification | Identifiant d'événement unique (R-PAY-2) |
| Prix modifié par le navigateur | Le prix n'est jamais lu depuis la requête (R-PRIX-2) |
| Entrées malveillantes | Validation Zod de chaque entrée. Requêtes SQL paramétrées. Échappement de React. |
| Accès direct par identifiant (IDOR) | RLS, plus un contrôle de ressource dans `authorize()`. Un objet non autorisé renvoie 404. |
| Attaque CSRF sur les actions | Les actions serveur de Next.js vérifient l'origine. Cookies `SameSite=Lax`. |
| Clickjacking, contenu mixte | En-têtes `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` et une politique de sécurité du contenu adaptée à Stripe |
| Énumération de réservations | Limitation des tentatives et réponse identique dans tous les cas (§5.5) |
| Données personnelles | Le strict nécessaire : identité des voyageurs et contact. Aucune pièce d'identité n'est stockée. |
