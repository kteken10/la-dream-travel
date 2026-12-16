/**
 * Formats d'affichage (français, heure de Paris pour les dates de l'agence).
 * Les horaires de vol sont des heures LOCALES d'aéroport : elles sont affichées telles quelles.
 */

const dateLong = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const dateFull = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const dateTimeParis = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

/** « 2026-12-19 » → « sam. 19 déc. » (date calendaire, sans fuseau). */
export function formatDay(isoDate: string): string {
  return dateLong.format(new Date(`${isoDate.slice(0, 10)}T12:00:00Z`));
}

export function formatDayFull(isoDate: string): string {
  return dateFull.format(new Date(`${isoDate.slice(0, 10)}T12:00:00Z`));
}

/** Horodatage d'un événement (UTC en base) affiché à l'heure de Paris : « 16 déc., 22:41 ». */
export function formatTimestamp(value: string | Date): string {
  return dateTimeParis.format(typeof value === "string" ? new Date(value) : value);
}

/** Heure locale d'un horaire de vol « 2026-12-19T07:05:00 » → « 07:05 ». */
export function formatLocalTime(localDateTime: string): string {
  return localDateTime.slice(11, 16);
}

/** 145 → « 2 h 25 » */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** Durée ISO 8601 (« PT2H25M », « P1DT2H ») → minutes. */
export function isoDurationToMinutes(iso: string): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(iso);
  if (!match) throw new Error(`Durée invalide : ${iso}`);
  const [, d = "0", h = "0", m = "0"] = match;
  return Number(d) * 1440 + Number(h) * 60 + Number(m);
}

/** Écart en jours entre deux dates locales (pour « +1 » à l'arrivée). */
export function dayOffset(fromLocal: string, toLocal: string): number {
  const a = Date.parse(`${fromLocal.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${toLocal.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Date du jour dans un fuseau (« 2026-12-16 »), pour borner un calendrier ou calculer une date proposée. */
export function todayIso(timeZone = "Europe/Paris", now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** « 2026-12-16 » + 3 → « 2026-12-19 » (date calendaire, sans fuseau). */
export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate.slice(0, 10)}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count > 1 ? plural : singular}`;
}
