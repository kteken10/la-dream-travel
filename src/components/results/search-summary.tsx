"use client";

import { ArrowRight, PencilLine, X } from "lucide-react";
import { useState } from "react";
import { SearchForm } from "@/components/search/search-form";
import { summarizePassengers } from "@/components/search/passengers-picker";
import { Eyebrow } from "@/components/brand/signature";
import { Button } from "@/components/ui/button";
import { cityName } from "@/modules/flights/domain/airports";
import { cabinLabels, type SearchQuery } from "@/modules/flights/domain/types";
import { formatDay } from "@/shared/format";

/** Rappel de la recherche en cours, avec le formulaire déplié à la demande pour la modifier. */
export function SearchSummary({ query, today }: { query: SearchQuery; today: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="border-b border-line bg-surface">
      <div className="mx-auto w-full max-w-7xl px-5 py-6 sm:px-8 sm:py-8 lg:px-10">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <Eyebrow className="mb-3">{query.returnDate ? "Vols aller-retour" : "Vol aller simple"}</Eyebrow>
            <h1 className="flex items-center gap-3 font-display text-[30px] leading-none text-ink sm:text-[40px]">
              <span className="truncate">{cityName(query.origin)}</span>
              <ArrowRight className="size-5 shrink-0 text-gold" strokeWidth={1.5} aria-label="vers" />
              <span className="truncate">{cityName(query.destination)}</span>
            </h1>
            <p className="mt-3 text-[14px] text-ink-2">
              {formatDay(query.departureDate)}
              {query.returnDate ? ` – ${formatDay(query.returnDate)}` : " · aller simple"} · {summarizePassengers(query.passengers)} ·{" "}
              {cabinLabels[query.cabin]}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setEditing((v) => !v)} aria-expanded={editing} className="shrink-0">
            {editing ? <X aria-hidden /> : <PencilLine aria-hidden />}
            <span className="hidden sm:inline">{editing ? "Fermer" : "Modifier la recherche"}</span>
            <span className="sm:hidden">{editing ? "Fermer" : "Modifier"}</span>
          </Button>
        </div>
        {editing && (
          <div className="mt-6 animate-fade-in border-t border-line pt-6">
            <SearchForm today={today} initial={query} onSubmitted={() => setEditing(false)} />
          </div>
        )}
      </div>
    </div>
  );
}
