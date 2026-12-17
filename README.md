# L.A Dream Travel

Plateforme de réservation de vols réalisée pour le test technique « Développeur Full-Stack » de L.A Dream Travel : recherche et réservation sans compte (exercice 1), gestion des réservations avec Stripe en mode test (exercice 2), espace entreprise avec approbation (exercice 3).

**Démo : https://travel.dissangkevin.work**

Stripe et Duffel y sont branchés en mode test : aucun paiement ni billet réel. Carte acceptée `4242 4242 4242 4242`, carte refusée `4000 0000 0000 9995`, date future et CVC quelconques.

![Accueil](docs/captures/01-accueil.png)

## Ce qui est livré

| Exigence | Réponse | Où |
|---|---|---|
| Recherche multi-fournisseurs | Duffel (API réelle, mode test) et un fournisseur simulé derrière le même port, interrogés en parallèle avec un délai maximal ; résultats partiels, fusion, tri par prix, filtres, marge configurable | `/vols`, `/admin/reglages` |
| Réservation invité en 5 étapes | Offre, Voyageurs, Vérification, Paiement (Stripe), Confirmation | `/reservation/…` |
| Prix 430 € → 495 € | Prix revérifié avant paiement, client prévenu, saisies conservées ; la session Stripe est créée au montant accepté, jamais à un autre | Vol X1 430, Paris → Lisbonne |
| RES-001 à RES-003, statuts automatiques | Webhooks Stripe signés appliqués en une transaction SQL : doublons écartés, montant contrôlé, statut qui ne recule pas, historique | `/admin` |
| Les 6 scénarios de paiement | Rejoués avec de vrais objets Stripe par le laboratoire, couverts par les tests d'intégration | `/admin/laboratoire` |
| Tableau de bord | Total, encaissé, reste à encaisser ; tableau des réservations ; journal des notifications | `/admin` |
| Brancher d'autres systèmes | File d'événements sortants alimentée dans la transaction (outbox) | [docs/01](docs/01-architecture.md) |
| Espace B2B | Rôles, demandes, approbation avec plafond et prix revérifié, paiement par l'entreprise, isolation par RLS prouvée par 18 tests | `/entreprise` |
| Facturation (entretien) | Numéros sans trou, documents immuables, corrections par avoir | [docs/04](docs/04-facturation.md), `/admin/factures` |

## Comptes de démonstration

Mot de passe : **`LaDream-Demo-2026`**. La page de connexion les propose en un clic.

| Compte | Rôle |
|---|---|
| `admin@ladream.example` | Administrateur plateforme : tout l'espace agence, remboursements, marge |
| `agent@ladream.example` | Agent : réservations, notifications, laboratoire, factures |
| `admin@horizon.example` | Administrateur d'Atelier Horizon : demandes, membres, plafonds |
| `manager@horizon.example` | Manager (plafond 1 500 €) : approuve ou refuse |
| `collaborateur@horizon.example` | Collaborateur : crée et suit ses demandes |
| `admin@nordlys.example` | Administrateur de Nordlys Conseil : ne voit rien d'Atelier Horizon |

## Parcours conseillé

1. **Cas imposé** : bandeau du haut > *Scénarios de démo* > *Changement de prix*. Le vol X1 430 passe à 495 € à la vérification ; acceptez, payez sur Stripe, retrouvez la réservation dans *Ma réservation*.
2. **Vol complet** : *Scénarios de démo* > *Vol complet* (X2 412, Paris → Rome) ; choisissez un autre vol sans ressaisir les voyageurs.
3. **Vol réel** : Paris → Londres n'affiche que des vols Duffel ; payez avec `4242…`, le billet de test est émis chez Duffel.
4. **Agence** (`admin@ladream.example`) : indicateurs, laboratoire de paiement, remboursement partiel et avoir.
5. **Entreprise** (`manager@horizon.example`) : approuvez DV-0002 ; DV-0003 dépasse le plafond. En `admin@nordlys.example`, `/entreprise/demandes/DV-0002` est introuvable.

## Captures

| | |
|---|---|
| ![Résultats](docs/captures/02-resultats.png) | ![Changement de prix](docs/captures/04-changement-de-prix.png) |
| ![Paiement Stripe](docs/captures/06-paiement-stripe.png) | ![Tableau de bord](docs/captures/08-agence-tableau-de-bord.png) |
| ![Laboratoire](docs/captures/11-agence-laboratoire.png) | ![Demande au-delà du plafond](docs/captures/16-entreprise-demande.png) |

Les 20 captures (ordinateur et mobile) sont dans [docs/captures](docs/captures).

## Installation locale

Node.js 22 ou plus récent. PostgreSQL 17 est fourni par le paquet `embedded-postgres` : pas besoin de Docker.

```bash
npm install
cp .env.example .env.local          # puis générer GUEST_ACCESS_SECRET (commande dans le fichier)
npm run db:local start              # PostgreSQL sur le port 54329
npm run db:migrate -- --local
npm run db:seed -- --local
npm run dev                         # http://localhost:3000
```

Sans clé, le simulateur de paiement et le fournisseur simulé répondent. Pour Stripe en local : `STRIPE_SECRET_KEY=sk_test_…`, puis `stripe listen --forward-to localhost:3000/api/webhooks/stripe` et le secret affiché dans `STRIPE_WEBHOOK_SECRET`. Pour Duffel : `DUFFEL_ACCESS_TOKEN=duffel_test_…`.

## Tests

| Commande | Résultat |
|---|---|
| `npm run test` (unitaires) | 447 réussis |
| `npm run test:integration` (PostgreSQL réel) | 65 réussis |
| `npm run test:e2e` (Playwright, ordinateur et mobile) | 9 réussis |
| `npm run verify` | types, lint, unitaires, intégration |

## Architecture en bref

Un seul déploiement Next.js 16, organisé en modules métier (`src/modules/*`). Les fournisseurs de vols et de paiement sont des ports ; Duffel, le simulé, Stripe et le simulateur en sont les adaptateurs. Les garanties critiques vivent dans PostgreSQL : application d'une notification de paiement en une transaction, numérotation et immutabilité des factures, isolation des entreprises par la RLS. La notification Stripe signée est la seule preuve de paiement.

## Limites connues

- Stripe et Duffel en mode test uniquement.
- À côté de Duffel, le fournisseur simulé ne répond que sur Paris → Lisbonne et Paris → Rome, les trajets des cas imposés.
- Invitations de membres B2B non réalisées : les membres viennent des données de démonstration.
- Le connecteur qui lirait la file d'événements sortants (comptabilité, CRM) n'est pas écrit.
- Pas de Content-Security-Policy ; les autres en-têtes de sécurité sont posés.
- Limiteur de connexions en mémoire de chaque instance.
- Dans les espaces connectés, une page introuvable répond 200 au lieu de 404 (rendu en streaming de Next.js) ; son contenu ne révèle rien.
- Les voyages d'entreprise payés des données de démonstration restent « Payée » : le script n'émet pas de billet.

## Documentation

1. [Architecture](docs/01-architecture.md)
2. [Données et sécurité](docs/02-donnees-et-securite.md)
3. [Réservations et paiements](docs/03-reservations-et-paiements.md)
4. [Facturation](docs/04-facturation.md)
5. [Tests](docs/05-tests.md)
6. [Déploiement et configuration](docs/06-deploiement.md)
7. [Design system](docs/07-design-system.md)
