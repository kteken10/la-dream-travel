# 2. Architecture et choix techniques

## 2.1 Stack retenue

| Couche | Choix | Pourquoi |
|---|---|---|
| Application web | **Next.js 16 (App Router), React 19, TypeScript strict** | Rendu serveur pour la recherche. Routes API pour les webhooks. Actions serveur pour les formulaires. Un seul déploiement. |
| Interface | **Tailwind CSS 4 + composants Radix (shadcn/ui) + Lucide** | Composants accessibles (clavier, focus, ARIA), sur lesquels on pose nos propres tokens de design |
| Validation | **Zod** | Un schéma par entrée (formulaire, paramètres d'URL, métadonnées de webhook), réutilisé côté client et côté serveur |
| Données | **Supabase : PostgreSQL 17 et RLS** ; sessions gérées par l'application | Isolation entre entreprises garantie par la base. Transactions et contraintes SQL pour l'argent et les factures. Les comptes vivent dans `auth.users` (mot de passe bcrypt), mais la session est un jeton opaque de l'application, révocable en base : écart à Supabase Auth expliqué en [05 §5.5](05-securite-roles-permissions.md). |
| Paiement | **Stripe Checkout + webhooks signés**, en mode test uniquement | Page de paiement hébergée, donc aucune donnée de carte ne passe chez nous. Notifications signées qui servent de preuve de paiement. |
| Vols | **Duffel** (API réelle, mode test) + **fournisseur simulé** | Le test demande au moins une API externe. Le fournisseur simulé rend les scénarios reproductibles, dont le passage de 430 € à 495 €. À côté de Duffel, il ne propose des vols que sur Paris → Lisbonne et Paris → Rome. |
| Images | **Unsplash**, sélectionnées une fois par un script | Aucune clé ni requête à l'exécution. Crédit du photographe affiché. |
| Tests | **Vitest** (unitaires et intégration), **Playwright** (bout en bout, ordinateur et mobile), **MSW** (fournisseurs simulés) | Voir [07-plan-de-tests.md](07-plan-de-tests.md) |
| Hébergement de la démo | **Vercel (Dublin) + Supabase cloud (Irlande) + Stripe en mode test**, domaine chez Cloudflare | URL publique pour l'évaluateur. Les webhooks Stripe arrivent sur la démo. Procédure et alternative écartée (Cloudflare Workers) : [09-deploiement.md](09-deploiement.md). |

**Alternatives écartées :**
- *Back-end séparé* (NestJS, Express) : un deuxième déploiement et des contrats d'API à maintenir, sans bénéfice à cette échelle. Les frontières métier sont tenues par les modules (§2.3).
- *ORM* (Prisma, Drizzle) : les garanties critiques (numérotation des factures, idempotence des paiements, RLS) vivent dans des fonctions SQL transactionnelles. Un ORM n'ajouterait qu'une couche de plus.
- *Stripe Elements* : Checkout couvre le besoin, avec moins de surface de sécurité. Elements reste possible derrière le même port.

## 2.2 Vue d'ensemble

```mermaid
flowchart TB
  subgraph Clients
    V[Voyageur invité]
    AG[Agent / admin agence]
    EN[Membres d'entreprise]
  end

  subgraph Next[Application Next.js]
    UI[Pages et composants<br/>design system]
    SA[Actions serveur et routes API<br/>validation Zod · contrôle des droits · erreurs]
    subgraph Modules[Modules métier]
      direction LR
      M1[search · flights]
      M2[bookings · passengers]
      M3[payments]
      M4[organizations · users · access]
      M5[invoicing · audit]
    end
  end

  subgraph Ext[Prestataires]
    DF[(Duffel · test)]
    DEMO[(Fournisseur démo)]
    ST[(Stripe · test)]
  end

  subgraph DB[Supabase]
    PG[(PostgreSQL<br/>RLS · contraintes · fonctions transactionnelles<br/>comptes et sessions)]
  end

  V & AG & EN --> UI --> SA --> Modules
  M1 -->|port FlightProvider| DF & DEMO
  M3 -->|port PaymentProvider| ST
  ST -->|webhook signé| SA
  Modules --> PG
  SA -->|session · auth.uid() pour la RLS| PG
```

## 2.3 Organisation du code

```
src/
  app/                         routes : pages, actions serveur, routes API (couche mince)
    (public)/                  recherche, parcours de réservation, retrouver une réservation
    (agence)/admin/            back-office : tableau de bord, réservations, laboratoire de paiement
    (entreprise)/entreprise/   espace B2B
    api/webhooks/stripe/       réception des notifications Stripe
  modules/
    flights/     offre, itinéraire, calcul de la marge ; port FlightProvider ; adaptateurs duffel/ et demo/
    search/      agrégation des fournisseurs, délais, fusion, tri, filtres, cache des offres
    bookings/    brouillon, machine à états, vérification du prix
    passengers/  règles d'identité et d'âge
    payments/    port PaymentProvider ; adaptateur stripe/ ; traitement des notifications ; laboratoire
    organizations/ users/ access/   entreprises, membres, invitations, rôles et permissions
    invoicing/   factures, avoirs, rendu imprimable
    audit/       journal des opérations
  shared/        argent (centimes), erreurs applicatives, configuration, clients Supabase, format des dates
  components/    design system (ui/) et composants d'écran
supabase/
  migrations/    schéma, RLS, fonctions transactionnelles, déclencheurs
  seed.sql       données de démonstration (RES-001 à RES-003, comptes, entreprises)
tests/           intégration (PostgreSQL) et bout en bout (Playwright)
```

Chaque module suit la même structure :

- `domain/` : règles pures, sans framework, testées unitairement ;
- `application/` : cas d'usage, qui orchestrent le domaine et les ports ;
- `infrastructure/` : adaptateurs vers les prestataires et la base ;
- `index.ts` : la seule API publique du module.

Les dépendances vont toujours vers le domaine. Une page n'appelle jamais directement Stripe ou Duffel.

## 2.4 Ports et adaptateurs

```ts
interface FlightProvider {
  readonly id: ProviderId;               // 'duffel' | 'demo'
  readonly label: string;                // affiché à l'utilisateur
  readonly isDemo: boolean;              // fournisseur simulé, nommé comme tel
  search(query: SearchQuery, opts: { signal: AbortSignal }): Promise<ProviderOffer[]>;
  reprice(offerRef: ProviderOfferRef): Promise<RepriceResult>;   // disponible, prix, expiré
  createOrder(input: OrderInput): Promise<OrderResult>;          // émission (en test)
}

interface PaymentProvider {
  createCheckout(input: CheckoutInput): Promise<CheckoutSession>;  // montant figé, clé d'idempotence
  retrieveStatus(ref: PaymentRef): Promise<PaymentStatusSnapshot>; // rattrapage
  expireCheckout(ref: PaymentRef): Promise<void>;
  refund(input: RefundInput): Promise<RefundResult>;
  parseWebhook(rawBody: string, signature: string): NormalizedPaymentEvent; // vérifie la signature
}
```

- **Ajouter un fournisseur de vols** (Amadeus, une compagnie en direct, un GDS) revient à écrire un adaptateur qui implémente `FlightProvider`, puis à l'enregistrer dans le registre des fournisseurs. La recherche, la marge, la fusion des offres et le parcours ne changent pas.
- **Ajouter un prestataire de paiement** fonctionne de la même façon : un adaptateur qui produit des `NormalizedPaymentEvent`. La machine à états et la facturation ne savent pas que Stripe existe.

## 2.5 Cycle d'une requête

**Recherche**
1. Les paramètres d'URL sont validés par Zod.
2. `searchFlights` interroge chaque fournisseur en parallèle, avec `AbortSignal.timeout(8 s)` et `Promise.allSettled`.
3. Les offres sont converties au format commun, puis la marge est appliquée.
4. Les doublons sont fusionnés et les offres sont enregistrées dans `flight_offers`, avec leur expiration.
5. La page reçoit les offres et l'état de chaque fournisseur (nombre d'offres, temps de réponse, erreur éventuelle).

**Réservation**
1. Le client envoie uniquement l'identifiant de l'offre choisie.
2. Le serveur relit le prix enregistré, crée le brouillon et le fait avancer d'étape en étape.
3. Chaque transition passe par la machine à états du module `bookings`.

**Notification Stripe**
1. Le corps brut de la requête est lu et sa signature vérifiée. Une signature invalide renvoie une erreur 400.
2. L'événement est converti au format commun.
3. La fonction SQL `apply_payment_event` traite l'événement en **une seule transaction** :
   - elle l'enregistre de façon unique, et ignore les doublons ;
   - elle verrouille la réservation ;
   - elle vérifie le montant et la transition demandée ;
   - elle écrit l'historique et émet la facture.
4. Le serveur répond 200. Il ne renvoie une erreur 500 que si le traitement a réellement échoué : la transaction est alors annulée et Stripe renverra la notification.

## 2.6 Erreurs, configuration, environnements

**Erreurs**
- Une hiérarchie `AppError` décrit chaque erreur : code stable, statut HTTP, message destiné à l'utilisateur, cause technique.
- Les actions serveur renvoient un résultat typé, `{ ok: true, data }` ou `{ ok: false, error }`.
- Une erreur inattendue est journalisée avec un identifiant de requête. L'utilisateur voit un message compréhensible et cet identifiant, jamais une trace technique.

**Configuration**
- Les variables d'environnement sont validées au démarrage par Zod.
- L'application **refuse de démarrer avec une clé Stripe live** (`sk_live_`) ou un jeton Duffel live.
- Les secrets ne sont lus que dans des modules marqués `server-only`.

**Environnements**

| Environnement | Application | Base | Stripe | Vols |
|---|---|---|---|---|
| Local | `next dev` | Projet Supabase dédié | Mode test ; notifications relayées par `stripe listen` | Duffel test + démo |
| Tests d'intégration | Vitest | PostgreSQL 17 local, recréé pour les tests | Notifications signées générées par les tests | Fournisseurs simulés (MSW) |
| Démo en ligne | Vercel | Projet Supabase dédié | Mode test ; endpoint de webhook vers Vercel | Duffel test + démo |

## 2.7 Raccorder d'autres systèmes (question complémentaire de l'exercice 2)

L'architecture prévoit trois mécanismes pour s'ouvrir à d'autres systèmes sans toucher au cœur métier :

1. **Ports et adaptateurs** pour tout ce qui vient de l'extérieur, comme vu en §2.4. Un fournisseur de billets supplémentaire n'est qu'un adaptateur de plus.
2. **Journal des notifications entrantes** (`payment_events`). Toute notification externe est enregistrée avec son identifiant d'origine, de façon unique, puis traitée dans une transaction.
   - Ce modèle s'applique tel quel aux notifications d'un CRM ou d'un logiciel comptable.
   - Il garantit l'idempotence, la traçabilité et la possibilité de rejouer une notification.
3. **File d'événements sortants** (`domain_events`, motif *outbox*). Les fonctions transactionnelles y écrivent, dans la même transaction que le changement d'état, des événements comme `booking.paid`, `invoice.issued`, `credit_note.issued` ou `travel_request.decided`.
   - Un connecteur indépendant les lit et les transmet au logiciel comptable (écritures de vente et d'avoir, avec le numéro de pièce), au CRM (client, voyage, montant) ou au logiciel interne AOS.
   - Un système externe en panne ne bloque jamais une vente : le connecteur réessaie et l'historique garde la trace de chaque envoi.

Chaque objet garde aussi la référence qu'il porte chez le prestataire (`provider_order_id`, identifiant du paiement, et à terme l'identifiant CRM). La correspondance entre systèmes est ainsi explicite et rapprochable.

## 2.8 Décisions et risques

| Décision | Raison | Contrepartie |
|---|---|---|
| Règles d'argent et de facturation dans des fonctions SQL transactionnelles | Atomicité et verrous réels. La concurrence est garantie par la base, pas par le code applicatif. | Une partie de la logique est écrite en SQL ; elle est couverte par des tests d'intégration. |
| Notifications de paiement (PaymentIntent) comme source de vérité, Checkout pour le parcours | Un même flux pour un paiement passé par Checkout et pour un paiement direct (laboratoire, autres canaux) | Les événements de session Checkout ne servent qu'au rattachement et à l'expiration. |
| Encaissement d'abord, puis émission du billet, avec remboursement si l'émission échoue | Les offres de test expirent vite et le mode test de Duffel ne garantit pas la mise en attente | Un remboursement automatique est possible ; il est traité et historisé (R-PRIX-4). |
| Un seul projet Supabase pour le développement et la démo | Contrainte du plan gratuit. Toutes les données sont des données de test. | Les tests d'intégration tournent sur un PostgreSQL local et ne touchent jamais ce projet. |
| Images Unsplash sélectionnées au préalable | Aucune clé à l'exécution, aucune limite de débit, rendu maîtrisé | Le catalogue d'images est fixe. |

| Risque | Mesure |
|---|---|
| Duffel indisponible ou sans résultat sur certaines routes | Sans jeton Duffel, le fournisseur simulé répond sur tous les trajets. L'état de chaque fournisseur est affiché. |
| Une offre Duffel expire pendant le parcours | Vérification avant le paiement. En cas d'expiration, message explicite et retour aux résultats avec les saisies conservées. |
| Une notification Stripe est perdue | Rattrapage depuis la fiche de la réservation, en interrogeant directement Stripe. Les séances expirées sont traitées. |
| Délai de livraison court | Livraison par lots. Chaque lot est utilisable avant que le suivant commence. Ce qui n'est pas terminé est listé dans le README. |
