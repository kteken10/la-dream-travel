"use client";

/**
 * Chargeur d'images unique de l'application (next.config.ts → images.loaderFile).
 * Les photographies sont servies et redimensionnées par le CDN d'Unsplash (imgix), comme l'exigent
 * leurs règles d'utilisation : pas de copie sur nos serveurs. Les logos Duffel sont affichés tels quels.
 * Un chargeur personnalisé désactive les `remotePatterns` de Next : la liste des domaines autorisés est donc ici.
 */
const ALLOWED_HOSTS = new Set(["images.unsplash.com", "assets.duffel.com"]);

export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }): string {
  if (src.startsWith("/")) return src;
  const url = new URL(src);
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname)) {
    throw new Error(`Image refusée : domaine ${url.hostname} non autorisé`);
  }
  if (url.hostname === "images.unsplash.com") {
    url.searchParams.set("w", String(width));
    url.searchParams.set("q", String(quality ?? 70));
    url.searchParams.set("auto", "format");
    url.searchParams.set("fit", "max");
  }
  return url.toString();
}
