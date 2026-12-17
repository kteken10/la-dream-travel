/**
 * Champ « tuile » du moteur de recherche : l'étiquette est posée dans le cadre, au-dessus de la valeur.
 * Partagé par l'aéroport, les dates et les voyageurs pour que les cinq champs soient strictement identiques.
 */
export const tile =
  "relative flex h-16 w-full flex-col justify-center rounded-xl border border-line-strong/80 bg-surface px-4 text-left transition-[border-color,box-shadow] duration-150 hover:border-ink-3/60 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/8";
export const tileError = "border-danger hover:border-danger focus-within:border-danger focus-within:ring-danger/10";
export const tileLabel = "text-[10.5px] font-medium tracking-[0.16em] text-ink-3 uppercase";
export const tileValue =
  "mt-1 w-full truncate bg-transparent text-[15.5px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-3";
