/**
 * Segments de la barre de recherche : sur ordinateur, une seule barre découpée en zones (départ, arrivée, dates,
 * voyageurs) ; sur téléphone, les mêmes zones empilées. La zone active se détache en blanc avec une ombre,
 * qu'elle ait le focus clavier ou qu'elle ait ouvert son panneau (calendrier, voyageurs, suggestions).
 */
export const segment =
  "relative flex min-h-[66px] w-full flex-col justify-center rounded-[16px] px-4 text-left transition-[background-color,box-shadow] duration-200 hover:bg-subtle focus-within:bg-surface focus-within:shadow-raised focus-within:ring-1 focus-within:ring-line data-[open]:bg-surface data-[open]:shadow-raised data-[open]:ring-1 data-[open]:ring-line has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent focus-visible:ring-2 focus-visible:ring-accent";
export const segmentError = "ring-1 ring-danger/70 hover:ring-danger focus-within:ring-danger data-[open]:ring-danger";
export const segmentLabel = "text-[12.5px] leading-tight font-semibold text-ink";
/** 16 px sur téléphone : en dessous, Safari sur iPhone zoome au toucher du champ (voir ui/field.tsx). */
export const segmentValue =
  "mt-1 block w-full truncate bg-transparent text-[16px] leading-tight sm:text-[15px] text-ink-2 outline-none placeholder:text-ink-3 focus-visible:outline-none";
