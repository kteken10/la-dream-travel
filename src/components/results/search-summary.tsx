"use client";

import { ArrowRight, PencilLine, X } from "lucide-react";
import { useState } from "react";
import { Eyebrow } from "@/components/brand/signature";
import { Photo } from "@/components/media/photo";
import { SearchForm } from "@/components/search/search-form";
import { summarizePassengers } from "@/components/search/passengers-picker";
import type { CuratedImage } from "@/content/images";
import { cityName } from "@/modules/flights/domain/airports";
import { cabinLabels, type SearchQuery } from "@/modules/flights/domain/types";
import { formatDay } from "@/shared/format";

/**
 * Rappel de la recherche en cours, posé sur une photo de la destination quand nous en avons une
 * (sinon sur le marine de la marque), avec le formulaire déplié à la demande pour la modifier.
 * Hauteur fixe : la version d'attente de la page (vols/page.tsx) réserve exactement la même place.
 */
export function SearchSummary({ query, today, image }: { query: SearchQuery; today: string; image?: CuratedImage }) {
  const [editing, setEditing] = useState(false);
  return (
    <div>
      <div className="relative isolate h-[228px] overflow-hidden bg-accent sm:h-[244px]">
        {image && <Photo image={image} decorative sizes="100vw" className="-z-10 object-[50%_45%]" />}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[linear-gradient(95deg,rgb(9_21_50/0.88)_0%,rgb(9_21_50/0.62)_45%,rgb(9_21_50/0.25)_100%)]"
        />
        {/* Sur téléphone, le bouton passe en haut à droite : le trajet garde toute la largeur. */}
        <div className="relative mx-auto flex h-full w-full max-w-7xl items-end justify-between gap-4 px-5 pb-7 sm:px-8 sm:pb-9 lg:px-10">
          <div className="min-w-0 text-white">
            <Eyebrow inverse className="mb-3">
              {query.returnDate ? "Vols aller-retour" : "Vol aller simple"}
            </Eyebrow>
            <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-display text-[30px] leading-none tracking-[-0.03em] sm:flex-nowrap sm:text-[44px]">
              <span className="min-w-0 sm:truncate">{cityName(query.origin)}</span>
              <ArrowRight className="size-6 shrink-0 text-sky" strokeWidth={2} aria-label="vers" />
              <span className="min-w-0 sm:truncate">{cityName(query.destination)}</span>
            </h1>
            <p className="mt-3 text-[14px] text-white/80 sm:text-[15px]">
              {formatDay(query.departureDate)}
              {query.returnDate ? ` – ${formatDay(query.returnDate)}` : " · aller simple"} · {summarizePassengers(query.passengers)} ·{" "}
              {cabinLabels[query.cabin]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            className="absolute top-5 right-5 inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-white px-3.5 text-[14px] font-semibold text-accent shadow-raised transition-colors hover:bg-sky-soft sm:static sm:h-10 sm:px-4 [&_svg]:size-4"
          >
            {editing ? <X aria-hidden /> : <PencilLine aria-hidden />}
            <span className="hidden sm:inline">{editing ? "Fermer" : "Modifier la recherche"}</span>
            <span className="sm:hidden">{editing ? "Fermer" : "Modifier"}</span>
          </button>
        </div>
      </div>
      {editing && (
        <div className="border-b border-line bg-surface">
          <div className="mx-auto w-full max-w-7xl animate-fade-in px-5 py-6 sm:px-8 lg:px-10">
            <SearchForm today={today} initial={query} onSubmitted={() => setEditing(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
