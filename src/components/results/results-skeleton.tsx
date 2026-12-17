import { Plane } from "lucide-react";
import { Skeleton } from "@/components/ui/surfaces";

/** Trajectoire de l'avion pendant la recherche : l'arc du logo, parcouru en boucle. */
const ARC = "M6 34 C 40 2, 92 2, 130 26";

export function ResultsSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:gap-12" aria-busy="true">
      <div className="hidden flex-col gap-7 lg:flex" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-14 w-full rounded-[14px]" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        <div role="status" className="flex items-center gap-5 rounded-[18px] bg-surface p-4 pr-6 shadow-card ring-1 ring-line">
          <div aria-hidden className="relative h-[40px] w-[136px] shrink-0">
            <svg viewBox="0 0 136 40" className="absolute inset-0 size-full overflow-visible">
              <path d={ARC} fill="none" strokeWidth="1.5" strokeDasharray="3 4" strokeLinecap="round" className="stroke-sky-line" />
              <circle cx="6" cy="34" r="3" className="fill-accent" />
              <circle cx="130" cy="26" r="3" className="fill-sky" />
            </svg>
            <span className="absolute top-0 left-0 flex animate-fly items-center justify-center" style={{ offsetPath: `path("${ARC}")`, offsetRotate: "auto" }}>
              <Plane className="size-4 rotate-45 fill-accent text-accent" />
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="text-[14.5px] font-semibold text-ink">Nous comparons les tarifs de nos fournisseurs…</p>
            <p className="text-[13px] text-ink-3">Chaque offre est dédoublonnée et classée, frais de service compris.</p>
          </div>
        </div>
        <Skeleton className="h-[76px] w-full rounded-[18px]" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex gap-6 rounded-[20px] bg-surface p-5 ring-1 ring-line sm:p-6" aria-hidden>
            <div className="flex flex-1 flex-col gap-5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-[12px]" />
                <Skeleton className="h-4 w-36" />
              </div>
              <Skeleton className="h-10 w-full" />
            </div>
            <div className="hidden w-44 flex-col items-end justify-center gap-3 border-l border-line pl-8 sm:flex">
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-11 w-full rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
