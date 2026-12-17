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
 * Direction photographique de la charte L.A Dream Travel : lumière franche, eaux turquoise, ciels bleus,
 * comme le site officiel. Chaque photo est choisie à la main (identifiant Unsplash) pour que la série reste homogène.
 * Le texte alternatif décrit ce qui se voit ; le lieu indiqué par Unsplash est affiché pour vérification.
 */
const wanted: { id: string; photoId: string; alt: string }[] = [
  { id: "hero", photoId: "lT9rqfG7lcQ", alt: "Île étroite couverte de cocotiers, bordée d'un lagon turquoise, vue du ciel" },
  { id: "signin", photoId: "1dCiPJpAWEE", alt: "Hublot d'avion ouvert sur des nuages roses au coucher du soleil" },
  { id: "CPT", photoId: "JE56S222Rw0", alt: "La montagne de la Table dans les nuages, fleurs jaunes au premier plan" },
  { id: "ZNZ", photoId: "6J3gBcvfbfo", alt: "Boutre à voile blanche posé sur une plage de sable blanc, mer turquoise" },
  { id: "MPM", photoId: "aexdWGJu7Gs", alt: "Cocotier penché au-dessus d'une plage de sable blanc et d'une barque" },
  { id: "LIS", photoId: "_tvHkvtlG9c", alt: "Toits de tuiles rouges de l'Alfama, à Lisbonne, sous un ciel rose" },
  { id: "JFK", photoId: "o0pifdpvJ_o", alt: "Manhattan et l'Empire State Building dans une brume dorée" },
  { id: "RAK", photoId: "aKuceSAAcGU", alt: "Le minaret de la Koutoubia et ses palmiers, à Marrakech" },
  { id: "HND", photoId: "yg2_LHVPwKA", alt: "La tour de Tokyo illuminée à la tombée de la nuit" },
  { id: "FCO", photoId: "p60WKVWDXf0", alt: "Les dômes de Rome au coucher du soleil" },
  { id: "YUL", photoId: "ZORLGtVqtQg", alt: "Le dôme du marché Bonsecours, dans le Vieux-Montréal, au crépuscule" },
  { id: "KEF", photoId: "zxqebZAJH1U", alt: "Route au pied du Vestrahorn, en Islande, sous un ciel rose" },
  { id: "LAX", photoId: "rMG_acMmyk0", alt: "L'observatoire Griffith au-dessus de Los Angeles, au coucher du soleil" },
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
  location?: { name: string | null; city: string | null; country: string | null };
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
  const place = [photo.location?.name, photo.location?.city, photo.location?.country].filter(Boolean).join(", ");
  console.log(`  ${w.id} : photo de ${photo.user.name} · lieu indiqué : ${place || "non renseigné"}`);
  save(); // enregistrement au fil de l'eau : une erreur (quota de 50 requêtes par heure) ne fait rien perdre
}
for (const id of Object.keys(out)) if (!wanted.some((w) => w.id === id)) delete out[id];

save();
console.log(`Enregistré : ${Object.keys(out).length} images.`);
