# L.A Dream Travel

Plateforme de réservation de vols réalisée pour le test technique « Développeur Full-Stack » de L.A Dream Travel. Elle couvre :
- la recherche et la réservation sans compte (exercice 1) ;
- la gestion des réservations, avec paiement Stripe en mode test (exercice 2) ;
- un espace entreprise avec approbation des demandes (exercice 3).

**Démo en ligne : https://travel.dissangkevin.work**

> Aucun paiement réel n'est possible : Stripe ne fonctionne qu'en mode test, et les clés live sont refusées au démarrage. Sur la démo en ligne, **Stripe (mode test) et Duffel (mode test) sont branchés** : les vols viennent de l'API Duffel, et le paiement se fait sur la page Stripe. Un fournisseur simulé, interrogé à chaque recherche, ne propose des vols que sur Paris → Lisbonne et Paris → Rome, les trajets des deux cas imposés. Carte de test acceptée : `4242 4242 4242 4242`, carte refusée (fonds insuffisants) : `4000 0000 0000 9995`, avec une date future et un CVC quelconques. Sans clé, en local par exemple, un bandeau l'indique, et ce sont le simulateur de paiement et le fournisseur simulé, sur tous les trajets, qui répondent.

![Accueil](docs/captures/01-accueil.png)

## Ce qui est livré

| | Livré | Où le voir |
|---|---|---|
| **Exercice 1** : recherche et réservation | Deux fournisseurs derrière le même port : Duffel (API réelle, mode test) et un fournisseur simulé, l'« API simulée » que l'énoncé autorise. Délai maximal par fournisseur et résultats partiels. Offres fusionnées et triées par prix croissant, filtres. Marge configurable (pourcentage et montant fixe par passager). Réservation sans compte en 5 étapes : Offre, Voyageurs, Vérification, Paiement, Confirmation. | `/vols`, puis *Réglages* dans l'espace agence pour la marge |
| **Cas imposé** : 430 € → 495 € | Le prix est revérifié auprès de la compagnie. Le client est prévenu (ancien prix, nouveau prix, écart) et ses saisies sont conservées. Il accepte ou choisit un autre vol. Il ne peut jamais payer un montant qu'il n'a pas accepté : la session de paiement est créée au montant accepté, et l'acceptation est historisée. | Vol **X1 430** Paris → Lisbonne |
| **Exercice 2** : réservations et paiement | RES-001, RES-002 et RES-003 en attente au départ. Statuts mis à jour par les notifications Stripe signées, traitées dans une seule transaction SQL. Doublons écartés, montant contrôlé, statut qui ne recule jamais. Historique de chaque opération. Tableau de bord avec trois indicateurs (total, encaissé, reste à encaisser), tableau des statuts, journal des notifications. | Espace agence `/admin` |
| **Les 6 scénarios imposés** | Paiement réussi, échoué, notification reçue plusieurs fois, montant différent, réservation inexistante, navigateur fermé avant la confirmation. Rejoués depuis l'interface par le *Laboratoire de paiement* et couverts par les tests d'intégration. | `/admin/laboratoire` |
| **Question écrite** : brancher d'autres systèmes | Comptabilité, fournisseur de billets, CRM : événements métier enregistrés dans la même transaction que le changement d'état (outbox), puis transmis par des adaptateurs. | [docs/02 §2.7](docs/02-architecture.md) |
| **Exercice 3** : espace B2B | Rôles administrateur d'entreprise, manager et collaborateur. Demandes de voyage, approbation avec prix revérifié et plafond par manager, paiement par l'entreprise. Isolation des données par la RLS de PostgreSQL, démontrée par 18 tests sur une vraie base. | `/entreprise` |
| **Entretien** : facturation | Numéros sans trou (compteur verrouillé dans la transaction d'émission), factures immuables (déclencheurs, privilèges retirés, empreintes chaînées), corrections par avoir. Facture émise automatiquement au paiement. | [docs/06](docs/06-facturation.md), `/admin/factures` |

## Comptes de démonstration

Mot de passe commun : **`LaDream-Demo-2026`**. La page de connexion les propose aussi en un clic.

| Compte | Rôle | Ce qu'on y voit |
|---|---|---|
| `admin@ladream.example` | Administrateur de la plateforme | Tout l'espace agence : tableau de bord, remboursements, factures, laboratoire, réglages |
| `agent@ladream.example` | Agent de l'agence | Réservations, notifications, laboratoire et factures ; ne peut ni rembourser, ni corriger une facture, ni changer la marge |
| `admin@horizon.example` | Administrateur d'entreprise (Atelier Horizon) | Demandes, décisions au-delà des plafonds, membres et plafonds |
| `manager@horizon.example` | Manager (plafond 1 500 €) | Approuve ou refuse les demandes de son équipe |
| `collaborateur@horizon.example` | Collaborateur | Crée des demandes et suit les siennes |
| `admin@nordlys.example` | Administrateur d'une autre entreprise (Nordlys Conseil) | Ne voit rien d'Atelier Horizon |

## Parcours conseillé (5 minutes)

1. **Un vol réel.** Cherchez Paris → Lisbonne : les offres Duffel (mode test) et trois vols simulés sont fusionnés et triés par prix. Sur un autre trajet, Paris → Londres par exemple, seules les compagnies Duffel s'affichent : la ligne *Fournisseurs* montre que le fournisseur simulé a été interrogé, sans offre. Choisissez un vol Duffel, payez sur la page Stripe avec la carte `4242 4242 4242 4242` : le billet est émis chez Duffel (commande de test) et la confirmation affiche le code de réservation de la compagnie.
2. **Le cas imposé.** Bandeau du haut > *Scénarios de démo* > *Changement de prix* : les résultats Paris → Lisbonne s'ouvrent filtrés sur le vol **X1 430** à 430 € (*Tout effacer* rend les autres vols). À la vérification, la compagnie annonce 495 € : acceptez, payez 495 € sur la page Stripe, puis retrouvez la réservation dans *Ma réservation*.
3. **Un vol complet.** *Scénarios de démo* > *Vol complet* : le vol **X2 412**, Paris → Rome, est complet à la vérification. Choisissez un autre vol sans ressaisir les voyageurs. Sur la page Stripe, la carte `4000 0000 0000 9995` est refusée (la réservation passe « Paiement échoué ») ; réessayez avec `4242 4242 4242 4242`.
4. **L'espace agence** (`admin@ladream.example`). Les indicateurs s'équilibrent (total = encaissé + reste à encaisser − trop-perçu). Le *Laboratoire de paiement* rejoue les 6 scénarios. Un remboursement partiel émet un avoir.
5. **L'espace entreprise** (`manager@horizon.example`). Approuvez DV-0002. DV-0003 dépasse le plafond du manager : seul l'administrateur de l'entreprise peut décider. Connectez-vous ensuite en `admin@nordlys.example` et ouvrez `/entreprise/demandes/DV-0002` : la page est introuvable.

## Captures d'écran

| | |
|---|---|
| ![Résultats Duffel et fournisseur simulé](docs/captures/02-resultats.png) | ![Changement de prix](docs/captures/04-changement-de-prix.png) |
| Vols Duffel (mode test) fusionnés et triés par prix | Le prix passe de 430 € à 495 € |
| ![Page de paiement Stripe](docs/captures/06-paiement-stripe.png) | ![Tableau de bord de l'agence](docs/captures/08-agence-tableau-de-bord.png) |
| Page de paiement Stripe (mode test), à 495 € | Tableau de bord de l'agence |
| ![Laboratoire de paiement](docs/captures/11-agence-laboratoire.png) | ![Demande au-delà du plafond](docs/captures/16-entreprise-demande.png) |
| Laboratoire de paiement | Demande au-delà du plafond du manager |

| | | |
|---|---|---|
| ![Résultats sur mobile](docs/captures/18-mobile-resultats.png) | ![Changement de prix sur mobile](docs/captures/19-mobile-changement-de-prix.png) | ![Confirmation sur mobile](docs/captures/20-mobile-confirmation.png) |

Les 20 captures (ordinateur 1440 px, mobile 390 px), prises sur la démo en ligne avec Stripe et Duffel en mode test, sont dans [docs/captures](docs/captures).

## Installation locale

Prérequis : **Node.js 22 ou plus récent** (développé avec Node 24) et npm. Il n'y a pas besoin de Docker : PostgreSQL 17 est fourni par le paquet `embedded-postgres`.

```bash
npm install
cp .env.example .env.local         # puis remplacer GUEST_ACCESS_SECRET (commande donnée dans le fichier)
npm run db:local start             # PostgreSQL local sur le port 54329 (bases travel_dev et travel_test)
npm run db:migrate -- --local      # schéma, RLS et fonctions SQL
npm run db:seed -- --local         # RES-001 à RES-003, comptes et entreprises de démonstration
npm run dev                        # http://localhost:3000
```

Sans clé, l'application tourne entièrement avec le simulateur de paiement et le fournisseur simulé. Pour brancher les vrais services, en mode test :
- **Stripe** : renseigner `STRIPE_SECRET_KEY` (`sk_test_…`), puis lancer `stripe listen --forward-to localhost:3000/api/webhooks/stripe` et copier le secret `whsec_…` affiché dans `STRIPE_WEBHOOK_SECRET`.
- **Duffel** : renseigner `DUFFEL_ACCESS_TOKEN` (`duffel_test_…`).

Toutes les variables sont décrites dans [.env.example](.env.example). La mise en ligne (Vercel, Supabase, domaine Cloudflare) est décrite dans [docs/09](docs/09-deploiement.md).

## Tests

| Commande | Contenu | Résultat |
|---|---|---|
| `npm run test` | Unitaires : marge et arrondis, fusion et tri des offres, machines à états, permissions, schémas, équilibre du tableau de bord (environ 300 cas générés), configuration | 445 réussis |
| `npm run test:integration` | Sur un vrai PostgreSQL recréé à chaque exécution : les 6 scénarios de paiement, concurrence, signature Stripe, numérotation des factures (20 émissions simultanées numérotées de 1 à 20), immutabilité, avoirs, isolation B2B | 65 réussis |
| `npm run test:e2e` | Playwright, sur un build de production et une base `travel_e2e` dédiée : parcours invité 430 → 495 € (ordinateur et mobile), vol complet puis paiement refusé et réessayé, espace agence, espace entreprise | 9 réussis |
| `npm run verify` | Types, lint, tests unitaires et d'intégration | |

Le détail se trouve dans le [plan de tests](docs/07-plan-de-tests.md).

## Architecture

```mermaid
flowchart LR
  C[Navigateur<br/>invité · agence · entreprise] --> N[Next.js 16<br/>pages · actions serveur · route webhook]
  N --> M[Modules métier<br/>search · booking · payments · invoicing · b2b · access]
  M -->|port FlightProvider| F[(Duffel test<br/>Fournisseur simulé)]
  M -->|port PaymentGateway| S[(Stripe test<br/>Simulateur)]
  S -->|notification signée| N
  M --> P[(PostgreSQL · Supabase<br/>RLS · fonctions transactionnelles · factures immuables)]
```

- **Un seul déploiement Next.js**, organisé en modules métier (`src/modules/*`) : domaine pur, cas d'usage, adaptateurs. Les fournisseurs de vols et de paiement sont des ports ; Duffel, le fournisseur simulé, Stripe et le simulateur de paiement en sont des adaptateurs interchangeables.
- **Les garanties critiques vivent dans PostgreSQL**, pas dans le code de l'interface :
  - application d'une notification de paiement en une transaction (doublon, écart de montant, ordre d'arrivée) ;
  - numérotation et immutabilité des factures ;
  - isolation entre entreprises par la RLS.
- **La notification Stripe signée est la seule preuve de paiement.** La page de retour du client n'affiche que l'état connu, et un client qui ferme son navigateur est confirmé quand même.

Le schéma complet, l'organisation du code et le cycle d'une requête sont dans [docs/02](docs/02-architecture.md). Le modèle de données est dans [docs/03](docs/03-modele-de-donnees.md).

## Choix techniques

| Choix | Pourquoi |
|---|---|
| Next.js 16, React 19, TypeScript strict | Rendu serveur pour la recherche, actions serveur pour les formulaires, route API pour les webhooks, en un seul déploiement |
| SQL écrit à la main (postgres.js), sans ORM | Les règles d'argent et de facturation sont des fonctions SQL transactionnelles. Un ORM ajouterait une couche sans rien garantir de plus. |
| Stripe Checkout et webhooks signés | Aucune donnée de carte ne transite par l'application. La notification signée fait foi. |
| RLS PostgreSQL pour le B2B | L'isolation ne dépend pas d'un `where` oublié dans le code. Elle est vérifiée par des tests sur la base réelle. |
| Sessions propres à l'application (jeton opaque haché en base) | Révocables immédiatement, sans dépendre des cookies de Supabase Auth. Les comptes restent dans `auth.users`. Voir [docs/05 §5.5](docs/05-securite-roles-permissions.md). |
| Tailwind 4 et Radix, design system documenté | Composants accessibles (clavier, focus, ARIA), charte de la-dreamtravel.com, thème clair. Voir [docs/08](docs/08-design-system.md) et la page `/design-system`. |

Les alternatives écartées et les risques sont présentés dans [docs/02 §2.8](docs/02-architecture.md).

## Sécurité

- **Clés.** Clés live Stripe et Duffel refusées au démarrage. Aucun secret dans le dépôt.
- **Notifications de paiement.** Une notification Stripe sans signature valide est refusée (400), et rien n'est enregistré.
- **Droits.** Ils sont contrôlés côté serveur à chaque action, puis revérifiés par la base (RLS et fonctions `security definer` qui relisent `auth.uid()`).
- **Accès invité.** Une réservation se retrouve avec sa référence et l'email du client. Le message d'erreur est le même quelle que soit la donnée fausse.
- **Connexion.** Elle est limitée à 20 tentatives par adresse IP et 8 par compte toutes les 10 minutes.
- **En-têtes HTTP.** HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` et `Permissions-Policy` sur toutes les pages. La démo est exclue des moteurs de recherche (`robots.txt` et `noindex`).

Le détail est dans [docs/05](docs/05-securite-roles-permissions.md).

## Non terminé et limites connues

- **Stripe et Duffel en mode test uniquement** : aucun billet ni paiement réel. Les deux ont été exercés de bout en bout sur la démo en ligne (voir [docs/09 §9.4](docs/09-deploiement.md)). La page de paiement Stripe est hébergée par Stripe ; sur téléphone, elle suit la mise en page de Stripe.
- **Fournisseur simulé limité à deux trajets** : à côté de Duffel, il ne propose des vols que sur Paris → Lisbonne et Paris → Rome, où vivent les cas imposés. Ailleurs, il est interrogé mais répond sans offre : la comparaison entre deux fournisseurs ne se voit donc que sur ces trajets. Ses compagnies (Azur Démo, Brise Démo, Lumen Démo) sont fictives et nommées comme telles.
- **Invitations de membres B2B** : non réalisées. La conception prévue est décrite dans [docs/05](docs/05-securite-roles-permissions.md).
- **Code HTTP des pages introuvables** : dans les espaces connectés, elles répondent 200 au lieu de 404, à cause du rendu en streaming de Next.js. Le contenu affiché ne révèle rien et la page n'est pas indexée.
- **Statut des voyages de démonstration** : les voyages d'entreprise déjà payés restent « Payée » et non « Confirmée », car le script de démonstration n'émet pas de billet.
- **Limiteur de connexions** : il est en mémoire, propre à chaque instance du serveur. En production, il faudrait un stockage partagé (Redis, par exemple).
- **Journal des notifications** : les notifications Stripe de remboursement y apparaissent « Sans effet ». Le remboursement lui-même est bien appliqué, par sa propre fonction.
- **Pas encore de Content-Security-Policy** : les autres en-têtes de sécurité sont posés. Une CSP avec nonce, compatible avec le rendu en streaming de Next.js, serait l'étape suivante.
- **Calendrier sur mobile** : quand la place manque sous le champ de dates, il s'ouvre au-dessus et masque le champ.

## Documentation

1. [Périmètre fonctionnel](docs/01-perimetre-fonctionnel.md) : couverture du test, rôles, règles métier
2. [Architecture et choix techniques](docs/02-architecture.md), avec le raccordement d'autres systèmes
3. [Modèle de données](docs/03-modele-de-donnees.md)
4. [Réservations et paiements](docs/04-reservations-et-paiements.md) : machines à états, changement de prix, scénarios Stripe
5. [Sécurité, rôles et permissions](docs/05-securite-roles-permissions.md)
6. [Facturation](docs/06-facturation.md) : numérotation sans trou, immutabilité, avoirs
7. [Plan de tests](docs/07-plan-de-tests.md)
8. [Design system](docs/08-design-system.md)
9. [Déploiement](docs/09-deploiement.md)
