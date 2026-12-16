# 7. Plan de tests

## 7.1 Trois niveaux

| Niveau | Outil | Cible | Environnement |
|---|---|---|---|
| Unitaire | Vitest | Règles pures : marge, arrondis, fusion et tri des offres, filtres, machine à états, permissions, schémas Zod, conversion des notifications | Node, sans réseau ni base |
| Intégration | Vitest + `pg` | Fonctions SQL, RLS, concurrence, idempotence, déclencheurs d'immutabilité, adaptateurs Duffel et Stripe (réponses simulées avec MSW) | PostgreSQL 17 local, recréé à chaque exécution. Une couche de compatibilité reproduit les rôles et `auth.uid()` de Supabase. |
| Bout en bout | Playwright | Parcours réels dans le navigateur, sur ordinateur (1440 px) et sur mobile (390 px) | Application locale, fournisseur de démonstration, notifications Stripe signées par le test |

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

Stripe recommande de ne pas automatiser sa page de paiement hébergée. Le test de bout en bout procède donc ainsi :

1. Il vérifie la redirection vers Stripe et le montant de la session créée, en mode test.
2. Il simule ensuite le retour de Stripe en envoyant à `/api/webhooks/stripe` une notification **signée avec le secret du webhook**. C'est exactement le chemin de production.
3. Il contrôle la page de confirmation et le back-office.

Le passage réel par la page Stripe se vérifie à la main, avec la carte `4242 4242 4242 4242`, sur la démo en ligne. La procédure figure dans le README.

## 7.4 Commandes prévues

```bash
npm run test            # unitaires
npm run test:integration  # PostgreSQL local requis (voir README)
npm run test:e2e        # Playwright, ordinateur et mobile
npm run verify          # types + lint + unitaires + intégration (avant chaque commit)
```

## 7.5 Critère de « terminé »

Une fonctionnalité est terminée quand toutes ces conditions sont réunies :

- ses tests passent ;
- son parcours a été exercé dans un navigateur, sur ordinateur et sur mobile, en thème clair ;
- ses états de chargement, d'erreur et vide existent.

Sinon, elle est listée comme non terminée dans le README.
