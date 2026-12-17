# 7. Design system

La référence vivante est la page `/design-system`, rendue avec les composants de production. Les jetons sont dans `src/app/globals.css` ; la palette par défaut de Tailwind est retirée.

## Charte

Couleurs relevées sur [la-dreamtravel.com](https://la-dreamtravel.com/) :

| Jeton | Valeur | Usage |
|---|---|---|
| Marine | `#0F2454` | Seule couleur d'action : boutons principaux, liens, sélection |
| Ciel | `#32A8DD` | Avion du logo, trajectoires. Jamais pour du texte (2,7:1 sur blanc) |
| `sky-ink` | `#13729F` | Version lisible du ciel pour le texte et le focus (5,3:1) |
| Soleil | `#F5B544` | « Le moins cher », et ce qui demande un regard humain (« À vérifier ») |

Thème clair uniquement. Une famille, Plus Jakarta Sans. Logo officiel vectorisé (`components/brand/logo.tsx`). Photos Unsplash choisies une fois par `npm run images:curate`, crédit affiché.

## Règles

1. Un seul bouton principal par zone ; l'action secondaire est contournée.
2. Un statut = pictogramme + mot (`components/ui/status.tsx`). Le cycle normal est un disque qui se remplit en marine ; seules les exceptions sont colorées (soleil : à vérifier, rouge : échec). Lisible sans la couleur.
3. Une étiquette (`Badge`) qualifie, elle ne dit pas un état : jamais de vert, d'orange ni de rouge.
4. Un message (`Alert`) est une surface blanche ; la couleur tient dans la tuile de l'icône.
5. Les montants affichés viennent du serveur ; le bouton « Payer » et le récapitulatif changent dans le même rendu.
6. Animations de 180 à 300 ms, coupées par `prefers-reduced-motion`.
7. Chaque écran est vérifié à 1440 px et 390 px ; aucun champ sous 16 px sur mobile (pas de zoom automatique de Safari).

## Composants propres au produit

- **Barre de recherche** et **calendrier de dates** (`components/search/`, calculs dans `shared/calendar.ts`) : deux mois sur ordinateur, un sur mobile, navigation complète au clavier.
- **Carte de vol** et **prix** (`components/results/`, `components/ui/price.tsx`).
- **Progression du parcours** en cinq segments (`components/booking/booking-steps.tsx`).
- **Fenêtre de changement de prix** : ancien prix barré, écart, nouveau prix, choix explicite.

## Garde-fous

`src/design/tokens.test.ts` vérifie les contrastes WCAG 2.2 (texte ≥ 4,5:1) et que la page `/design-system` affiche les valeurs de `globals.css`. Les champs relient étiquette, aide et erreur (`aria-describedby`) ; le focus clavier est toujours visible.
