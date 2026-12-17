/**
 * Calcul de calendrier sur des dates calendaires « AAAA-MM-JJ » (sans fuseau ni heure),
 * pour le sélecteur de dates du moteur de recherche. Semaine du lundi au dimanche, comme en France.
 */

/** Mois « AAAA-MM ». */
export type YearMonth = string;

const DAY = 86_400_000;
const toTime = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
const toIso = (time: number) => new Date(time).toISOString().slice(0, 10);

export function monthOf(iso: string): YearMonth {
  return iso.slice(0, 7);
}

export function addMonths(month: YearMonth, count: number): YearMonth {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Nombre de mois entre deux mois (b - a). */
export function monthsBetween(a: YearMonth, b: YearMonth): number {
  const [ya, ma] = a.split("-").map(Number) as [number, number];
  const [yb, mb] = b.split("-").map(Number) as [number, number];
  return (yb - ya) * 12 + (mb - ma);
}

export function addDaysIso(iso: string, days: number): string {
  return toIso(toTime(iso) + days * DAY);
}

/** Nuits entre deux dates (retour - aller). */
export function nightsBetween(start: string, end: string): number {
  return Math.round((toTime(end) - toTime(start)) / DAY);
}

/** Jour de la semaine, lundi = 0 … dimanche = 6. */
export function weekdayIndex(iso: string): number {
  return (new Date(toTime(iso)).getUTCDay() + 6) % 7;
}

/**
 * Grille d'un mois : des semaines de 7 cases, du lundi au dimanche.
 * Les cases hors du mois valent null (le calendrier les laisse vides plutôt que d'afficher le mois voisin).
 */
export function monthGrid(month: YearMonth): (string | null)[][] {
  const first = `${month}-01`;
  const days = nightsBetween(first, `${addMonths(month, 1)}-01`);
  const cells: (string | null)[] = [...Array<null>(weekdayIndex(first)).fill(null)];
  for (let d = 0; d < days; d++) cells.push(addDaysIso(first, d));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function clampIso(iso: string, min: string, max: string): string {
  return iso < min ? min : iso > max ? max : iso;
}

/** Même jour un mois plus tôt ou plus tard, ramené au dernier jour du mois si besoin (31 janv. + 1 mois → 28 févr.). */
export function shiftMonth(iso: string, count: number): string {
  const target = addMonths(monthOf(iso), count);
  const lastDay = nightsBetween(`${target}-01`, `${addMonths(target, 1)}-01`);
  return `${target}-${String(Math.min(Number(iso.slice(8, 10)), lastDay)).padStart(2, "0")}`;
}

const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** « 2027-01 » → « Janvier 2027 » */
export function formatMonth(month: YearMonth): string {
  const label = monthName.format(new Date(`${month}-15T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** « 2027-01-07 » → « jeudi 7 janvier 2027 » (nom accessible d'une case du calendrier). */
export function formatDaySpoken(iso: string): string {
  return dayName.format(new Date(toTime(iso)));
}
