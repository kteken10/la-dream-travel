import "server-only";
import { db, withSystem, type Actor, type Sql } from "@/shared/db";
import { asBusinessError } from "@/shared/db-errors";
import { verifyChains, type ChainStatus } from "./queries";

/**
 * Corrige la facturation sans réécrire : avoir total de la facture, puis facture de remplacement
 * aux bonnes coordonnées, dans une seule transaction (docs/04-facturation.md).
 */
export async function correctInvoice(
  input: { invoiceId: string; billToName: string; billToEmail: string | null; reason: string; actor: Extract<Actor, { type: "user" }> },
  sql: Sql = db(),
) {
  const [doc] = await withSystem(
    { ...input.actor, reason: input.reason },
    (tx) => tx<{ display_number: string }[]>`
      select display_number from app.correct_invoice(${input.invoiceId}, ${input.billToName}, ${input.billToEmail}, ${input.reason})`,
    sql,
  ).catch((e) => asBusinessError(e, ["already_replaced", "already_credited", "invalid_bill_to", "reason_required", "over_credit"]));
  return { replacementNumber: doc!.display_number };
}

/** Vérification demandée par un agent : le résultat est inscrit au journal, avec son auteur. */
export async function verifyChainsAs(actor: Extract<Actor, { type: "user" }>, sql: Sql = db()): Promise<ChainStatus[]> {
  const chains = await verifyChains(sql);
  const valid = chains.every((c) => c.valid);
  await withSystem(actor, (tx) => tx`
    insert into public.audit_logs (actor_type, actor_id, action, entity_type, entity_label, severity, data)
    values ('user', ${actor.id}, 'invoice.chain_verified', 'invoice_chain', ${chains.map((c) => `${c.series}-${c.year}`).join(", ") || null},
            ${valid ? "info" : "error"}, ${tx.json({ chains: chains.map((c) => ({ series: c.series, year: c.year, documents: c.documents, valid: c.valid, first_invalid: c.firstInvalid })) })})`, sql);
  return chains;
}
