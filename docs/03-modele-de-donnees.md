# 3. Modèle de données

Les montants sont stockés en **centimes entiers** (`integer`), avec une devise `char(3)` qui vaut toujours `EUR`. Les dates sont en `timestamptz`. Les identifiants sont des `uuid`, sauf ceux des journaux, qui sont des `bigint` générés.

## 3.1 Modèle conceptuel

```mermaid
erDiagram
  UTILISATEUR ||--o| ADHESION : "possède (0 ou 1)"
  ENTREPRISE ||--o{ ADHESION : "compte"
  ENTREPRISE ||--o{ INVITATION : "émet"
  ENTREPRISE ||--o{ DEMANDE_DE_VOYAGE : "reçoit"
  UTILISATEUR ||--o{ DEMANDE_DE_VOYAGE : "formule"
  UTILISATEUR |o--o{ DEMANDE_DE_VOYAGE : "décide"
  DEMANDE_DE_VOYAGE |o--o| RESERVATION : "aboutit à"
  ENTREPRISE |o--o{ RESERVATION : "est titulaire de"
  RECHERCHE ||--o{ OFFRE : "produit"
  OFFRE |o--o{ RESERVATION : "est réservée par"
  RESERVATION ||--|{ VOYAGEUR : "transporte"
  RESERVATION ||--o{ PAIEMENT : "est réglée par"
  PAIEMENT ||--o{ REMBOURSEMENT : "donne lieu à"
  RESERVATION |o--o{ NOTIFICATION_DE_PAIEMENT : "est concernée par"
  RESERVATION ||--o{ FACTURE : "est facturée par"
  FACTURE ||--|{ LIGNE_DE_FACTURE : "détaille"
  FACTURE |o--o{ FACTURE : "est corrigée par (avoir)"
  COMPTEUR ||--o{ FACTURE : "numérote"
```

## 3.2 Schéma relationnel

```mermaid
erDiagram
  profiles {
    uuid id PK "= auth.users.id"
    text full_name
    text email
    text platform_role "null | agent | platform_admin"
  }
  organizations {
    uuid id PK
    text name
    text slug UK
  }
  memberships {
    uuid id PK
    uuid org_id FK
    uuid user_id FK,UK "une seule entreprise"
    text role "org_admin | manager | collaborator"
    int approval_limit_cents "null = sans plafond"
    bool active
  }
  invitations {
    uuid id PK
    uuid org_id FK
    text email
    text role
    text token_hash UK
    timestamptz expires_at
    timestamptz accepted_at
  }
  flight_searches {
    uuid id PK
    jsonb query
    jsonb provider_statuses
    timestamptz expires_at
  }
  flight_offers {
    uuid id PK
    uuid search_id FK
    text provider "duffel | demo"
    text provider_offer_id
    jsonb itinerary
    int provider_amount_cents
    int margin_cents
    int total_cents
    timestamptz expires_at
  }
  pricing_settings {
    int id PK "ligne unique"
    int margin_bp "points de base"
    int margin_fixed_per_pax_cents
  }
  bookings {
    uuid id PK
    text reference UK "RES-001"
    text channel "b2c | b2b | agency"
    uuid org_id FK "null hors B2B"
    uuid created_by FK
    text customer_name
    text customer_email
    text status
    int amount_cents "montant attendu (accepté)"
    uuid offer_id FK
    jsonb offer_snapshot
    text provider_order_id
    text provider_booking_reference
    timestamptz expires_at
  }
  passengers {
    uuid id PK
    uuid booking_id FK
    text type "adult | child | infant"
    text title
    text given_name
    text family_name
    date born_on
  }
  travel_requests {
    uuid id PK
    uuid org_id FK
    uuid requester_id FK
    uuid offer_id FK
    jsonb offer_snapshot
    int total_cents
    text justification
    text status
    uuid decided_by FK
    text decision_comment
    uuid booking_id FK,UK
  }
  payments {
    uuid id PK
    uuid booking_id FK
    text provider "stripe"
    text checkout_session_id UK
    text payment_intent_id UK
    int amount_cents
    text status
    text idempotency_key UK
  }
  payment_events {
    bigint id PK
    text provider
    text provider_event_id UK "dédoublonnage"
    text type
    uuid booking_id FK "null si orpheline"
    text outcome "processed | duplicate | orphan | mismatch | stale | failed"
    jsonb payload
  }
  refunds {
    uuid id PK
    uuid payment_id FK
    text provider_refund_id UK
    int amount_cents
    text status
  }
  document_counters {
    text series PK "F | AV"
    int year PK
    int last_number
  }
  invoices {
    uuid id PK
    text kind "invoice | credit_note"
    text series
    int year
    int number
    text display_number UK "F-2026-000001"
    uuid booking_id FK
    uuid org_id FK
    uuid corrects_invoice_id FK "avoir → facture"
    jsonb seller
    jsonb bill_to
    int total_cents
    text prev_hash
    text hash
    timestamptz issued_at
  }
  invoice_lines {
    uuid id PK
    uuid invoice_id FK
    int position
    text label
    int quantity
    int unit_amount_cents
    int total_cents
  }
  audit_logs {
    bigint id PK
    timestamptz occurred_at
    uuid org_id FK
    text actor_type "user | system | provider"
    uuid actor_id
    text action
    text entity_type
    uuid entity_id
    text from_status
    text to_status
    text severity "info | warning | error"
    jsonb data
  }
  domain_events {
    bigint id PK
    text type "booking.paid, invoice.issued..."
    jsonb payload
    timestamptz published_at
  }

  profiles ||--o| memberships : ""
  organizations ||--o{ memberships : ""
  organizations ||--o{ invitations : ""
  flight_searches ||--o{ flight_offers : ""
  flight_offers |o--o{ bookings : ""
  organizations |o--o{ bookings : ""
  bookings ||--|{ passengers : ""
  organizations ||--o{ travel_requests : ""
  profiles ||--o{ travel_requests : ""
  travel_requests |o--o| bookings : ""
  bookings ||--o{ payments : ""
  payments ||--o{ refunds : ""
  bookings |o--o{ payment_events : ""
  bookings ||--o{ invoices : ""
  invoices ||--|{ invoice_lines : ""
  invoices |o--o{ invoices : ""
```

## 3.3 Contraintes qui portent des règles métier

| Contrainte | Règle protégée |
|---|---|
| `payment_events.provider_event_id` unique | Une notification n'est traitée qu'une fois (R-PAY-2) |
| Index unique partiel `payments(booking_id) where status in ('creating','open','processing')` | Un seul paiement actif par réservation (R-PAY-4) |
| `payments.payment_intent_id` et `refunds.provider_refund_id` uniques | Un encaissement ou un remboursement n'est jamais compté deux fois |
| `bookings.status` contrôlé (`check`) et transitions validées par `apply_payment_event` et la machine à états | Aucun statut incohérent (R-PAY-5) |
| `bookings.amount_cents > 0` et `bookings.currency = 'EUR'` | Montant attendu explicite, comparé à chaque encaissement (R-PAY-3) |
| `memberships.user_id` unique | Un utilisateur appartient à une seule entreprise (R-B2B-1) |
| `travel_requests.booking_id` unique | Une demande donne au plus une réservation |
| `invoices(series, year, number)` unique et `document_counters` verrouillé | Numérotation continue, sans doublon ni trou (R-FACT-1) |
| Index unique partiel `invoices(booking_id) where kind = 'invoice'` | Une seule facture par réservation |
| Déclencheurs `BEFORE UPDATE OR DELETE` sur `invoices`, `invoice_lines` et `audit_logs` | Factures et journal non modifiables (R-FACT-2) |
| `check (kind = 'credit_note') = (corrects_invoice_id is not null)` | Tout avoir corrige une facture identifiée (R-FACT-3) |

## 3.4 Statuts

| Objet | Valeurs |
|---|---|
| `bookings.status` | `draft`, `pending_payment`, `payment_failed`, `paid`, `confirmed`, `needs_review`, `expired`, `cancelled`, `partially_refunded`, `refunded` |
| `payments.status` | `creating`, `open`, `failed`, `processing`, `succeeded`, `expired`, `canceled`, `partially_refunded`, `refunded` |
| `travel_requests.status` | `pending_approval`, `price_changed`, `approved`, `booked`, `rejected`, `cancelled`, `expired` |

Les machines à états et les libellés affichés sont décrits dans [04-reservations-et-paiements.md](04-reservations-et-paiements.md).

## 3.5 Données de démonstration

- **Réservations du test** : `RES-001` (Client A, 450 €), `RES-002` (Client B, 780 €) et `RES-003` (Client C, 320 €), toutes au statut `pending_payment`, affiché « En attente ».
- **Comptes de démonstration**, sans aucune donnée réelle :
  - un administrateur plateforme et un agent ;
  - deux entreprises, *Atelier Horizon* et *Nordlys Conseil*, chacune avec un administrateur, un manager (avec plafond) et deux collaborateurs.
- **Historique** : quelques demandes à différents statuts et des réservations payées, pour alimenter les tableaux de bord et les factures.
