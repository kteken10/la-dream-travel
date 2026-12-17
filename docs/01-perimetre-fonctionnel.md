# 1. Périmètre fonctionnel

Ce document fixe ce que fait la plateforme, pour qui et selon quelles règles. Les choix techniques sont dans [02-architecture.md](02-architecture.md).

## 1.1 Couverture du test

| Exigence du test | Réponse de la plateforme | Référence |
|---|---|---|
| **Ex. 1** : recherche par départ, destination, dates, voyageurs, aller simple ou aller-retour | Formulaire avec suggestions d'aéroports, voyageurs par type (adulte, enfant, bébé) et classe de voyage | US-01 |
| **Ex. 1** : au moins deux fournisseurs, dont une API externe | Duffel (vraie API, en mode test) et un fournisseur simulé, interrogés à chaque recherche ; à côté de Duffel, le fournisseur simulé ne répond que sur les trajets des cas imposés | R-FOURN |
| **Ex. 1** : comparaison, tarifs croissants, marge configurable | Offres fusionnées et dédoublonnées, triées par prix total. La marge se règle depuis le back-office. | US-03, R-PRIX-1 |
| **Ex. 1** : compagnies, horaires, durées, escales | Carte de résultat et fiche détaillée du vol | US-04 |
| **Ex. 1** : erreurs et délais de réponse des fournisseurs | Délai maximal par fournisseur. Des résultats partiels s'affichent, avec l'état de chaque fournisseur. | R-FOURN-1 |
| **Ex. 1** : parcours de 5 étapes au plus, en invité, avec vérification, paiement simulé et confirmation | Offre, Voyageurs, Vérification, Paiement (Stripe en mode test), Confirmation | §1.5 |
| **Ex. 1** : prix qui passe de 430 € à 495 € | Écart détecté au moment de la vérification et à nouveau au paiement. Le client choisit explicitement, ses saisies sont conservées et Stripe prélève uniquement le montant accepté. | R-PRIX-3 |
| **Ex. 2** : base de réservations avec RES-001 à RES-003 | Table `bookings` et données initiales | [03](03-modele-de-donnees.md) |
| **Ex. 2** : Stripe en test, rattachement, statuts automatiques, actualisation, historique, doublons, erreurs | Webhooks signés, journal des notifications à identifiant unique, actualisation en temps réel | [04](04-reservations-et-paiements.md) |
| **Ex. 2** : les six scénarios | Chacun est traité et peut être rejoué depuis le laboratoire de paiement | [04 §4.6](04-reservations-et-paiements.md) |
| **Ex. 2** : tableau de bord, tableau des réservations, historique | Back-office de l'agence | US-20 à US-24 |
| **Ex. 2** : question sur le raccordement d'autres systèmes | Ports et adaptateurs, journal des notifications entrantes et file d'événements sortants | [02 §2.7](02-architecture.md) |
| **Ex. 3** : authentification, rôles, demandes, approbation, isolation, historique | Espace entreprise. Les droits sont appliqués par le serveur et par la base (RLS). | [05](05-securite-roles-permissions.md) |
| **Entretien** : facturation | Numérotation continue, factures non modifiables, corrections par avoir | [06](06-facturation.md) |

## 1.2 Acteurs et rôles

| Rôle | Périmètre | Correspondance dans le test |
|---|---|---|
| **Voyageur invité** | Ses propres réservations, retrouvées par leur référence et son email | Ex. 1, réservation en invité |
| **Agent** (agence) | Back-office : réservations, paiements, historique, liens de paiement | Ex. 2, « un agent » |
| **Administrateur plateforme** (agence) | Tout ce que fait l'agent, plus la marge, les remboursements et les entreprises clientes | Super administrateur |
| **Administrateur d'entreprise** | Membres et rôles de son entreprise, réservations et dépenses de l'entreprise | Ex. 3, « Administrateur de l'entreprise » |
| **Manager** | Approuve ou refuse les demandes de son entreprise, dans la limite de son plafond | Ex. 3, « Manager » (gestionnaire de voyages) |
| **Collaborateur** | Crée et suit ses propres demandes de réservation | Ex. 3, « Collaborateur » |

Le détail des droits est dans la matrice de [05-securite-roles-permissions.md](05-securite-roles-permissions.md).

## 1.3 User stories

**Voyageur (B2C)**

| ID | En tant que… je veux… | Afin de… |
|---|---|---|
| US-01 | rechercher un vol aller simple ou aller-retour avec des dates, des voyageurs et une classe | trouver un trajet |
| US-02 | savoir si un fournisseur n'a pas répondu | comprendre que les résultats sont partiels |
| US-03 | trier par prix, durée ou heure de départ, et filtrer par escales, compagnies et horaires | comparer rapidement |
| US-04 | voir le détail d'un vol : segments, escales, bagages, conditions, détail du prix | décider en connaissance de cause |
| US-05 | réserver sans créer de compte | aller vite |
| US-06 | être prévenu d'un changement de prix avant de payer, puis choisir | ne jamais payer un montant que je n'ai pas accepté |
| US-07 | payer en mode test | finaliser la réservation |
| US-08 | voir ma réservation confirmée même si j'ai fermé le navigateur pendant le paiement | ne pas payer deux fois |
| US-09 | retrouver ma réservation avec sa référence et mon email | la consulter plus tard |
| US-10 | télécharger ma facture | garder une preuve d'achat |

**Agence**

| ID | En tant que… je veux… | Afin de… |
|---|---|---|
| US-20 | Agent : voir le total des réservations, le montant encaissé et le reste à encaisser | suivre l'activité d'un coup d'œil |
| US-21 | Agent : lister et filtrer les réservations, avec un statut lisible | repérer ce qui demande une action |
| US-22 | Agent : ouvrir la fiche d'une réservation (paiements, voyageurs, historique, factures) | comprendre sa situation en quelques secondes |
| US-23 | Agent : créer un lien de paiement pour une réservation | encaisser |
| US-24 | Agent : consulter l'historique des opérations, les notifications non rattachées et les réservations à vérifier | traiter les anomalies |
| US-25 | Agent : rejouer chaque scénario de paiement (en mode test uniquement) | démontrer et contrôler le système |
| US-26 | Administrateur plateforme : régler la marge commerciale | piloter la rentabilité |
| US-27 | Administrateur plateforme : rembourser totalement ou partiellement, ce qui émet un avoir | corriger une vente |
| US-28 | Administrateur plateforme : créer une entreprise cliente et son administrateur | ouvrir un compte B2B |
| US-29 | Agent : vérifier un paiement directement auprès de Stripe | rattraper une notification perdue |

**Entreprise (B2B)**

| ID | En tant que… je veux… | Afin de… |
|---|---|---|
| US-40 | Administrateur d'entreprise : inviter un membre avec un rôle | constituer l'équipe |
| US-41 | Administrateur d'entreprise : changer un rôle, désactiver un membre, fixer un plafond d'approbation | garder la maîtrise des accès |
| US-42 | Collaborateur : créer une demande de réservation depuis une recherche | voyager pour l'entreprise |
| US-43 | Collaborateur : suivre mes demandes et annuler une demande en attente | savoir où j'en suis |
| US-44 | Manager : approuver ou refuser une demande avec un commentaire | contrôler les dépenses |
| US-45 | Manager ou administrateur : payer une demande approuvée avec la carte de l'entreprise | réserver au nom de l'entreprise |
| US-46 | Manager ou administrateur : consulter les réservations et les dépenses de l'entreprise | suivre le budget |
| US-47 | Tout membre concerné : voir l'historique des statuts d'une demande | savoir qui a décidé quoi |

## 1.4 Règles métier

**Prix**
- **R-PRIX-1** : Prix affiché = prix du fournisseur + marge. La marge vaut un pourcentage plus un montant fixe par voyageur ; l'administrateur plateforme règle les deux. Tous les montants sont stockés en centimes entiers, en euros.
- **R-PRIX-2** : Le prix ne vient jamais du navigateur. Le serveur le relit dans l'offre qu'il a enregistrée au moment de la recherche.
- **R-PRIX-3** : Le prix est vérifié auprès du fournisseur avant le paiement, une première fois à l'étape Vérification, une seconde fois juste avant de créer le paiement.
  - Une **hausse** bloque le parcours. Le client voit l'ancien prix, le nouveau et l'écart, et il choisit : accepter le nouveau tarif, choisir un autre vol ou abandonner.
  - Une **baisse** est appliquée et signalée.
  - Dans tous les cas, ses saisies sont conservées et l'acceptation est enregistrée dans l'historique.
  - Le paiement Stripe est toujours créé pour le montant accepté, jamais pour un autre.
- **R-PRIX-4** : Le fournisseur peut refuser d'émettre le billet au prix déjà payé. La réservation passe alors « à vérifier » et elle est remboursée en totalité, avec émission d'un avoir. Aucun prélèvement complémentaire n'a jamais lieu.

**Fournisseurs**
- **R-FOURN-1** : Les fournisseurs sont interrogés en parallèle, avec un délai maximal (8 s par défaut). Si l'un échoue, les résultats des autres s'affichent avec un message. Si tous échouent, un message clair propose de réessayer.
- **R-FOURN-2** : Les offres identiques (mêmes vols, mêmes horaires) sont fusionnées. La moins chère est gardée et sa source est indiquée.
- **R-FOURN-3** : Les données de démonstration portent toujours la mention « Démo ». Elles ne sont jamais présentées comme de vraies disponibilités.

**Réservation**
- **R-RES-1** : Le parcours compte 5 étapes. Le brouillon est enregistré sur le serveur à chaque étape. Un brouillon abandonné expire.
- **R-RES-2** : Chaque réservation a une référence unique et lisible (`RES-001`, …).
- **R-RES-3** : Contrôle des voyageurs :
  - noms de 1 à 20 caractères latins (contrainte des compagnies) ;
  - âge cohérent avec le type : adulte de 12 ans et plus, enfant de 2 à 11 ans, bébé de moins de 2 ans ;
  - pas plus de bébés que d'adultes ;
  - 9 voyageurs au maximum.

**Paiement**
- **R-PAY-1** : Seule une notification signée par le prestataire de paiement confirme un paiement. La page de retour après paiement ne prouve rien.
- **R-PAY-2** : Chaque notification est traitée une seule fois, grâce à son identifiant unique.
- **R-PAY-3** : Si le montant ou la devise diffère de l'attendu, la réservation passe « à vérifier ». Elle n'est jamais confirmée automatiquement.
- **R-PAY-4** : Une réservation n'a qu'un seul paiement actif à la fois. Si un second encaissement est détecté, elle passe « à vérifier » et le doublon est remboursé.
- **R-PAY-5** : Une notification en retard ou arrivée dans le désordre ne fait jamais reculer un statut plus avancé.
- **R-PAY-6** : Une notification qui ne correspond à aucune réservation est conservée et signalée, jamais perdue.

**Entreprises**
- **R-B2B-1** : Un utilisateur appartient à une seule entreprise. Il ne voit jamais les données d'une autre, et cette règle est appliquée par la base elle-même.
- **R-B2B-2** : Une demande est approuvée par un manager ou l'administrateur de la même entreprise, jamais par son auteur, et dans la limite du plafond de l'approbateur s'il en a un.
- **R-B2B-3** : Le prix est revérifié au moment de l'approbation. S'il a changé, la demande passe « prix modifié » et doit être approuvée à nouveau.
- **R-B2B-4** : Chaque changement de statut est historisé : qui, quand, avant, après et pourquoi.

**Facturation** : les règles R-FACT sont détaillées dans [06-facturation.md](06-facturation.md).

## 1.5 Parcours

### Réservation d'un voyageur invité (5 étapes)

```mermaid
flowchart LR
  S[Recherche et résultats] --> E1
  subgraph Parcours de réservation
    E1[1 · Offre<br/>récapitulatif, conditions] --> E2[2 · Voyageurs<br/>identités, contact]
    E2 --> E3[3 · Vérification<br/>prix et disponibilité]
    E3 -->|prix inchangé| E4[4 · Paiement<br/>Stripe, mode test]
    E3 -->|prix modifié| PC{Le client choisit}
    PC -->|accepte| E4
    PC -->|autre vol| S
    PC -->|abandonne| X[Réservation annulée]
    E4 --> E5[5 · Confirmation<br/>statut lu sur le serveur]
  end
```

### Demande de voyage en entreprise

```mermaid
flowchart LR
  C[Collaborateur<br/>recherche et choisit] --> D[Demande<br/>en attente d'approbation]
  D -->|manager refuse| R[Refusée]
  D -->|auteur annule| A[Annulée]
  D -->|manager approuve| V{Prix revérifié}
  V -->|inchangé| AP[Approuvée]
  V -->|modifié| PM[Prix modifié] -->|l'auteur accepte| D
  AP -->|paiement par carte entreprise| B[Réservée]
```

## 1.6 Hors périmètre

- Envoi réel d'emails : les invitations prennent la forme d'un lien à transmettre.
- Paiement réel, ou réservation réelle auprès d'une compagnie : Duffel et Stripe restent en mode test.
- Multidevise : tout est affiché et encaissé en euros.
- Appartenance d'un même utilisateur à plusieurs entreprises.
