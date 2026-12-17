# 08. Design system : la charte L.A Dream Travel, prolongée

La référence vivante est la page `/design-system` de l'application : chaque exemple y est rendu par les composants de production.
Ce document explique les choix.

## Point de départ : le site officiel

L'identité reprend celle de [la-dreamtravel.com](https://la-dreamtravel.com/), relevée sur la page d'accueil (couleurs calculées par surface, polices, logo) :

| Élément officiel | Valeur relevée | Ce que le produit en fait |
|---|---|---|
| Marine (en-tête, bouton « Planifiez votre voyage », pied de page) | `#0F2454` | Couleur d'action unique : boutons principaux, liens, sélection, pied de page. |
| Bleu ciel (bouton « Search », boutons des circuits) | `#32A8DD` | Signature : avion du logo, trajectoires, repères. **Jamais de texte** : blanc sur ciel n'atteint que 2,7:1 (WCAG demande 4,5:1). Le texte passe par `sky-ink` `#13729F` (5,3:1). |
| Lagon (badges, prix) | `#2095AE` | Dégradés de marque uniquement (3,5:1 avec du blanc : insuffisant pour du texte). |
| Soleil (badges de réduction, étoiles) | `#F5B544` | Distinction : « Le moins cher ». Texte marine dessus (8,3:1). |
| Poppins | 500 à 700 | Remplacée par Plus Jakarta Sans : même famille géométrique, dessin plus fin, chiffres tabulaires. |
| Logo circulaire (PNG 150 et 720 px) | — | Vectorisé (potrace) depuis la version blanche 720 px, découpé en anneau, arc, avion et lettres pour colorer chaque partie. Net de 16 px (favicon) à 200 px. |

Ce que le produit améliore par rapport au site officiel : contrastes conformes, une seule langue (le site mélange français, anglais et portugais), une hiérarchie typographique plus fine, aucun bandeau ni widget qui masque le contenu sur téléphone.

## Direction artistique

Une agence de voyages vend de la confiance avant de vendre un vol : l'interface doit paraître calme, précise et soignée, sans effet gratuit. La couleur vient de la photographie.

| Choix | Raison |
|---|---|
| Fond blanc, thème clair uniquement | L'espace porte la qualité ; les photographies apportent la couleur. Le pied de page marine est un bloc de marque, comme sur le site officiel. |
| Une seule famille, Plus Jakarta Sans | Titres en 700–800 avec une approche resserrée (-0,02 à -0,035 em), interface en 400–600. |
| Photographies lumineuses (Unsplash) | Eaux turquoise, ciels bleus : la palette de la marque. Destinations phares de l'agence en tête (Le Cap, Zanzibar, Maputo), chaque lieu vérifié avec la localisation fournie par Unsplash. |

## Signature

- **Logo** : le logo officiel, en vecteur. En-tête : l'avion et son arc suivis du nom, avec les lettres du badge ; pied de page : le badge circulaire.
- **Trajectoire** : l'arc du logo, en pointillés ciel, relie les étapes de « Réserver en confiance » et accompagne le logo du pied de page.
- **Soulignement en arc** : sous « au juste prix. » dans le titre d'accueil.
- **Sur-titre** : capitales espacées en `sky-ink`, comme « Choisissez votre place » sur le site officiel. À employer avec retenue.

## Règles

1. **Une seule couleur d'action.** Un seul bouton principal par zone ; l'action secondaire est contournée.
2. **Un état ne repose jamais sur la couleur seule.** Chaque statut associe une icône, un mot et une couleur réservée.
3. **Peu de cadres.** Les cartes ont un filet, pas d'ombre ; seule une surface qui flotte (fenêtre, moteur de recherche) porte une ombre, longue et douce.
4. **Les rayons grandissent avec l'élément** : 8 px pour un détail, 12 px pour un champ, 20 à 28 px pour une carte ou une photo ; boutons en pilule.
5. **Le mouvement est court et amorti** (180 à 300 ms ; un seul recul lent de la photo d'accueil) et disparaît avec `prefers-reduced-motion`.
6. **Un montant affiché vient du serveur.** Le bouton « Payer » et le récapitulatif changent dans le même rendu : aucun montant n'est mis à jour localement après une requête.

## Ce qui relève de la démonstration

Le bandeau marine en haut de chaque page publique dit que rien n'est réellement émis ni encaissé. Il ouvre la « visite guidée » : les deux scénarios imposés (adresses stables `/demo/prix-modifie` et `/demo/vol-complet`), l'état réel des branchements (Duffel, Stripe ou leurs substituts) et les accès réservés à l'évaluation. Les parcours client restent ainsi ceux d'un vrai site, sans rien cacher.

## Garde-fous

- Les couleurs sont des jetons (`bg-surface`, `text-ink-2`…) : la palette par défaut de Tailwind est retirée, aucune autre couleur n'existe.
- `src/design/tokens.test.ts` vérifie les contrastes WCAG 2.2 (texte ≥ 4,5:1, texte principal ≥ 7:1), que le ciel reste interdit au texte, et que la page de référence affiche exactement les valeurs de `globals.css`.
- Les champs relient étiquette, aide et erreur (`aria-describedby`) ; le focus clavier est toujours visible (`sky-ink`).
- Chaque écran est vérifié sur ordinateur (1440 px) et sur téléphone (390 px).

## Moments forts du parcours

- **Accueil** : photo pleine largeur sous un en-tête transparent, titre à gauche, moteur de recherche qui chevauche la photo ; mosaïque de destinations.
- **Résultats** : bandeau photo de la destination, prix en grand, badge soleil « Le moins cher », tri en contrôle segmenté.
- **Changement de prix** (cas imposé) : ancien prix barré, écart chiffré, nouveau prix en grand, deux choix explicites.
- **Paiement** : « Montant à payer » en grand, juste à côté du bouton, et la promesse « ni plus ni moins ».
- **Confirmation** : la photo de la destination, « Bon voyage », et un talon de billet avec la référence.
