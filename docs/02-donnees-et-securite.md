# 2. Données et sécurité

## Modèle

Montants en centimes entiers (`integer`), devise `EUR`, dates en `timestamptz`. Le schéma est dans `supabase/migrations/20261216220000_schema.sql`, complété par les migrations suivantes.

| Domaine | Tables |
|---|---|
| Comptes | `profiles` (rôle agence), `organizations`, `memberships` (rôle et plafond en entreprise), `invitations` (prévue, non utilisée), `app.sessions` |
| Vols | `flight_searches`, `flight_offers` (prix fournisseur, marge, total, expiration), `pricing_settings` (marge) |
| Réservations | `bookings` (statut, montant accepté, copie de l'offre), `passengers`, `travel_requests` (B2B) |
| Paiements | `payments` (une ligne par tentative), `payment_events` (journal des notifications), `refunds` |
| Facturation | `document_counters`, `invoices`, `invoice_lines` |
| Traçabilité | `audit_logs` (historique des statuts), `domain_events` (événements sortants) |

```mermaid
erDiagram
  organizations ||--o{ memberships : ""
  profiles ||--o| memberships : ""
  organizations ||--o{ travel_requests : ""
  travel_requests |o--o| bookings : ""
  flight_offers |o--o{ bookings : ""
  bookings ||--|{ passengers : ""
  bookings ||--o{ payments : ""
  payments ||--o{ refunds : ""
  bookings |o--o{ payment_events : ""
  bookings ||--o{ invoices : ""
  invoices ||--|{ invoice_lines : ""
  invoices |o--o{ invoices : "avoir"
```

## Contraintes qui portent une règle

| Contrainte | Règle |
|---|---|
| `payment_events (provider, provider_event_id)` unique | Une notification n'est appliquée qu'une fois |
| Index unique partiel sur `payments (booking_id)` pour les statuts actifs | Une seule tentative de paiement en cours par réservation |
| `payments.payment_intent_id`, `refunds.provider_refund_id` uniques | Un encaissement ou un remboursement n'est jamais compté deux fois |
| `check` sur les statuts, montant `> 0`, devise `EUR` | Aucun état ni montant incohérent |
| `memberships.user_id` unique | Un utilisateur appartient à une seule entreprise |
| `travel_requests.booking_id` unique | Une demande donne au plus une réservation |
| `invoices (series, year, number)` unique, une facture par réservation | Numérotation sans doublon |
| Déclencheurs `BEFORE UPDATE OR DELETE` et `BEFORE TRUNCATE` sur `invoices`, `invoice_lines`, `audit_logs` | Documents et historique non modifiables |

## Rôles et permissions

| | Collaborateur | Manager | Admin entreprise | Agent | Admin plateforme |
|---|:-:|:-:|:-:|:-:|:-:|
| Créer, suivre et annuler ses demandes | ✓ | ✓ | ✓ | – | – |
| Voir toutes les demandes de l'entreprise | – | ✓ | ✓ | lecture | lecture |
| Approuver ou refuser (pas sa demande, dans son plafond) | – | ✓ | ✓ | – | – |
| Payer une demande approuvée | – | ✓ | ✓ | – | – |
| Dépenses et factures de l'entreprise | – | ✓ | ✓ | – | ✓ |
| Gérer les membres (rôle, plafond, activation) | – | – | ✓ | – | ✓ |
| Réservations de l'agence, liens de paiement, laboratoire | – | – | – | ✓ | ✓ |
| Valider un écart de paiement, vérifier la chaîne des factures | – | – | – | ✓ | ✓ |
| Rembourser, corriger une facture, régler la marge | – | – | – | – | ✓ |

« Lecture » : la RLS l'autorise au personnel de l'agence (support), sans écran dédié. La matrice est écrite une fois, dans `src/modules/access/permissions.ts`. Elle sert au serveur (refus) et à l'interface (masquage).

## Quatre niveaux de contrôle

1. **Interface** : masque ce qui serait refusé. Confort uniquement.
2. **Serveur** : chaque page et chaque action de `/admin` et `/entreprise` relit la session et le rôle. `proxy.ts` ne fait que rediriger vers la connexion.
3. **Fonctions SQL** : les écritures B2B passent par `app.create_travel_request`, `decide_travel_request`, `accept_travel_request_price`, `cancel_travel_request`, `book_travel_request` et `update_membership`. Chacune revérifie entreprise, rôle, auteur, statut et plafond à partir de `auth.uid()`.
4. **RLS** : activée sur toutes les tables publiques. Les utilisateurs n'ont que des politiques de lecture, limitées à leur entreprise (ou à leurs propres demandes pour un collaborateur). Aucune politique d'écriture : `anon` et `authenticated` n'ont aucun droit direct.

Les traitements de confiance (webhook, parcours invité, facturation, données de démonstration) passent par `withSystem`, avec le rôle propriétaire. Dans l'espace entreprise, il ne sert qu'à relire l'offre choisie et la réservation créée, après que la fonction SQL a vérifié les droits.

**Preuve.** `tests/integration/b2b.test.ts` (18 tests, PostgreSQL réel, rôle `authenticated`) : un manager d'Atelier Horizon ne lit aucune ligne de Nordlys Conseil (demandes, réservations, factures, historique, membres) et ne peut pas décider pour elle ; un collaborateur ne peut ni approuver ni lire les demandes d'un collègue ; un manager ne peut pas approuver sa propre demande ni dépasser son plafond ; un membre désactivé ne lit plus rien ; une écriture directe dans les tables est refusée. Dans le navigateur, l'adresse d'une ressource d'une autre entreprise affiche la même page « introuvable » qu'une adresse inexistante.

## Sessions

- Les comptes vivent dans `auth.users` (mot de passe bcrypt) ; `app.verify_password` les vérifie en temps constant, email inconnu compris.
- La session est un jeton aléatoire de 256 bits dans un cookie `httpOnly`, `SameSite=Lax`, préfixé `__Host-` en production, valable 12 h. La base n'en garde que l'empreinte SHA-256 : une session se révoque en supprimant sa ligne.
- La RLS reçoit l'identité par `request.jwt.claims`, comme avec Supabase Auth. Le même code tourne donc sur Supabase et sur le PostgreSQL local des tests.
- Connexion limitée à 20 essais par IP et 8 par compte sur 10 minutes (compteur en mémoire de l'instance).

## Voyageur invité

Pas de compte. Le navigateur qui crée une réservation reçoit un cookie signé (HMAC, `httpOnly`, 24 h) listant ses réservations. Plus tard, *Ma réservation* demande la référence et l'email : même message d'erreur que la référence existe ou non, 8 essais par IP sur 10 minutes.

## Autres mesures

- Clés Stripe et Duffel live refusées au démarrage ; aucun secret dans le dépôt.
- Notification Stripe sans signature valide : 400, rien n'est enregistré.
- Le prix n'est jamais lu depuis la requête.
- Requêtes SQL paramétrées, entrées validées par Zod.
- En-têtes HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. Pas encore de Content-Security-Policy.
- Aucune pièce d'identité ni donnée de carte n'est stockée.
