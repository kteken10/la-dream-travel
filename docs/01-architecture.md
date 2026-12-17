# 1. Architecture

## Stack

| Couche | Choix | Raison |
|---|---|---|
| Application | Next.js 16 (App Router), React 19, TypeScript strict | Rendu serveur, actions serveur pour les formulaires, une route API pour le webhook : un seul déploiement. |
| Interface | Tailwind CSS 4, primitives Radix, Lucide | Composants accessibles (clavier, focus, ARIA) habillés par nos propres jetons de design. |
| Validation | Zod | Formulaires, paramètres d'URL et configuration. |
| Base | PostgreSQL 17 sur Supabase, accès SQL direct avec postgres.js | Les garanties d'argent, de facturation et d'isolation sont des contraintes, des fonctions transactionnelles et de la RLS. |
| Paiement | Stripe Checkout et webhooks signés, mode test | Aucune donnée de carte ne passe par l'application ; la notification signée fait foi. |
| Vols | Duffel (mode test) et un fournisseur simulé | Le test demande deux fournisseurs dont une API externe ; le simulé rejoue les cas imposés. |
| Tests | Vitest (unitaires, intégration sur PostgreSQL), Playwright | Voir [05-tests.md](05-tests.md). |
| Hébergement | Vercel (Dublin), Supabase (Irlande) | Voir [06-deploiement.md](06-deploiement.md). |

**Écartés.** Un back-end séparé (NestJS, Express) aurait ajouté un déploiement et un contrat d'API sans bénéfice à cette taille. Un ORM n'aurait rien garanti de plus : les règles critiques sont en SQL. Supabase Auth et son client JS ne sont pas utilisés (voir « Sessions » dans [02-donnees-et-securite.md](02-donnees-et-securite.md)).

## Vue d'ensemble

```mermaid
flowchart LR
  C[Navigateur<br/>invité · agence · entreprise] --> N[Next.js<br/>pages · actions serveur · webhook]
  N --> M[Modules<br/>search · booking · payments · invoicing · b2b]
  M -->|FlightProvider| F[(Duffel test<br/>fournisseur simulé)]
  M -->|PaymentGateway| S[(Stripe test<br/>simulateur)]
  S -->|notification signée| N
  M --> P[(PostgreSQL<br/>RLS · fonctions SQL)]
```

## Organisation du code

```
src/
  app/            routes : (site) public et parcours invité, admin/ (agence), entreprise/ (B2B),
                  api/webhooks/stripe ; pages et actions serveur, sans logique métier
  modules/
    search/       recherche multi-fournisseurs : délais, fusion, marge, tri, filtres
    flights/      types communs, aéroports, adaptateurs Duffel et simulé, registre
    booking/      parcours invité, statuts, voyageurs, émission du billet, accès invité
    payments/     tentative de paiement, application des notifications, remboursements, laboratoire
    invoicing/    factures, avoirs, rapprochement
    b2b/          demandes de voyage, approbation, membres
    backoffice/   lectures du tableau de bord et de l'historique
    auth/         sessions ; access/ : permissions par rôle
  shared/         base (db.ts), configuration (env.ts), argent en centimes, erreurs, limiteur
  components/     design system (ui/) et composants d'écran
supabase/migrations/   schéma, RLS, fonctions transactionnelles, déclencheurs
scripts/          base locale, migrations, données de démonstration, sélection des photos
tests/            intégration (PostgreSQL réel) et bout en bout (Playwright)
```

Un module se découpe en `domain/` (règles pures, testées unitairement), `application/` (cas d'usage) et `infrastructure/` (adaptateurs). Les pages appellent les cas d'usage, jamais Stripe ni Duffel directement.

## Ports

- **`FlightProvider`** (`modules/flights/domain/types.ts`) : `search`, `reprice`, `createOrder`. Duffel et le simulé l'implémentent ; le registre choisit selon la configuration. Ajouter un fournisseur, c'est écrire un adaptateur.
- **`PaymentGateway`** (`modules/payments/domain/gateway.ts`) : `createCheckout`, `expireCheckout`, `refund`. Stripe et le simulateur l'implémentent. Les notifications sont converties en un format commun avant d'atteindre la base.

## Cycle d'une requête

**Recherche.** Paramètres validés par Zod, fournisseurs interrogés en parallèle avec un délai maximal (`PROVIDER_TIMEOUT_MS`, 8 s par défaut), marge appliquée, offres identiques fusionnées, offres enregistrées avec leur expiration. La page affiche l'état de chaque fournisseur ; si l'un échoue, les autres s'affichent quand même.

**Réservation.** Le navigateur n'envoie que l'identifiant de l'offre. Le serveur relit le prix enregistré, revérifie auprès du fournisseur et fait avancer la réservation (détail dans [03-reservations-et-paiements.md](03-reservations-et-paiements.md)).

**Notification Stripe.** Signature vérifiée sur le corps brut (sinon 400), conversion, puis `app.apply_payment_event` en une transaction. Réponse 200, ou 500 si la transaction a échoué : Stripe renvoie alors la notification.

## Erreurs et configuration

- `AppError` porte un code stable et un message pour l'utilisateur ; les actions serveur renvoient un résultat typé. Les erreurs de droits levées par la base sont traduites (`shared/db-errors.ts`).
- `shared/env.ts` valide la configuration au premier accès et refuse une clé Stripe ou Duffel live. Les secrets ne sont lus que dans des modules `server-only`.
- `shared/db.ts` ouvre deux sortes de transactions : `withSystem` (traitements de confiance, rôle propriétaire) et `withUser` (rôle `authenticated` et identité dans `request.jwt.claims`, donc soumis à la RLS).

## Raccorder d'autres systèmes (question de l'exercice 2)

1. **Entrant** : toute notification externe suit le modèle de `payment_events` : enregistrée une fois par identifiant d'origine, appliquée dans une transaction, rejouable.
2. **Sortant** : les fonctions SQL écrivent dans `domain_events` (motif *outbox*), dans la même transaction que le changement d'état : `booking.paid`, `invoice.issued`, `credit_note.issued`. Un connecteur les lirait et les transmettrait au logiciel comptable (numéro de pièce, montants, client), au CRM ou au fournisseur de billets, avec reprise en cas de panne. Ce connecteur n'est pas écrit ; la file est alimentée.
3. **Correspondances** : chaque objet garde la référence qu'il porte chez le prestataire (`provider_order_id`, `payment_intent_id`), ce qui rend le rapprochement explicite.

## Décisions et contreparties

| Décision | Contrepartie |
|---|---|
| Règles d'argent et de facturation en SQL transactionnel | Une partie de la logique est en SQL ; elle est couverte par 65 tests d'intégration. |
| Encaisser, puis émettre le billet | Si la compagnie refuse ensuite, la réservation passe « À vérifier » et doit être remboursée. |
| Photos Unsplash choisies une fois par un script | Aucune clé ni requête à l'exécution, catalogue fixe. |
| Un seul projet Supabase pour la démo | Les tests ne le touchent jamais : ils tournent sur un PostgreSQL local. |
