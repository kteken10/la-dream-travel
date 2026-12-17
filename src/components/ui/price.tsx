import { cn } from "@/lib/cn";
import { formatMoney, moneyParts, type Cents } from "@/shared/money";

/**
 * Grand prix : les euros dans la typographie de titre, les centimes et le symbole en petit, relevés.
 * Le lecteur d'écran entend le montant complet (« 684,15 € »).
 */
export function Price({ cents, className }: { cents: Cents; className?: string }) {
  const { whole, fraction } = moneyParts(cents);
  return (
    <span className={cn("inline-flex items-start font-display leading-none whitespace-nowrap text-ink", className)}>
      <span aria-hidden className="tabular">
        {whole}
      </span>
      <span aria-hidden className="mt-[0.12em] ml-[0.08em] text-[0.5em] leading-none font-bold tracking-normal">
        {fraction ? `,${fraction}` : ""}
        <span className={fraction ? "ml-[0.12em]" : ""}>€</span>
      </span>
      <span className="sr-only">{formatMoney(cents)}</span>
    </span>
  );
}
