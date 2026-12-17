import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export const bookingSteps = ["Offre", "Voyageurs", "Vérification", "Paiement", "Confirmation"] as const;

/**
 * Progression du parcours en 5 étapes (R-RES-1) : cinq segments qui se remplissent en marine,
 * l'étape en cours passe du marine au ciel. Sur ordinateur, chaque segment porte son nom ;
 * sur téléphone, une seule ligne dit « Étape 2 sur 5 · Voyageurs ».
 */
export function BookingSteps({ current }: { current: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <nav aria-label="Étapes de la réservation" className="mb-7 sm:mb-10">
      <ol className="grid grid-cols-5 gap-1.5 sm:gap-3">
        {bookingSteps.map((label, i) => {
          const n = i + 1;
          const state = n < current ? "done" : n === current ? "current" : "todo";
          return (
            <li key={label} className="flex flex-col gap-2.5" aria-current={state === "current" ? "step" : undefined}>
              <span
                aria-hidden
                className={cn(
                  "h-1 rounded-full",
                  state === "done" && "bg-accent",
                  state === "current" && "bg-[linear-gradient(90deg,var(--color-accent)_0%,var(--color-sky)_100%)]",
                  state === "todo" && "bg-muted",
                )}
              />
              <span
                className={cn(
                  "hidden items-center gap-1.5 text-[13.5px] whitespace-nowrap sm:flex",
                  state === "done" && "font-medium text-ink-2",
                  state === "current" && "font-semibold text-ink",
                  state === "todo" && "text-ink-3",
                )}
              >
                {state === "done" ? (
                  <Check className="size-3.5 text-sky-ink" strokeWidth={2.75} aria-hidden />
                ) : (
                  <span className="tabular text-[12px] font-semibold text-ink-3" aria-hidden>
                    {n}
                  </span>
                )}
                {label}
                {state === "done" && <span className="sr-only"> (terminée)</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2.5 text-[13.5px] text-ink-2 sm:hidden">
        Étape {current} sur {bookingSteps.length} · <span className="font-semibold text-ink">{bookingSteps[current - 1]}</span>
      </p>
    </nav>
  );
}
