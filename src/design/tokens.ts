/**
 * Palette « Horizon », telle que la page de référence du design system la présente.
 * Source d'affichage uniquement : les valeurs font foi dans app/globals.css, et tokens.test.ts
 * vérifie que les deux restent identiques.
 */
export type ColorToken = { name: string; hex: string; role: string; text?: boolean };

export const colorGroups: { title: string; description: string; tokens: ColorToken[] }[] = [
  {
    title: "Marque",
    description: "Le bleu nuit signale tout ce qui agit. Le champagne signe la marque et ne porte du texte que dans sa variante foncée.",
    tokens: [
      { name: "accent", hex: "#12263f", role: "Bleu nuit : bouton principal, lien, sélection", text: true },
      { name: "accent-hover", hex: "#0a182a", role: "Survol du bouton principal", text: true },
      { name: "accent-soft", hex: "#eef2f7", role: "Fond d'un élément sélectionné" },
      { name: "accent-tint", hex: "#dde5ef", role: "Piste de jauge, contour sélectionné" },
      { name: "gold", hex: "#b8925a", role: "Champagne : filets, soleil, chiffres d'étapes" },
      { name: "gold-ink", hex: "#85622d", role: "Champagne lisible : sur-titres, icônes de détail", text: true },
      { name: "gold-soft", hex: "#f8f3eb", role: "Fond d'une distinction" },
      { name: "gold-line", hex: "#e8dcc8", role: "Filet d'une distinction" },
    ],
  },
  {
    title: "Neutres",
    description: "Le blanc domine ; la brume sépare sans encadrer ; trois encres hiérarchisent le texte.",
    tokens: [
      { name: "canvas", hex: "#ffffff", role: "Fond de page" },
      { name: "subtle", hex: "#f6f7f9", role: "Brume : zone secondaire, en-tête de tableau" },
      { name: "muted", hex: "#eceef2", role: "Survol discret, emplacement d'image" },
      { name: "line", hex: "#e6e8ec", role: "Filet, contour de carte" },
      { name: "line-strong", hex: "#cdd2da", role: "Contour de champ" },
      { name: "ink", hex: "#0c1a2b", role: "Texte principal", text: true },
      { name: "ink-2", hex: "#465264", role: "Texte secondaire", text: true },
      { name: "ink-3", hex: "#636d7c", role: "Méta, étiquettes", text: true },
    ],
  },
  {
    title: "États",
    description: "Réservés aux statuts, jamais décoratifs, toujours accompagnés d'une icône et d'un mot.",
    tokens: [
      { name: "success", hex: "#157347", role: "Payée, confirmée, conforme", text: true },
      { name: "warning", hex: "#9a4f0a", role: "En attente, prix modifié", text: true },
      { name: "danger", hex: "#b42318", role: "Refus, anomalie, erreur", text: true },
      { name: "info", hex: "#2453b8", role: "Information, traitement en cours", text: true },
    ],
  },
];
