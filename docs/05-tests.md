# 5. Tests

| Niveau | Outil | Ce qui est testé | Environnement |
|---|---|---|---|
| Unitaire | Vitest | Marge et arrondis, fusion et tri des offres, filtres, statuts, voyageurs, demandes B2B, calendrier, pool de connexions, conversion des notifications Stripe, équilibre des indicateurs (cas générés), contrastes du design system, configuration | Node, sans réseau ni base |
| Intégration | Vitest | Fonctions SQL, RLS, concurrence, idempotence, immutabilité, route du webhook Stripe | PostgreSQL 17 local recréé à chaque exécution ; `supabase/local/shim.sql` reproduit les rôles et `auth.uid()` de Supabase |
| Bout en bout | Playwright | Parcours dans le navigateur, ordinateur (1440 px) et mobile (390 px) | Build de production, base `travel_e2e` dédiée, `FORCE_DEMO_PROVIDERS=true` |

Les tests ne touchent jamais la base de la démo.

## Intégration (65 tests)

| Fichier | Couvre |
|---|---|
| `payments.test.ts` | Les 6 scénarios, notification dans le désordre, deux paiements simultanés, transaction annulée en cas d'erreur |
| `stripe-webhook.test.ts` | Route de production avec le SDK Stripe : notification non signée, signée avec un autre secret ou modifiée refusée (400, rien enregistré) ; notification valide appliquée une fois, billet demandé une fois |
| `invoicing.test.ts` | Numérotation sous concurrence, immutabilité, chaîne d'empreintes, avoirs, remboursements |
| `b2b.test.ts` | Isolation entre entreprises et droits par rôle, cycle d'une demande |
| `backoffice.test.ts` | Connexion et sessions hors de portée de l'API, lectures de l'agence, les 6 scénarios du laboratoire (simulateur) |

## Bout en bout (9 tests)

| Fichier | Parcours |
|---|---|
| `reservation.spec.ts` | Invité : 430 € → 495 €, paiement impossible avant acceptation, saisies conservées, confirmation, réservation retrouvée par référence et email (ordinateur et mobile) ; vol complet, paiement refusé puis réessayé |
| `agence.spec.ts` | Back-office refusé sans connexion ; indicateurs équilibrés ; remboursement partiel avec avoir |
| `entreprise.spec.ts` | Approbation par le manager ; plafond dépassé ; autre entreprise sans accès |

Ces tests utilisent le simulateur de paiement, qui suit le même chemin que Stripe (tentative au montant accepté, puis `app.apply_payment_event`). La page Stripe hébergée n'est pas automatisée, comme Stripe le recommande : le passage réel par Stripe a été vérifié à la main sur la démo en ligne et par le laboratoire de paiement.

## Commandes

```bash
npm run db:local start      # PostgreSQL local (port 54329), requis pour l'intégration
npm run test                # unitaires
npm run test:integration    # intégration
npm run test:e2e            # bout en bout (build, base travel_e2e, port 3200)
npm run verify              # types, lint, unitaires, intégration
```
