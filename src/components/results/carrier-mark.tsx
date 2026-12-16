import Image from "next/image";
import type { Carrier } from "@/modules/flights/domain/types";
import { cn } from "@/lib/cn";

/** Logo de la compagnie quand le fournisseur en donne un (Duffel), sinon son code dans une pastille. */
export function CarrierMark({ carrier, className }: { carrier: Carrier; className?: string }) {
  const logo = carrier.logoUrl?.startsWith("https://assets.duffel.com/") ? carrier.logoUrl : undefined;
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-subtle text-[11px] font-bold tracking-wide text-ink-2 ring-1 ring-line",
        className,
      )}
    >
      {logo ? <Image src={logo} alt="" width={24} height={24} unoptimized className="size-6 object-contain" /> : carrier.iata}
    </span>
  );
}
