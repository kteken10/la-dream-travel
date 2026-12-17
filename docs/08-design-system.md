# 08. Design system « Horizon »

La référence vivante est la page `/design-system` de l'application : chaque exemple y est rendu par les composants de production.
Ce document explique les choix.

## Direction artistique

Une agence de voyages vend de la confiance avant de vendre un vol. L'interface doit donc paraître calme, précise et soignée, sans effet gratuit.

| Choix | Raison |
|---|---|
| Fond blanc, thème clair uniquement | L'espace porte la qualité ; les photographies apportent la couleur. |
| Bleu nuit `#12263F`, couleur d'action unique | Rassurant et intemporel. Comme rien d'autre ne le porte, il signale sans ambiguïté ce qui se clique. |
| Champagne `#B8925A`, couleur de signature | Évoque la lumière du soir et le haut de gamme. Il ne porte jamais de texte courant : sa variante `gold-ink` (5,2:1 sur blanc) sert aux sur-titres et aux icônes de détail. |
| Instrument Serif pour les titres et les grands montants | Un serif d'édition, toujours en grande taille et jamais en gras : c'est la voix de la marque. |
| Geist pour l'interface | Grotesque nette, chiffres tabulaires pour comparer horaires et montants. |
| Photographies d'heure dorée (Unsplash) | Série homogène choisie à la main : ciels pastel, lumière chaude, compositions aérées. |

## Signature

- **Logo** : un soleil champagne qui se couche sur l'horizon, dans un disque bleu nuit. Le reflet rappelle le Pacifique, à Los Angeles.
- **Sur-titre** : un filet champagne suivi de capitales espacées, au-dessus de chaque titre de section.
- **Horizon** : un filet fin ponctué d'un soleil, qui sépare le contenu du pied de page.
- **Italique** : le second temps d'un titre passe en italique (« Le monde vous attend, *au juste prix.* »).

## Règles

1. **Une seule couleur d'action.** Un seul bouton principal par zone ; l'action secondaire est contournée.
2. **Un état ne repose jamais sur la couleur seule.** Chaque statut associe une icône, un mot et une couleur réservée.
3. **Peu de cadres.** Les cartes ont un filet, pas d'ombre ; seule une surface qui flotte (fenêtre, moteur de recherche) porte une ombre, longue et douce.
4. **Les rayons grandissent avec l'élément** : 8 px pour un détail, 12 px pour un champ, 20 à 28 px pour une carte ou une photo ; boutons en pilule.
5. **Le mouvement est court et amorti** (180 à 300 ms) et disparaît avec `prefers-reduced-motion`.

## Garde-fous

- Les couleurs sont des jetons (`bg-surface`, `text-ink-2`…) : la palette par défaut de Tailwind est retirée, aucune autre couleur n'existe.
- `src/design/tokens.test.ts` vérifie les contrastes WCAG 2.2 (texte ≥ 4,5:1, texte principal ≥ 7:1) et que la page de référence affiche exactement les valeurs de `globals.css`.
- Les champs relient étiquette, aide et erreur (`aria-describedby`) ; le focus clavier est toujours visible.
- Chaque écran est vérifié sur ordinateur (1440 px) et sur téléphone (390 px).

## Moments forts du parcours

- **Accueil** : titre centré, grande photo panoramique, moteur de recherche qui la chevauche.
- **Résultats** : le prix en serif, une ligne de trajet avec les escales en champagne, le tri en contrôle segmenté.
- **Changement de prix** (cas imposé) : ancien prix barré, écart chiffré, nouveau prix en grand, deux choix explicites.
- **Paiement** : « Montant à payer » en grand, juste à côté du bouton, et la promesse « ni plus ni moins ».
- **Confirmation** : la photo de la destination, « Bon voyage », et un talon de billet avec la référence.
