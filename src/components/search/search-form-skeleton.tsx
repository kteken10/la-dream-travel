import { Skeleton } from "@/components/ui/surfaces";

/** Silhouette du formulaire de recherche, mêmes dimensions que l'original (pas de saut de mise en page). */
export function SearchFormSkeleton() {
  const field = <Skeleton className="h-16 w-full rounded-xl" />;
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Chargement du formulaire de recherche">
      <Skeleton className="h-10 w-60 rounded-full" />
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
        <Skeleton className="h-[52px] w-full rounded-full sm:w-48" />
      </div>
    </div>
  );
}
