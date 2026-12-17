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
        "flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-[11px] font-semibold tracking-[0.06em] text-accent ring-1 ring-accent-tint",
        className,
      )}
    >
      {logo ? <Image src={logo} alt="" width={24} height={24} unoptimized className="size-6 object-contain" /> : carrier.iata}
    </span>
  );
}
