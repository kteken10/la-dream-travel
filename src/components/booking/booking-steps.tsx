import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export const bookingSteps = ["Offre", "Voyageurs", "Vérification", "Paiement", "Confirmation"] as const;

/** Progression du parcours en 5 étapes (R-RES-1). Sur téléphone : « Étape 2 sur 5 » et une barre. */
export function BookingSteps({ current }: { current: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <nav aria-label="Étapes de la réservation" className="mb-6 sm:mb-8">
      <p className="mb-2 text-sm text-ink-2 sm:hidden">
        Étape {current} sur {bookingSteps.length} · <span className="font-semibold text-ink">{bookingSteps[current - 1]}</span>
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-muted sm:hidden" aria-hidden>
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(current / bookingSteps.length) * 100}%` }} />
      </div>
      <ol className="hidden items-center sm:flex">
        {bookingSteps.map((label, i) => {
          const n = i + 1;
          const state = n < current ? "done" : n === current ? "current" : "todo";
          return (
            <li key={label} className="flex flex-1 items-center gap-2.5 last:flex-none" aria-current={state === "current" ? "step" : undefined}>
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  state === "done" && "bg-accent text-ink-inverse",
                  state === "current" && "bg-accent-soft text-accent-ink ring-2 ring-accent",
                  state === "todo" && "bg-surface text-ink-3 ring-1 ring-line-strong",
                )}
              >
                {state === "done" ? <Check className="size-3.5" aria-label="terminée" /> : n}
              </span>
              <span className={cn("text-sm whitespace-nowrap", state === "todo" ? "text-ink-3" : "font-medium text-ink")}>{label}</span>
              {n < bookingSteps.length && <span aria-hidden className={cn("mx-2 h-px flex-1", n < current ? "bg-accent" : "bg-line-strong")} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
