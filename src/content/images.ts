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

export type ImageId =
  | "hero"
  | "signin"
  | "CPT"
  | "ZNZ"
  | "MPM"
  | "LIS"
  | "JFK"
  | "RAK"
  | "HND"
  | "FCO"
  | "YUL"
  | "KEF"
  | "LAX";

const images = data as Record<string, CuratedImage>;

export function curatedImage(id: ImageId): CuratedImage | undefined {
  return images[id];
}

/** Photo d'une destination (code de ville ou d'aéroport), pour les moments forts du parcours. */
const destinationImages: Record<string, ImageId> = {
  CPT: "CPT",
  ZNZ: "ZNZ",
  MPM: "MPM",
  LIS: "LIS",
  NYC: "JFK",
  JFK: "JFK",
  EWR: "JFK",
  RAK: "RAK",
  TYO: "HND",
  HND: "HND",
  NRT: "HND",
  ROM: "FCO",
  FCO: "FCO",
  YUL: "YUL",
  KEF: "KEF",
  REK: "KEF",
  LAX: "LAX",
};

export function destinationImage(code: string): CuratedImage | undefined {
  const id = destinationImages[code];
  return id ? images[id] : undefined;
}
