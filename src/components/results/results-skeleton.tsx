import { LoaderCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/surfaces";

export function ResultsSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[15.5rem_1fr] lg:gap-8" aria-busy="true">
      <div className="hidden flex-col gap-5 lg:flex" aria-hidden>
        <Skeleton className="h-4 w-20" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-4/5" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        <p className="flex items-center gap-2 text-sm text-ink-2" role="status">
          <LoaderCircle className="size-4 animate-spin text-accent" aria-hidden />
          Nous interrogeons nos fournisseurs…
        </p>
        <Skeleton className="h-[68px] w-full rounded-xl" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex gap-6 rounded-xl bg-surface p-5 ring-1 ring-line" aria-hidden>
            <div className="flex flex-1 flex-col gap-4">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
            <div className="hidden w-44 flex-col justify-center gap-3 sm:flex">
              <Skeleton className="ml-auto h-7 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
