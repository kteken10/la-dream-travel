# 7. Plan de tests

## 7.1 Trois niveaux

| Niveau | Outil | Cible | Environnement |
|---|---|---|---|
| Unitaire | Vitest | Règles pures : marge, arrondis, fusion et tri des offres, filtres, machine à états, permissions, schémas Zod, conversion des notifications | Node, sans réseau ni base |
| Intégration | Vitest + `pg` | Fonctions SQL, RLS, concurrence, idempotence, déclencheurs d'immutabilité, adaptateurs Duffel et Stripe (réponses simulées avec MSW) | PostgreSQL 17 local, recréé à chaque exécution. Une couche de compatibilité reproduit les rôles et `auth.uid()` de Supabase. |
| Bout en bout | Playwright | Parcours réels dans le navigateur, sur ordinateur (1440 px) et sur mobile (390 px) | Application locale, fournisseur simulé, notifications Stripe signées par le test |

Les tests d'intégration ne touchent **jamais** le projet Supabase de la démo.

## 7.2 Parcours critiques

| # | Parcours | Niveau | Ce qui est vérifié |
|---|---|---|---|
| 1 | Recherche de vols | Unitaire + bout en bout | Délai par fournisseur, résultats partiels, tri croissant, marge appliquée, filtres |
| 2 | Sélection d'un vol | Bout en bout | La fiche détaillée correspond à l'offre. Le prix vient du serveur, pas du navigateur. |
| 3 | Création d'une réservation | Bout en bout + intégration | Brouillon enregistré, contrôle des voyageurs, au plus 5 étapes |
| 3 bis | Changement de prix (430 € → 495 €) | Unitaire + bout en bout | Fenêtre affichée, saisies conservées, session Stripe impossible au montant non accepté, acceptation historisée |
| 4 | Paiement réussi | Intégration + bout en bout | Notification signée, puis réservation payée, facture émise et tableau de bord à jour |
| 5 | Paiement échoué | Intégration | Statut « Paiement échoué », raison conservée, nouvelle tentative possible |
| 6 | Notification en double | Intégration | La même notification envoyée deux fois produit un seul effet, avec le résultat `duplicate` |
| 6 bis | Montant différent, réservation inexistante, notification dans le désordre | Intégration | `mismatch` et réservation à vérifier sans facture ; `orphan` enregistrée ; `stale` sans retour en arrière |
| 6 ter | Deux paiements lancés en même temps | Intégration | Une seule tentative active |
| 7 | Consultation d'une réservation | Bout en bout | Retrouvée par sa référence et l'email. Message identique si la paire est invalide. |
| 8 | Rôles B2B | Intégration + bout en bout | Le collaborateur crée une demande, le manager l'approuve, puis paiement et historique des statuts |
| 9 | Accès non autorisé | Intégration + bout en bout | Les huit cas de [05 §5.4](05-securite-roles-permissions.md) |
| 10 | Émission d'une facture | Intégration | **20 émissions simultanées produisent les numéros 1 à 20, sans trou ni doublon.** Une émission qui échoue ne consomme aucun numéro. |
| 11 | Facture émise non modifiable | Intégration | `UPDATE`, `DELETE` et `TRUNCATE` refusés, y compris avec la clé de service. La chaîne d'empreintes est vérifiée. |
| 12 | Correction par avoir | Intégration | Avoir lié à la facture, plafond respecté, numérotation `AV` continue |

## 7.3 Paiements dans les tests de bout en bout

Les tests de bout en bout tournent **sans service externe**, pour être reproductibles :

- l'application est construite puis lancée avec `FORCE_DEMO_PROVIDERS=true` : simulateur de paiement et fournisseur simulé sur tous les trajets, même si des clés Stripe ou Duffel sont présentes sur le poste ;
- la base `travel_e2e` est recréée à chaque exécution (migrations et données de démonstration) ; le serveur de test refuse de recréer toute autre base ;
- le simulateur suit le même chemin que Stripe : tentative de paiement ouverte au montant accepté, puis notification appliquée par la même fonction SQL `app.apply_payment_event`.

La route Stripe elle-même est couverte par `tests/integration/stripe-webhook.test.ts`, avec le SDK Stripe et un secret de test : notification non signée, signée avec un autre secret ou modifiée après signature refusée (400, rien n'est enregistré) ; notification valide appliquée une seule fois, billet déclenché une seule fois.

Stripe recommande de ne pas automatiser sa page de paiement hébergée. Le passage réel par Stripe (carte `4242 4242 4242 4242`) se vérifie à la main sur la démo en ligne, et le laboratoire de paiement du back-office rejoue les 6 scénarios avec de vrais objets Stripe en mode test, dès que les clés sont configurées.

### Parcours couverts

| Fichier | Parcours | Écrans |
|---|---|---|
| `tests/e2e/reservation.spec.ts` | Résultats triés par prix ; offre à 430 € ; contrôle des champs voyageur ; prix annoncé à 495 € à la vérification, aucun paiement possible avant acceptation, saisies conservées, bouton et base à 495 € ; paiement accepté et confirmation ; réservation retrouvée par référence et email, refusée avec un autre email | Ordinateur et mobile |
| `tests/e2e/reservation.spec.ts` | Vol complet à la vérification, retour aux résultats avec saisies conservées, paiement refusé puis réessayé | Ordinateur |
| `tests/e2e/agence.spec.ts` | Back-office refusé sans connexion ; total = encaissé + reste à encaisser − trop-perçu, et total du tableau par statut identique ; remboursement partiel avec avoir `AV-` | Ordinateur |
| `tests/e2e/entreprise.spec.ts` | Approbation par le manager ; approbation impossible au-delà du plafond ; une autre entreprise ne voit ni la demande ni le back-office | Ordinateur |

## 7.4 Commandes

```bash
npm run test            # unitaires
npm run test:integration  # PostgreSQL local requis (voir README)
npm run test:e2e        # Playwright, ordinateur et mobile : build, base travel_e2e, serveur sur le port 3200
E2E_SKIP_BUILD=1 npm run test:e2e   # réutilise le dernier build
npm run verify          # types + lint + unitaires + intégration (avant chaque commit)
```

## 7.5 Critère de « terminé »

Une fonctionnalité est terminée quand toutes ces conditions sont réunies :

- ses tests passent ;
- son parcours a été exercé dans un navigateur, sur ordinateur et sur mobile, en thème clair ;
- ses états de chargement, d'erreur et vide existent.

Sinon, elle est listée comme non terminée dans le README.
