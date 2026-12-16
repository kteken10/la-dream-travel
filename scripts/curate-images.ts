/**
 * Sélectionne une fois les photographies Unsplash du site et enregistre leurs métadonnées
 * (src/content/images.json). L'application n'appelle jamais Unsplash à l'exécution : elle affiche
 * les images hébergées par Unsplash (« hotlinking », exigé par leurs règles) avec le crédit du photographe.
 *   UNSPLASH_ACCESS_KEY=… npx tsx scripts/curate-images.ts [--refresh]
 * Sans --refresh, seules les images absentes du fichier sont recherchées (économise le quota de l'API).
 * Respecte les règles de l'API : déclenchement de download_location pour chaque photo retenue.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const key = process.env.UNSPLASH_ACCESS_KEY;
if (!key) {
  console.error("UNSPLASH_ACCESS_KEY manquante.");
  process.exit(1);
}

const wanted: { id: string; query: string | string[]; alt: string }[] = [
  { id: "hero", query: "airplane window view clouds sunrise", alt: "Vue sur les nuages depuis le hublot d'un avion au lever du soleil" },
  { id: "LIS", query: ["lisbon tram", "lisbon alfama", "lisbon"], alt: "Tramway jaune dans une rue de Lisbonne" },
  { id: "JFK", query: "new york skyline manhattan", alt: "Vue de Manhattan, New York" },
  { id: "RAK", query: "marrakech riad", alt: "La Koutoubia et les sommets de l'Atlas à Marrakech" },
  { id: "HND", query: "tokyo street night", alt: "Rue de Tokyo illuminée la nuit" },
  { id: "FCO", query: "rome colosseum", alt: "Le Colisée de Rome" },
  { id: "YUL", query: ["montreal skyline sunset", "montreal skyline"], alt: "Les gratte-ciel de Montréal au coucher du soleil" },
  { id: "KEF", query: "iceland landscape road", alt: "Route à travers les paysages d'Islande" },
  { id: "LAX", query: "los angeles palm trees sunset", alt: "Palmiers au coucher du soleil à Los Angeles" },
];

type Photo = {
  id: string;
  color: string | null;
  blur_hash: string | null;
  width: number;
  height: number;
  urls: { raw: string };
  links: { html: string; download_location: string };
  user: { name: string; links: { html: string } };
};

async function api<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" } });
  if (!res.ok) throw new Error(`Unsplash ${res.status} pour ${new URL(url).pathname}`);
  return (await res.json()) as T;
}

const utm = "utm_source=la_dream_travel&utm_medium=referral";
const target = path.resolve(import.meta.dirname, "..", "src", "content", "images.json");
const refresh = process.argv.includes("--refresh");
const out: Record<string, unknown> =
  !refresh && existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : {};

async function firstPhoto(queries: string[]): Promise<Photo | undefined> {
  for (const q of queries) {
    const result = await api<{ results: Photo[] }>(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&orientation=landscape&per_page=5&content_filter=high`,
    );
    if (result.results[0]) return result.results[0];
  }
  return undefined;
}

for (const w of wanted) {
  const existing = out[w.id] as { alt: string } | undefined;
  if (existing) {
    existing.alt = w.alt; // le texte alternatif suit la liste ci-dessus
    continue;
  }
  const photo = await firstPhoto(Array.isArray(w.query) ? w.query : [w.query]);
  if (!photo) {
    console.warn(`  aucune photo pour ${w.id}`);
    continue;
  }
  await api(photo.links.download_location); // exigé par les règles de l'API Unsplash
  out[w.id] = {
    unsplashId: photo.id,
    src: photo.urls.raw,
    alt: w.alt,
    color: photo.color,
    width: photo.width,
    height: photo.height,
    author: photo.user.name,
    authorUrl: `${photo.user.links.html}?${utm}`,
    photoUrl: `${photo.links.html}?${utm}`,
  };
  console.log(`  ${w.id} : photo de ${photo.user.name}`);
}

mkdirSync(path.dirname(target), { recursive: true });
writeFileSync(target, JSON.stringify(out, null, 2) + "\n");
console.log(`Enregistré : ${Object.keys(out).length} images.`);
