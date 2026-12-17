import { CircleAlert, CircleDot, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { actorLabels, describeAudit } from "@/modules/backoffice/domain/history";
import type { ActivityItem } from "@/modules/backoffice/application/queries";
import { cn } from "@/lib/cn";
import { formatTimestamp } from "@/shared/format";

/** Historique des opérations : qui, quoi, quand, et pourquoi. Le plus récent en haut. */
export function HistoryList({ items, showReference = false }: { items: ActivityItem[]; showReference?: boolean }) {
  return (
    <ol className="flex flex-col">
      {items.map((item, i) => {
        const { title, detail } = describeAudit(item);
        const Icon = item.severity === "error" ? CircleAlert : item.severity === "warning" ? TriangleAlert : CircleDot;
        const actor = item.actorName ?? actorLabels[item.actorType] ?? item.actorType;
        return (
          <li key={item.id} className="relative flex gap-3 pb-4 last:pb-0">
            {i < items.length - 1 && <span aria-hidden className="absolute top-6 bottom-0 left-[9px] w-px bg-line" />}
            <Icon
              aria-hidden
              className={cn(
                "mt-0.5 size-[19px] shrink-0 rounded-full bg-surface",
                item.severity === "info" ? "text-ink-3" : item.severity === "warning" ? "text-warning" : "text-danger",
              )}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-sm font-medium text-ink">
                {showReference && item.reference && (
                  <Link href={`/admin/reservations/${item.reference}`} className="mr-1.5 font-semibold text-accent hover:text-accent-hover">
                    {item.reference}
                  </Link>
                )}
                {title}
              </p>
              {detail && <p className="text-[13px] break-words text-ink-2">{detail}</p>}
              <p className="text-xs text-ink-3">
                {actor} · <time dateTime={item.occurredAt.toISOString()}>{formatTimestamp(item.occurredAt)}</time>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
