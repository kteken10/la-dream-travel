"use server";

import { refresh } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { authorize } from "@/modules/auth";
import {
  acceptRequestPrice,
  cancelTravelRequest,
  createTravelRequest,
  decideTravelRequest,
  payTravelRequest,
  updateMember,
} from "@/modules/b2b";
import type { RequestInput } from "@/modules/b2b/domain/requests";
import { AppError, ok, toActionError, type ActionResult } from "@/shared/errors";

/**
 * Actions de l'espace entreprise. `authorize` refuse tôt avec un message clair (niveau 2) ;
 * la fonction SQL appelée ensuite revérifie tout pour de bon (niveau 3).
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFERENCE = /^DV-\d{4,}$/;

function checkReference(reference: string) {
  if (!REFERENCE.test(reference)) throw new AppError("not_found", "Demande introuvable.");
}

export type CreateRequestState = { errors?: Record<string, string>; message?: string };

export async function createRequestAction(offerId: string, input: RequestInput): Promise<CreateRequestState> {
  let reference: string;
  try {
    const user = await authorize("travel_request.create");
    if (!UUID.test(offerId)) throw new AppError("not_found", "Offre introuvable.");
    const result = await createTravelRequest(user, offerId, input);
    if (!result.ok) return { errors: result.errors };
    reference = result.reference;
  } catch (error) {
    unstable_rethrow(error);
    const r = toActionError(error);
    return { message: r.ok ? undefined : r.error.message };
  }
  redirect(`/entreprise/demandes/${reference}?envoyee=1`);
}

export async function decideRequestAction(reference: string, approve: boolean, comment: string): Promise<ActionResult<{ status: string }>> {
  try {
    const user = await authorize("travel_request.decide");
    checkReference(reference);
    const text = comment.trim();
    if (!approve && text.length < 3) throw new AppError("validation", "Indiquez le motif du refus : il est transmis au demandeur.");
    if (text.length > 500) throw new AppError("validation", "Commentaire trop long (500 caractères au plus).");
    const status = await decideTravelRequest(user, reference, approve, text || null);
    refresh();
    return ok({ status });
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

export async function acceptPriceAction(reference: string): Promise<ActionResult> {
  try {
    const user = await authorize("travel_request.create");
    checkReference(reference);
    await acceptRequestPrice(user, reference);
    refresh();
    return ok(undefined);
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

export async function cancelRequestAction(reference: string): Promise<ActionResult> {
  try {
    const user = await authorize("travel_request.cancel_own");
    checkReference(reference);
    await cancelTravelRequest(user, reference);
    refresh();
    return ok(undefined);
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}

export async function payRequestAction(reference: string): Promise<ActionResult<never>> {
  let url: string;
  try {
    const user = await authorize("org.pay");
    checkReference(reference);
    ({ url } = await payTravelRequest(user, reference));
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
  redirect(url);
}

export async function updateMemberAction(input: { membershipId: string; role: string; limit: string; active: boolean }): Promise<ActionResult> {
  try {
    const user = await authorize("org.members.manage");
    if (!UUID.test(input.membershipId)) throw new AppError("validation", "Membre inconnu.");
    if (!["org_admin", "manager", "collaborator"].includes(input.role)) throw new AppError("validation", "Rôle inconnu.");
    const raw = input.limit.trim().replace(/[\s  €]/g, "").replace(",", ".");
    let limitCents: number | null = null;
    if (raw) {
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) throw new AppError("validation", "Plafond invalide : un montant positif, ou vide pour aucun plafond.");
      limitCents = Math.round(Number(raw) * 100);
    }
    await updateMember(user, input.membershipId, { role: input.role, approvalLimitCents: limitCents, active: input.active });
    refresh();
    return ok(undefined);
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error);
  }
}
