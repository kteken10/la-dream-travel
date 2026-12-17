import { Copy } from "lucide-react";
import { Status, StatusTag, type StatusKind } from "@/components/ui/status";
import { eventOutcomeMeta, paymentStatusMeta } from "@/modules/backoffice/domain/history";
import { bookingStatusMeta, type BookingStatus } from "@/modules/booking/domain/status";

/**
 * Où en est chaque objet, en pictogramme (voir ui/status.tsx) : le cycle normal se remplit en marine,
 * le soleil signale ce qu'un humain doit regarder, le rouge l'échec.
 */
const bookingKinds: Record<BookingStatus, StatusKind> = {
  draft: "draft",
  pending_payment: "waiting",
  payment_failed: "failed",
  paid: "secured",
  confirmed: "done",
  needs_review: "attention",
  expired: "expired",
  cancelled: "closed",
  partially_refunded: "returned",
  refunded: "returned",
};

const paymentKinds: Record<string, StatusKind> = {
  creating: "draft",
  open: "waiting",
  processing: "progress",
  succeeded: "done",
  failed: "failed",
  expired: "expired",
  canceled: "closed",
  partially_refunded: "returned",
  refunded: "returned",
};

const outcomeKinds: Record<string, StatusKind> = {
  processed: "done",
  orphan: "attention",
  mismatch: "attention",
  stale: "neutral",
  ignored: "neutral",
  failed: "failed",
};

export function BookingStatusBadge({ status, prominent = false }: { status: BookingStatus; prominent?: boolean }) {
  const Component = prominent ? StatusTag : Status;
  return <Component kind={bookingKinds[status]}>{bookingStatusMeta[status].label}</Component>;
}

export function PaymentStatusBadge({ status }: { status: string }) {
  return <Status kind={paymentKinds[status] ?? "neutral"}>{paymentStatusMeta[status]?.label ?? status}</Status>;
}

export function EventOutcomeBadge({ outcome }: { outcome: string }) {
  const meta = eventOutcomeMeta[outcome];
  return (
    <Status kind={outcomeKinds[outcome] ?? "neutral"} title={meta?.help}>
      {meta?.label ?? outcome}
    </Status>
  );
}

export function DeliveryCountBadge({ count }: { count: number }) {
  if (count <= 1) return null;
  return (
    <span
      title="La même notification a été reçue plusieurs fois ; elle n'a été traitée qu'une fois."
      className="inline-flex items-center gap-1.5 rounded-md bg-subtle px-2 py-1 text-[12px] font-medium whitespace-nowrap text-ink-2"
    >
      <Copy className="size-3.5" aria-hidden />
      Reçue {count} fois
    </span>
  );
}
