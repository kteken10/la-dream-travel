import {
  Ban,
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  Copy,
  Info,
  PencilLine,
  TimerOff,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/surfaces";
import { eventOutcomeMeta, paymentStatusMeta } from "@/modules/backoffice/domain/history";
import { bookingStatusMeta, type BookingStatus, type StatusTone } from "@/modules/booking/domain/status";

/** Un statut n'est jamais porté par la couleur seule : icône + libellé, toujours. */
const bookingIcons: Record<BookingStatus, LucideIcon> = {
  draft: PencilLine,
  pending_payment: Clock,
  payment_failed: CircleX,
  paid: CircleCheck,
  confirmed: BadgeCheck,
  needs_review: TriangleAlert,
  expired: TimerOff,
  cancelled: Ban,
  partially_refunded: Undo2,
  refunded: Undo2,
};

const toneIcons: Record<StatusTone, LucideIcon> = {
  neutral: CircleDashed,
  accent: Info,
  success: CircleCheck,
  warning: Clock,
  danger: CircleAlert,
  info: Info,
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const meta = bookingStatusMeta[status];
  const Icon = bookingIcons[status];
  return (
    <Badge tone={meta.tone}>
      <Icon aria-hidden />
      {meta.label}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const meta = paymentStatusMeta[status] ?? { label: status, tone: "neutral" as const };
  const Icon = toneIcons[meta.tone];
  return (
    <Badge tone={meta.tone}>
      <Icon aria-hidden />
      {meta.label}
    </Badge>
  );
}

export function EventOutcomeBadge({ outcome }: { outcome: string }) {
  const meta = eventOutcomeMeta[outcome] ?? { label: outcome, tone: "neutral" as const, help: "" };
  const Icon = outcome === "orphan" ? CircleAlert : toneIcons[meta.tone];
  return (
    <Badge tone={meta.tone} title={meta.help}>
      <Icon aria-hidden />
      {meta.label}
    </Badge>
  );
}

export function DeliveryCountBadge({ count }: { count: number }) {
  if (count <= 1) return null;
  return (
    <Badge tone="neutral" title="La même notification a été reçue plusieurs fois ; elle n'a été traitée qu'une fois.">
      <Copy aria-hidden />
      Reçue {count} fois
    </Badge>
  );
}
