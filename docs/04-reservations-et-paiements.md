# 4. Réservations et paiements

## 4.1 Statuts d'une réservation

```mermaid
stateDiagram-v2
  [*] --> draft : offre choisie
  [*] --> pending_payment : réservation créée par l'agence (RES-001…)
  draft --> pending_payment : prix vérifié et accepté
  draft --> expired : brouillon abandonné
  draft --> cancelled : le client abandonne
  pending_payment --> paid : paiement réussi, montant conforme
  pending_payment --> payment_failed : tentative refusée
  payment_failed --> paid : nouvelle tentative réussie
  payment_failed --> pending_payment : nouveau paiement créé
  pending_payment --> needs_review : montant ou devise différent
  payment_failed --> needs_review : montant ou devise différent
  pending_payment --> expired : délai de paiement dépassé
  payment_failed --> expired : délai de paiement dépassé
  pending_payment --> cancelled : annulée par l'agence
  paid --> confirmed : billet émis par le fournisseur
  paid --> needs_review : émission refusée ou double encaissement
  needs_review --> paid : écart validé par un agent
  paid --> partially_refunded
  paid --> refunded
  confirmed --> partially_refunded
  confirmed --> refunded
  needs_review --> refunded
  partially_refunded --> refunded
```

| Code | Libellé affiché | Couleur |
|---|---|---|
| `draft` | Brouillon | neutre |
| `pending_payment` | En attente de paiement | attention |
| `payment_failed` | Paiement échoué | erreur |
| `paid` | Payée | succès |
| `confirmed` | Confirmée | succès |
| `needs_review` | À vérifier | erreur, mise en avant |
| `expired` | Expirée | neutre |
| `cancelled` | Annulée | neutre |
| `partially_refunded` | Remboursée en partie | information |
| `refunded` | Remboursée | information |

Un statut est toujours affiché avec une icône et un mot, jamais avec une couleur seule.

**Règle de progression (R-PAY-5).** Les statuts sont ordonnés. Une notification qui demanderait de revenir en arrière est enregistrée avec le résultat `stale` mais ne s'applique pas, par exemple un échec qui arrive après une réussite.

## 4.2 Statuts d'un paiement

```mermaid
stateDiagram-v2
  [*] --> creating : tentative enregistrée
  creating --> open : session Stripe créée
  creating --> canceled : erreur à la création
  open --> failed : carte refusée (la session reste utilisable)
  failed --> open : nouvel essai dans la même session
  open --> processing : paiement asynchrone en cours
  open --> succeeded
  failed --> succeeded
  processing --> succeeded
  processing --> failed
  open --> expired : session expirée (30 min)
  failed --> expired
  succeeded --> partially_refunded
  succeeded --> refunded
  partially_refunded --> refunded
```

## 4.3 Statuts d'une demande de voyage (B2B)

```mermaid
stateDiagram-v2
  [*] --> pending_approval : demande créée
  pending_approval --> approved : manager approuve, prix inchangé
  pending_approval --> price_changed : prix modifié à l'approbation
  price_changed --> pending_approval : l'auteur accepte le nouveau prix
  pending_approval --> rejected : manager refuse (motif obligatoire)
  pending_approval --> cancelled : l'auteur annule
  price_changed --> cancelled
  pending_approval --> expired : offre expirée
  approved --> booked : paiement confirmé
  approved --> expired : non payée à temps
```

Chaque transition écrit une ligne dans `audit_logs`, avec l'auteur, la date, l'ancien statut, le nouveau statut et le motif (R-B2B-4).

## 4.4 Changement de prix (cas des 430 € qui passent à 495 €)

```mermaid
sequenceDiagram
  autonumber
  actor C as Client
  participant App as Serveur
  participant F as Fournisseur
  participant S as Stripe
  C->>App: Étape 3 · Vérification
  App->>F: reprice(offre)
  F-->>App: 495 € (au lieu de 430 €)
  App-->>C: Fenêtre « Le tarif a changé » : 430 € → 495 € (+65 €)<br/>[Accepter 495 €] [Voir d'autres vols] [Abandonner]
  Note over C,App: Voyageurs et contact restent enregistrés dans le brouillon
  C->>App: Accepter 495 €
  App->>App: amount_cents = 49 500 · acceptation historisée
  C->>App: Étape 4 · Payer 495 €
  App->>F: reprice(offre), dernier contrôle
  F-->>App: 495 € inchangé
  App->>S: Session Checkout de 495,00 € (clé d'idempotence)
  S-->>C: Page de paiement Stripe (mode test)
```

**Garanties**
- Un montant que le client n'a pas accepté **ne peut pas être prélevé**, car la session Stripe est créée avec `amount_cents`, et cette valeur ne change que par un choix explicite du client.
- Le contrôle est refait juste avant de créer la session. Si le prix bouge entre l'étape 3 et l'étape 4, la même fenêtre réapparaît.
- Si le prix change **après** le paiement, au moment d'émettre le billet, la règle R-PRIX-4 s'applique : la réservation passe « à vérifier » et elle est remboursée intégralement. Le client n'est jamais débité d'un complément.
- **Démonstration** : le fournisseur de démonstration propose sur Paris → Lisbonne un vol « tarif volatil ».
  - Il affiche 430 €, marge comprise, puis 495 € à la vérification.
  - Son prix fournisseur est recalculé à partir de la marge en vigueur, si bien que ces deux montants restent exacts même quand l'administrateur modifie la marge.

## 4.5 Paiement et notifications

```mermaid
sequenceDiagram
  autonumber
  actor C as Client
  participant App as Serveur
  participant DB as PostgreSQL
  participant S as Stripe
  C->>App: Payer
  App->>DB: begin_payment_attempt(réservation)<br/>verrou · un seul paiement actif
  DB-->>App: tentative n°k (ou session déjà ouverte)
  App->>S: checkout.sessions.create(montant, metadata, idempotency_key)
  S-->>App: session (url, expiration)
  App-->>C: redirection vers Stripe
  C->>S: carte de test
  S-)App: webhook payment_intent.succeeded (signé)
  App->>App: vérification de la signature (corps brut)
  App->>DB: apply_payment_event(événement) en une transaction
  Note over DB: 1. insère l'événement (identifiant unique), doublon → arrêt<br/>2. verrouille la réservation<br/>3. compare montant et devise<br/>4. applique la transition et écrit l'historique<br/>5. émet la facture et l'événement booking.paid
  DB-->>App: résultat (processed, duplicate, orphan, mismatch, stale)
  App-->>S: 200
  C->>App: page de confirmation (même si elle n'est jamais ouverte)
  App->>DB: lecture du statut
  App-->>C: « Paiement reçu » puis « Réservation confirmée »
```

**Sources de vérité**
- Le changement d'état de l'argent suit les événements `payment_intent.*` (`succeeded`, `payment_failed`, `processing`) et `charge.refunded`.
- Les événements `checkout.session.*` servent à rattacher la session au paiement (`completed`) et à gérer son expiration (`expired`).
- Les métadonnées `booking_id` et `booking_reference` sont posées sur la session et sur le PaymentIntent.

## 4.6 Scénarios traités

| # | Scénario | Comportement | Démonstration |
|---|---|---|---|
| 1 | Paiement confirmé | La réservation passe « Payée » (ou « Confirmée » une fois le billet émis), puis la facture est émise et le tableau de bord se met à jour en temps réel | Carte `4242 4242 4242 4242` |
| 2 | Paiement échoué | Le paiement et la réservation passent « Paiement échoué ». La raison donnée par Stripe est affichée. Le client peut réessayer. | Carte `4000 0000 0000 0002`, ou bouton du laboratoire |
| 3 | Notification reçue plusieurs fois | Seule la première est appliquée. Les suivantes sont enregistrées avec le résultat `duplicate` et visibles dans l'historique. | `stripe events resend <evt>`, ou « Rejouer » dans le laboratoire |
| 4 | Montant payé différent de l'attendu | La réservation passe « À vérifier » et l'écart s'affiche (attendu et reçu). Elle n'est pas confirmée et aucune facture n'est émise. L'agent choisit entre valider l'écart et rembourser. | Le laboratoire crée un vrai paiement de test de 700 € sur RES-002, qui attend 780 € |
| 5 | Notification pour une réservation inexistante | La notification est enregistrée avec le résultat `orphan` et apparaît dans « Notifications non rattachées ». Stripe reçoit 200 pour ne pas réessayer à l'infini. | Le laboratoire crée un paiement de test sur `RES-999` |
| 6 | Le client ferme son navigateur avant la confirmation | Le webhook confirme quand même la réservation. La page de retour ne fait que lire le statut. Si la session expire sans paiement, elle passe « Expirée ». | Payer puis fermer l'onglet : la réservation est confirmée dans le back-office |
| 7 | Notification en retard ou dans le désordre | Un statut plus avancé n'est jamais écrasé (`stale`) | Test d'intégration |
| 8 | Deux paiements lancés en même temps | Un index unique ne laisse exister qu'une tentative active. Le second clic réutilise la session ouverte. | Test d'intégration |
| 9 | Notification perdue | « Vérifier auprès de Stripe » interroge Stripe et applique le résultat comme une notification, avec un identifiant de rattrapage unique | Fiche de la réservation |
| 10 | Traitement en échec (base indisponible) | La transaction est annulée et le serveur répond 500, donc Stripe renvoie la notification. Rien n'est appliqué à moitié. | Test d'intégration |

**Laboratoire de paiement.** C'est une page du back-office, disponible seulement avec une clé Stripe de test. Elle déclenche de **vraies opérations Stripe en mode test**, qui produisent de vraies notifications signées. Aucune notification n'y est fabriquée, sauf pour le rejeu du scénario 3, qui renvoie une notification déjà reçue, signée avec le secret du webhook.

## 4.7 Remboursements

1. L'administrateur plateforme demande un remboursement, total ou partiel. La demande part chez Stripe avec une clé d'idempotence.
2. La notification `charge.refunded` met à jour le paiement et la réservation, puis émet un **avoir** du montant remboursé (voir [06-facturation.md](06-facturation.md)).
3. Le cumul des remboursements ne peut jamais dépasser le montant encaissé.
