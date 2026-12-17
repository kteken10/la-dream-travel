# 3. Réservations et paiements

## Règles métier

Les identifiants sont repris dans le code et les tests.

**Prix et fournisseurs**
- **R-PRIX-1** : prix affiché = prix fournisseur + marge (pourcentage et montant fixe par voyageur, réglés par l'administrateur plateforme). Montants en centimes.
- **R-PRIX-2** : le prix ne vient jamais du navigateur ; le serveur relit l'offre enregistrée à la recherche.
- **R-PRIX-3** : le prix est revérifié auprès du fournisseur à l'étape Vérification, puis juste avant de créer le paiement. Une hausse bloque le parcours jusqu'à un choix explicite ; une baisse est appliquée et signalée. Le paiement est toujours créé au montant accepté.
- **R-PRIX-4** : si la compagnie refuse d'émettre le billet au prix payé, la réservation passe « À vérifier » pour remboursement. Jamais de prélèvement complémentaire.
- **R-FOURN-1** : fournisseurs interrogés en parallèle avec un délai maximal ; un échec n'empêche pas d'afficher les autres.
- **R-FOURN-2** : offres identiques (mêmes vols, mêmes horaires) fusionnées, la moins chère gardée.
- **R-FOURN-3** : les vols simulés sont nommés comme tels (« Azur Démo », etc.).

**Réservation**
- **R-RES-1** : 5 étapes, brouillon enregistré côté serveur, expiré après 2 h d'abandon.
- **R-RES-2** : référence unique et lisible (`RES-001`).
- **R-RES-3** : noms de 1 à 20 lettres latines, âge cohérent avec le type (adulte 12 ans et plus, enfant 2 à 11, bébé moins de 2), pas plus de bébés que d'adultes, 9 voyageurs au plus.

**Paiement**
- **R-PAY-1** : seule une notification signée confirme un paiement ; la page de retour ne prouve rien.
- **R-PAY-2** : une notification est appliquée une seule fois (identifiant unique).
- **R-PAY-3** : montant ou devise différents de l'attendu : « À vérifier », jamais de confirmation automatique.
- **R-PAY-4** : une seule tentative active par réservation ; un second encaissement passe « À vérifier ».
- **R-PAY-5** : une notification en retard ne fait jamais reculer un statut.
- **R-PAY-6** : une notification sans réservation est conservée et signalée.

**Entreprise**
- **R-B2B-1** : un utilisateur appartient à une seule entreprise et ne voit rien des autres (RLS).
- **R-B2B-2** : une demande est décidée par un manager ou l'administrateur de la même entreprise, jamais par son auteur, dans la limite du plafond.
- **R-B2B-3** : le prix est revérifié à l'approbation ; s'il a changé, la demande passe « Prix modifié ».
- **R-B2B-4** : chaque changement de statut est historisé (qui, quand, avant, après, motif).

## Statuts d'une réservation

```mermaid
stateDiagram-v2
  [*] --> draft : offre choisie
  [*] --> pending_payment : créée par l'agence (RES-001…)
  draft --> pending_payment : prix vérifié et accepté
  draft --> expired
  draft --> cancelled
  pending_payment --> paid : paiement conforme
  pending_payment --> payment_failed
  payment_failed --> paid : nouvel essai réussi
  pending_payment --> needs_review : montant différent
  pending_payment --> expired : session expirée
  paid --> confirmed : billet émis
  paid --> needs_review : émission refusée ou double encaissement
  needs_review --> paid : écart validé par un agent
  paid --> partially_refunded
  paid --> refunded
  confirmed --> refunded
  partially_refunded --> refunded
```

`paid` et `confirmed` : « Payée » et « Confirmée ». `needs_review` : « À vérifier ». Le libellé de chaque statut est dans `modules/booking/domain/status.ts`.

## Parcours invité et changement de prix

Offre → Voyageurs → Vérification → Paiement → Confirmation (`src/app/(site)/reservation/`).

À l'étape Vérification, `reprice` interroge le fournisseur. Pour le vol simulé X1 430 (Paris → Lisbonne), il répond 495 € au lieu de 430 €. Le client voit l'ancien prix, le nouveau et l'écart, et choisit : accepter, voir d'autres vols ou abandonner. Ses saisies restent dans le brouillon. S'il accepte, `bookings.amount_cents` passe à 49 500 et l'acceptation est historisée. Le contrôle est refait avant le paiement : si le prix bouge encore, la même fenêtre revient.

Le vol simulé X2 412 (Paris → Rome) est complet à la vérification : retour aux résultats, voyageurs conservés.

## Chaîne de paiement Stripe

```mermaid
sequenceDiagram
  actor C as Client
  participant A as Serveur
  participant DB as PostgreSQL
  participant S as Stripe
  C->>A: Payer
  A->>DB: begin_payment_attempt (verrou, montant lu en base)
  A->>S: Checkout Session (montant, metadata, clé d'idempotence)
  S-->>C: page de paiement
  S-)A: webhook payment_intent.succeeded (signé)
  A->>DB: apply_payment_event (une transaction)
  A-->>S: 200
  A->>A: after() : émission du billet
  C->>A: page de retour (lit le statut)
```

1. **Tentative** (`app.begin_payment_attempt`) : verrouille la réservation, lit le montant en base, refuse un statut non payable. Une session encore valable (même montant, plus de 2 minutes restantes) est réutilisée : un double clic ne crée pas de second paiement. Sinon l'ancienne est remplacée et expirée chez Stripe.
2. **Session Checkout** (`infrastructure/stripe-gateway.ts`) : montant en centimes, `metadata` `booking_id` et `booking_reference` sur la session et sur le PaymentIntent, clé d'idempotence `checkout:<réservation>:<tentative>`, expiration 30 minutes, marque L.A Dream Travel sur la page.
3. **Webhook** (`app/api/webhooks/stripe/route.ts`) : `constructEvent` sur le corps brut ; signature invalide → 400 sans rien enregistrer.
4. **Application** (`app.apply_payment_event`, une transaction) :
   - insère l'événement ; s'il existe déjà, incrémente `delivery_count` et s'arrête ;
   - retrouve la réservation (identifiant, puis référence, puis session ou PaymentIntent connus) et la verrouille ;
   - contrôle montant et devise, applique la transition si elle fait avancer le statut ;
   - écrit l'historique, émet la facture et l'événement `booking.paid`.
   Résultat enregistré : `processed`, `orphan`, `mismatch`, `stale`, `ignored` ou `failed`.
5. **Billet** : après la réponse (`after()`), `fulfillBooking` commande le billet chez Duffel. Succès : « Confirmée » ; refus : « À vérifier » (R-PRIX-4).
6. **Retour du client** : la page lit le statut et se rafraîchit tant que la notification n'est pas arrivée. Elle n'écrit rien.

Événements utilisés : `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.processing`, `checkout.session.completed` (rattachement), `checkout.session.expired`, `refund.updated`, `refund.failed`.

## Les six scénarios

| Scénario | Comportement | Preuve |
|---|---|---|
| Paiement réussi | « Payée », facture émise, puis « Confirmée » quand le billet est émis | Laboratoire, carte `4242…`, tests d'intégration |
| Paiement échoué | « Paiement échoué » avec le motif ; un nouvel essai reste possible | Laboratoire, carte `4000 0000 0000 9995` |
| Notification reçue plusieurs fois | Appliquée une fois ; les réceptions suivantes sont comptées | Laboratoire (renvoi de la même notification signée), tests |
| Montant différent | « À vérifier », écart affiché, aucune facture ; l'agent valide ou l'administrateur rembourse | Laboratoire (400 € encaissés pour 450 €), tests |
| Réservation inexistante | Notification conservée `orphan`, visible dans « Notifications » ; Stripe reçoit 200 | Laboratoire (`RES-999999`), tests |
| Navigateur fermé | Le webhook suffit ; une session expirée sans paiement expire la réservation | Laboratoire, tests |

Aussi couverts par les tests : notification dans le désordre (`stale`), deux paiements lancés en même temps, transaction en échec (500 puis renvoi par Stripe, rien d'appliqué à moitié).

Le **laboratoire** (`/admin/laboratoire`) crée pour chaque scénario une réservation de 450 € et de vrais objets Stripe en mode test, puis vérifie le résultat en base. Sans clé Stripe, il passe par le simulateur, qui emprunte la même fonction SQL.

## Remboursements

`app.begin_refund` verrouille le paiement et réserve le montant (le cumul ne dépasse jamais l'encaissé). Stripe est appelé hors transaction avec une clé d'idempotence. `app.complete_refund` applique la réponse une seule fois et émet l'avoir. Une réponse perdue laisse la demande « en cours » ; la relance réutilise la même clé, et `refund.updated` ou `refund.failed` la conclut.

## Demandes d'entreprise

`pending_approval` → `approved` (prix inchangé) ou `price_changed` (l'auteur accepte, la demande repart en approbation) ; `rejected` (motif obligatoire), `cancelled`, `expired`. Une demande approuvée est payée par un manager ou l'administrateur avec le même parcours Stripe ; la réservation et la facture sont au nom de l'entreprise, puis la demande passe `booked`.
