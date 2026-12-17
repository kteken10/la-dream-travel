import Link from "next/link";
import { cn } from "@/lib/cn";

export type FilterTab = { key: string; label: string; count: number; href: string };

/** Filtres en onglets : de simples liens (l'URL garde le filtre, le bouton Retour fonctionne). */
export function FilterTabs({ tabs, current, label }: { tabs: FilterTab[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 rounded-full bg-subtle p-1 ring-1 ring-line ring-inset">
        {tabs.map((tab) => {
          const active = tab.key === current;
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full px-4 py-1.5 text-[13.5px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200",
                  active ? "bg-surface text-ink shadow-[0_1px_3px_rgb(12_26_43/0.1)]" : "text-ink-2 hover:text-ink",
                )}
              >
                {tab.label}
                <span
                  className={cn("tabular rounded-full px-1.5 text-[11.5px]", active ? "bg-gold-soft text-gold-ink" : "bg-muted text-ink-3")}
                >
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
