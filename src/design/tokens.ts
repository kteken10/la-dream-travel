/**
 * Palette de la charte L.A Dream Travel, telle que la page de référence du design system la présente.
 * Source d'affichage uniquement : les valeurs font foi dans app/globals.css, et tokens.test.ts
 * vérifie que les deux restent identiques.
 */
export type ColorToken = { name: string; hex: string; role: string; text?: boolean };

export const colorGroups: { title: string; description: string; tokens: ColorToken[] }[] = [
  {
    title: "Marque",
    description:
      "Les couleurs du site officiel. Le marine signale tout ce qui agit ; le ciel signe la marque mais ne porte du texte que dans sa variante foncée ; le soleil distingue.",
    tokens: [
      { name: "accent", hex: "#0f2454", role: "Marine : bouton principal, lien, sélection", text: true },
      { name: "accent-hover", hex: "#0b1b40", role: "Survol du bouton principal", text: true },
      { name: "accent-soft", hex: "#edf1f8", role: "Fond d'un élément sélectionné" },
      { name: "accent-tint", hex: "#dce4f1", role: "Piste de jauge, contour sélectionné" },
      { name: "sky", hex: "#32a8dd", role: "Ciel : avion du logo, filets, repères (jamais de texte)" },
      { name: "sky-ink", hex: "#13729f", role: "Ciel lisible : sur-titres, icônes de détail, focus", text: true },
      { name: "sky-soft", hex: "#eaf6fc", role: "Fond d'une mise en avant" },
      { name: "sky-line", hex: "#bfe3f4", role: "Filet d'une mise en avant" },
      { name: "lagoon", hex: "#2095ae", role: "Lagon : dégradés de marque uniquement" },
      { name: "sun", hex: "#f5b544", role: "Soleil : badge « meilleur prix », texte marine dessus" },
      { name: "sun-soft", hex: "#fef4e1", role: "Fond d'une distinction discrète" },
      { name: "sun-ink", hex: "#8a5a00", role: "Soleil lisible sur fond clair", text: true },
    ],
  },
  {
    title: "Neutres",
    description: "Le blanc domine ; la brume sépare sans encadrer ; trois encres, tirées du marine, hiérarchisent le texte.",
    tokens: [
      { name: "canvas", hex: "#ffffff", role: "Fond de page" },
      { name: "subtle", hex: "#f5f7fa", role: "Brume : zone secondaire, en-tête de tableau" },
      { name: "muted", hex: "#eaeef4", role: "Survol discret, emplacement d'image" },
      { name: "line", hex: "#e3e8ef", role: "Filet, contour de carte" },
      { name: "line-strong", hex: "#c9d2de", role: "Contour de champ" },
      { name: "ink", hex: "#0b1b3f", role: "Texte principal", text: true },
      { name: "ink-2", hex: "#44506a", role: "Texte secondaire", text: true },
      { name: "ink-3", hex: "#5f6b80", role: "Méta, étiquettes", text: true },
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
