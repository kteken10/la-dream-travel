import Link from "next/link";
import { cn } from "@/lib/cn";

export type FilterTab = { key: string; label: string; count: number; href: string };

/** Filtres en onglets : de simples liens (l'URL garde le filtre, le bouton Retour fonctionne). */
export function FilterTabs({ tabs, current, label }: { tabs: FilterTab[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 rounded-lg bg-subtle p-1 ring-1 ring-line">
        {tabs.map((tab) => {
          const active = tab.key === current;
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                  active ? "bg-surface text-ink shadow-card ring-1 ring-line" : "text-ink-2 hover:text-ink",
                )}
              >
                {tab.label}
                <span className={cn("tabular rounded-full px-1.5 text-xs", active ? "bg-accent-soft text-accent-ink" : "bg-muted text-ink-3")}>
                  {tab.count}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
