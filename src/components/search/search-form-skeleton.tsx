import { Skeleton } from "@/components/ui/surfaces";

/** Silhouette du formulaire de recherche, mêmes dimensions que l'original (pas de saut de mise en page). */
export function SearchFormSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Chargement du formulaire de recherche">
      <Skeleton className="h-10 w-[15.5rem] rounded-full" />
      <div className="flex flex-col gap-1 rounded-[22px] p-1.5 ring-1 ring-line lg:h-[81px] lg:flex-row lg:gap-3">
        {[2.25, 1.55, 1.05].map((grow, i) => (
          <Skeleton key={i} className="h-[66px] rounded-[16px] lg:h-auto" style={{ flexGrow: grow }} />
        ))}
        <Skeleton className="h-14 rounded-[16px] lg:h-auto lg:w-40" />
      </div>
    </div>
  );
}
