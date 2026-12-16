import { Skeleton } from "@/components/ui/surfaces";

/** Silhouette du formulaire de recherche, mêmes dimensions que l'original (pas de saut de mise en page). */
export function SearchFormSkeleton() {
  const field = (
    <div className="flex flex-col gap-1">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Chargement du formulaire de recherche">
      <div className="flex gap-2">
        <Skeleton className="h-8 w-28 rounded-full" />
        <Skeleton className="h-8 w-28 rounded-full" />
      </div>
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
          {field}
          {field}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:col-span-4">
          {field}
          {field}
        </div>
        <div className="lg:col-span-3">{field}</div>
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-12 w-full sm:w-48" />
      </div>
    </div>
  );
}
