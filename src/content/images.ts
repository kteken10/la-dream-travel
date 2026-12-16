import data from "./images.json";

/** Photographie Unsplash sélectionnée par scripts/curate-images.ts (crédit obligatoire à l'affichage). */
export type CuratedImage = {
  unsplashId: string;
  src: string;
  alt: string;
  color: string | null;
  width: number;
  height: number;
  author: string;
  authorUrl: string;
  photoUrl: string;
};

export type ImageId = "hero" | "LIS" | "JFK" | "RAK" | "HND" | "FCO" | "YUL" | "KEF" | "LAX";

const images = data as Record<string, CuratedImage>;

export function curatedImage(id: ImageId): CuratedImage | undefined {
  return images[id];
}
