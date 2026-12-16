"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { grantGuestAccess, lookupBooking } from "@/modules/booking";
import { db } from "@/shared/db";
import { allow } from "@/shared/rate-limit";

export type LookupState = { error?: string; reference?: string; email?: string };

const schema = z.object({
  reference: z.string().trim().toUpperCase().regex(/^RES-\d{3,}$/, "Référence au format RES-123"),
  email: z.email("Adresse email invalide"),
});

/** Même réponse que la référence existe ou non : impossible d'énumérer les réservations (docs/05 §5.5). */
const NOT_FOUND = "Aucune réservation ne correspond à cette référence et à cet email.";

export async function lookupBookingAction(_prev: LookupState, form: FormData): Promise<LookupState> {
  const input = { reference: String(form.get("reference") ?? ""), email: String(form.get("email") ?? "") };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ...input, error: parsed.error.issues[0]!.message };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allow(`lookup:${ip}`, 8, 10 * 60_000)) return { ...input, error: "Trop de tentatives. Réessayez dans quelques minutes." };

  const id = await lookupBooking(db(), parsed.data.reference, parsed.data.email);
  if (!id) return { ...input, error: NOT_FOUND };
  await grantGuestAccess(id);
  redirect(`/reservation/${parsed.data.reference}`);
}
