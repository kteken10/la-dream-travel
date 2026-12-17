/**
 * Sélectionne une fois les photographies Unsplash du site et enregistre leurs métadonnées
 * (src/content/images.json). L'application n'appelle jamais Unsplash à l'exécution : elle affiche
 * les images hébergées par Unsplash (« hotlinking », exigé par leurs règles) avec le crédit du photographe.
 *   UNSPLASH_ACCESS_KEY=… npx tsx scripts/curate-images.ts [--refresh]
 * Sans --refresh, seules les images absentes ou remplacées sont demandées (économise le quota de l'API).
 * Respecte les règles de l'API : déclenchement de download_location pour chaque photo retenue.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const key = process.env.UNSPLASH_ACCESS_KEY;
if (!key) {
  console.error("UNSPLASH_ACCESS_KEY manquante.");
  process.exit(1);
}

/**
 * Direction photographique « Horizon » : lumière d'heure dorée, ciels pastel, compositions aérées.
 * Chaque photo est choisie à la main (identifiant Unsplash) pour que la série reste homogène.
 */
const wanted: { id: string; photoId: string; alt: string }[] = [
  { id: "hero", photoId: "rf6ywHVkrlY", alt: "Aile d'avion au-dessus des nuages, dans la lumière du soleil couchant" },
  { id: "signin", photoId: "1dCiPJpAWEE", alt: "Hublot d'avion ouvert sur des nuages roses au coucher du soleil" },
  { id: "LIS", photoId: "SXmFaVKxAwk", alt: "Tramway de Lisbonne dans la lumière dorée du soir" },
  { id: "JFK", photoId: "o0pifdpvJ_o", alt: "Manhattan et l'Empire State Building dans une brume dorée" },
  { id: "RAK", photoId: "aKuceSAAcGU", alt: "Le minaret de la Koutoubia et ses palmiers, à Marrakech" },
  { id: "HND", photoId: "2wPZx8dTUSo", alt: "Le mont Fuji au-dessus des toits de Tokyo" },
  { id: "FCO", photoId: "p60WKVWDXf0", alt: "Les dômes de Rome au coucher du soleil" },
  { id: "YUL", photoId: "ZORLGtVqtQg", alt: "Le dôme du marché Bonsecours, dans le Vieux-Montréal, au crépuscule" },
  { id: "KEF", photoId: "zxqebZAJH1U", alt: "Route le long d'un fjord islandais sous un ciel rose" },
  { id: "LAX", photoId: "oWpKOgwssTI", alt: "Palmiers de Los Angeles dans la lumière dorée du soir" },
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

function save() {
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(out, null, 2) + "\n");
}

for (const w of wanted) {
  const existing = out[w.id] as { unsplashId: string; alt: string } | undefined;
  if (existing?.unsplashId === w.photoId) {
    existing.alt = w.alt; // le texte alternatif suit la liste ci-dessus
    continue;
  }
  const photo = await api<Photo>(`https://api.unsplash.com/photos/${encodeURIComponent(w.photoId)}`);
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
  save(); // enregistrement au fil de l'eau : une erreur (quota de 50 requêtes par heure) ne fait rien perdre
}
for (const id of Object.keys(out)) if (!wanted.some((w) => w.id === id)) delete out[id];

save();
console.log(`Enregistré : ${Object.keys(out).length} images.`);
