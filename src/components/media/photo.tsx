import Image from "next/image";
import type { CuratedImage } from "@/content/images";
import { cn } from "@/lib/cn";

type PhotoProps = {
  image: CuratedImage | undefined;
  sizes: string;
  className?: string;
  preload?: boolean;
  /** Décorative : l'image n'apporte pas d'information (texte alternatif vide). */
  decorative?: boolean;
};

/**
 * Photographie Unsplash en `fill` : le parent fixe les dimensions (relative + hauteur ou ratio).
 * Sans image (fichier absent ou incomplet), un aplat neutre prend sa place : la page reste lisible.
 */
export function Photo({ image, sizes, className, preload, decorative }: PhotoProps) {
  if (!image) return <div aria-hidden className={cn("absolute inset-0 bg-muted", className)} />;
  return (
    <Image
      src={image.src}
      alt={decorative ? "" : image.alt}
      fill
      sizes={sizes}
      preload={preload}
      quality={70}
      className={cn("object-cover", className)}
      style={{ backgroundColor: image.color ?? undefined }}
    />
  );
}

/** Crédit exigé par Unsplash : nom du photographe et lien vers Unsplash. */
export function PhotoCredit({ image, className }: { image: CuratedImage | undefined; className?: string }) {
  if (!image) return null;
  return (
    <p className={cn("text-[11px] leading-tight", className)}>
      Photo :{" "}
      <a href={image.authorUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
        {image.author}
      </a>{" "}
      sur{" "}
      <a href={image.photoUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
        Unsplash
      </a>
    </p>
  );
}
