import { Status, StatusTag, type StatusKind } from "@/components/ui/status";
import { requestStatusLabels, type TravelRequestStatus } from "@/modules/b2b/domain/requests";

/** Même grammaire que les réservations : la forme du glyphe dit où en est la demande. */
const kinds: Record<TravelRequestStatus, StatusKind> = {
  pending_approval: "waiting",
  price_changed: "attention",
  approved: "secured",
  booked: "done",
  rejected: "failed",
  cancelled: "closed",
  expired: "expired",
};

export function RequestStatus({ status, prominent }: { status: TravelRequestStatus; prominent?: boolean }) {
  const Comp = prominent ? StatusTag : Status;
  return <Comp kind={kinds[status]}>{requestStatusLabels[status]}</Comp>;
}
