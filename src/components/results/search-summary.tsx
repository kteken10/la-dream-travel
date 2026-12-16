"use client";

import { ArrowRight, PencilLine, X } from "lucide-react";
import { useState } from "react";
import { SearchForm } from "@/components/search/search-form";
import { summarizePassengers } from "@/components/search/passengers-picker";
import { Button } from "@/components/ui/button";
import { cityName } from "@/modules/flights/domain/airports";
import { cabinLabels, type SearchQuery } from "@/modules/flights/domain/types";
import { formatDay } from "@/shared/format";

/** Rappel de la recherche en cours, avec le formulaire déplié à la demande pour la modifier. */
export function SearchSummary({ query, today }: { query: SearchQuery; today: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="border-b border-line bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 font-display text-xl font-medium tracking-tight text-ink sm:text-2xl">
              <span className="truncate">{cityName(query.origin)}</span>
              <ArrowRight className="size-4 shrink-0 text-ink-3" aria-label="vers" />
              <span className="truncate">{cityName(query.destination)}</span>
            </h1>
            <p className="mt-0.5 text-sm text-ink-2">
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
          <div className="mt-4 animate-fade-in border-t border-line pt-4">
            <SearchForm today={today} initial={query} onSubmitted={() => setEditing(false)} />
          </div>
        )}
      </div>
    </div>
  );
}
