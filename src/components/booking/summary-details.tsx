"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Détail du vol repliable sur téléphone : le récapitulatif passe en tête de page, il ne doit pas
 * repousser l'étape en cours (alerte de prix, formulaire) hors du premier écran. Toujours ouvert sur ordinateur.
 */
export function SummaryDetails({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between gap-2 border-b border-line px-5 py-3 text-left text-sm font-medium text-accent hover:bg-subtle/60 lg:hidden"
      >
        {open ? "Masquer le détail du vol" : "Voir le détail du vol"}
        <ChevronDown className={cn("size-4 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} className={cn(open ? "block" : "hidden", "lg:block")}>
        {children}
      </div>
    </>
  );
}
