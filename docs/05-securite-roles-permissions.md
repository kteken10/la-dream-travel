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
| `org.members.manage` : inviter, changer un rôle, fixer un plafond, désactiver | – | – | ✓ | – | ✓ |
| `bookings.read_all` (toutes les réservations de l'agence) | – | – | – | ✓ | ✓ |
| `payments.create_link` | – | – | – | ✓ | ✓ |
| `payments.lab` (mode test uniquement) | – | – | – | ✓ | ✓ |
| `payments.reconcile` (vérifier auprès de Stripe) | – | – | – | ✓ | ✓ |
| `payments.refund` | – | – | – | – | ✓ |
| `bookings.resolve_review` (valider un écart) | – | – | – | ✓ | ✓ |
| `pricing.update` (marge) | – | – | – | – | ✓ |
| `organizations.create` | – | – | – | – | ✓ |
| `invoices.read` | ses factures | entreprise | entreprise | toutes | toutes |

Cette matrice est écrite **une seule fois**, dans `src/modules/access/permissions.ts`. Le même code sert aux contrôles du serveur et à l'affichage.

## 5.3 Quatre niveaux d'application

| Niveau | Rôle | Ce qui se passe s'il manque |
|---|---|---|
| 1. Interface | Masque ce que l'utilisateur ne peut pas faire, par confort | Rien de grave : les niveaux suivants refusent l'action. |
| 2. Serveur : actions et routes | `requireUser()`, puis `authorize(acteur, permission, ressource)` avant chaque cas d'usage, pour refuser tôt avec un message clair | Les niveaux 3 et 4 refusent quand même. |
| 3. Fonctions SQL des écritures sensibles | Les écritures B2B passent par des fonctions SQL : `create_travel_request`, `decide_travel_request`, `invite_member`, `update_member_role`. Chacune revérifie l'appartenance, le rôle, l'auteur et le plafond à partir de `auth.uid()`. | La base refuse l'écriture, même si le code applicatif a un défaut. |
| 4. RLS (Row Level Security) | Les lectures se font avec la session de l'utilisateur. Les politiques limitent chaque table à son entreprise ou à ses propres lignes. Aucune politique d'écriture directe n'existe pour les utilisateurs. | La base ne renvoie aucune ligne d'une autre entreprise. |

**Politiques RLS principales**, exprimées avec les fonctions `app.is_platform_staff()`, `app.current_org_id()` et `app.current_org_role()` :
- `travel_requests`, `bookings` (B2B) et `invoices` (B2B) : lisibles par le personnel de l'agence, ou si `org_id = app.current_org_id()` **et** que l'utilisateur est manager ou administrateur, ou s'il est l'auteur de la ligne.
- `memberships` et `invitations` : lisibles dans sa propre entreprise. Les modifications passent uniquement par les fonctions SQL.
- `payments`, `payment_events`, `refunds`, `pricing_settings`, `flight_offers` et `domain_events` : personnel de l'agence uniquement. Le serveur y accède avec la clé de service pour les traitements système.
- `audit_logs` : le personnel de l'agence voit tout ; un administrateur d'entreprise voit les lignes de son entreprise.

**La clé de service** (qui contourne la RLS) n'est utilisée que dans quatre modules serveur, tous marqués `server-only` :

- le traitement des notifications de paiement ;
- le parcours invité ;
- l'émission des factures ;
- les données de démonstration.

Ils sont listés dans le README.

## 5.4 Preuve de l'isolation entre entreprises

Ces tests d'intégration s'exécutent sur un vrai PostgreSQL, avec les politiques RLS actives :

| Test | Attendu |
|---|---|
| Un manager d'*Atelier Horizon* lit les demandes de *Nordlys Conseil* | 0 ligne |
| Un manager d'*Atelier Horizon* approuve une demande de *Nordlys Conseil* (appel direct de la fonction SQL) | Erreur `forbidden` |
| Un collaborateur approuve une demande | Erreur `forbidden` |
| Un manager approuve sa propre demande | Erreur `forbidden` |
| Un manager approuve une demande au-delà de son plafond | Erreur `approval_limit_exceeded` |
| Un collaborateur lit les demandes d'un collègue | 0 ligne |
| Un utilisateur d'entreprise modifie directement `bookings.status` | Refusé (aucune politique d'écriture) |
| Un membre ouvre l'URL d'une demande d'une autre entreprise (test de bout en bout) | Page 404, sans aucune fuite d'information |

## 5.5 Authentification et sessions

- **Comptes** : Supabase Auth (email et mot de passe). La session est portée par des cookies `httpOnly`, rafraîchis par `proxy.ts` (Next.js 16).
- **Espaces protégés** : `/admin` et `/entreprise` vérifient la session **et** le rôle côté serveur, dans les layouts et dans chaque action.
- **Voyageur invité** :
  - « Retrouver ma réservation » demande la référence et l'email ;
  - si la paire est valide, un cookie signé, `httpOnly`, est posé pour 24 h et limité à cette seule réservation ;
  - les tentatives sont limitées, et le message d'erreur est identique que la référence existe ou non.
- **Invitations** :
  - le lien contient un jeton aléatoire de 32 octets ;
  - seule son empreinte SHA-256 est stockée ;
  - il expire au bout de 7 jours et ne sert qu'une fois.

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
