import { afterAll, describe, expect, it } from "vitest";
import { applyEvent, bookingStatus, createBooking, openCheckout, sql } from "../support/test-db";

/**
 * Facturation (docs/04-facturation.md) rejouée contre les vraies fonctions SQL : numérotation sans trou sous concurrence,
 * immutabilité, avoirs, remboursements et rapprochement. Chaque test crée ses propres réservations ;
 * les numéros sont partagés avec les autres fichiers, donc aucun test ne suppose un numéro absolu.
 */
afterAll(() => sql.end());

const uid = () => Math.random().toString(36).slice(2, 10);
const year = new Date().getFullYear(); // L'heure de Paris ne change d'année qu'à la Saint-Sylvestre : sans effet ici.

type Doc = { id: string; display_number: string; kind: string; number: number; total_cents: number; cause: string; corrects_invoice_id: string | null; replaces_invoice_id: string | null; refund_id: string | null };

/** Réservation payée par la voie normale : la notification du prestataire, qui émet la facture. */
async function paidBooking(amountCents = 49_500) {
  const b = await createBooking({ amountCents, email: "client@example.com" });
  await openCheckout(b.id, `cs_${uid()}`);
  const pi = `pi_${uid()}`;
  const r = await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: pi, amountCents });
  expect(r.booking_status).toBe("paid");
  const [payment] = await sql<{ id: string }[]>`select id from public.payments where booking_id = ${b.id} and status = 'succeeded'`;
  return { ...b, paymentId: payment!.id, pi };
}

const documentsOf = (bookingId: string) =>
  sql<Doc[]>`select id, display_number, kind, number, total_cents, cause, corrects_invoice_id, replaces_invoice_id, refund_id
               from public.invoices where booking_id = ${bookingId} order by issued_at, series`;

async function refund(paymentId: string, amountCents: number, reason = "Geste commercial") {
  const [r] = await sql<{ id: string }[]>`select id from app.begin_refund(${paymentId}, ${amountCents}, ${reason})`;
  const [done] = await sql<{ refund_status: string; booking_status: string; credit_note: string | null }[]>`
    select * from app.complete_refund(${r!.id}, ${`re_${uid()}`}, true)`;
  return { refundId: r!.id, ...done! };
}

async function chain(series: "F" | "AV") {
  const [row] = await sql<{ documents: number; valid: boolean; first_invalid: string | null; problem: string | null }[]>`
    select * from app.verify_invoice_chain(${series}, ${year})`;
  return row!;
}

describe("émission au paiement", () => {
  it("émet la facture dans la même transaction que le passage à « Payée », figée et chaînée", async () => {
    const b = await paidBooking(49_500);
    const docs = await documentsOf(b.id);
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ kind: "invoice", total_cents: 49_500, cause: "payment" });
    expect(docs[0]!.display_number).toMatch(new RegExp(`^F-${year}-\\d{6}$`));

    const lines = await sql`select quantity, unit_amount_cents, total_cents from public.invoice_lines where invoice_id = ${docs[0]!.id}`;
    expect(lines.reduce((s, l) => s + Number(l.total_cents), 0)).toBe(49_500);

    const [log] = await sql`select actor_type, data from public.audit_logs where entity_id = ${b.id} and action = 'invoice.issued'`;
    expect(log).toMatchObject({ actor_type: "provider", data: { number: docs[0]!.display_number, cause: "payment" } });
    const [event] = await sql`select payload from public.domain_events where type = 'invoice.issued' and aggregate_id = ${docs[0]!.id}`;
    expect(event!.payload).toMatchObject({ number: docs[0]!.display_number, booking_reference: b.reference, total_cents: 49_500 });
  });

  it("ne refacture pas une notification reçue deux fois", async () => {
    const b = await createBooking({ amountCents: 30_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    const event = { eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 30_000 };
    await applyEvent(event);
    await applyEvent(event);
    expect(await documentsOf(b.id)).toHaveLength(1);
  });

  it("n'émet rien quand le montant reçu diffère : la réservation attend une décision", async () => {
    const b = await createBooking({ amountCents: 45_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 40_000 });
    expect((await bookingStatus(b.id)).status).toBe("needs_review");
    expect(await documentsOf(b.id)).toHaveLength(0);
  });
});

describe("numérotation sans trou (R-FACT-1)", () => {
  it("20 paiements simultanés reçoivent 20 numéros consécutifs, sans doublon", async () => {
    const bookings = await Promise.all(Array.from({ length: 20 }, () => createBooking({ amountCents: 10_000 })));
    await Promise.all(bookings.map((b) => openCheckout(b.id, `cs_${uid()}`)));
    await Promise.all(bookings.map((b) =>
      applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 10_000 })));
    const numbers = (await sql<{ number: number }[]>`
      select number from public.invoices where booking_id = any(${bookings.map((b) => b.id)}) order by number`).map((r) => r.number);
    expect(numbers).toHaveLength(20);
    expect(numbers.at(-1)! - numbers[0]!).toBe(19); // 20 numéros distincts sur 20 valeurs : consécutifs
    expect(await chain("F")).toMatchObject({ valid: true });
  });

  it("une émission annulée ne consomme pas de numéro", async () => {
    const [before] = await sql<{ last_number: number }[]>`select last_number from public.document_counters where series = 'F' and year = ${year}`;
    const b = await createBooking({ amountCents: 12_000, status: "paid" });
    await sql.begin(async (tx) => {
      await tx`select app.issue_invoice(${b.id})`;
      throw new Error("rollback");
    }).catch(() => {});
    const [after] = await sql<{ last_number: number }[]>`select last_number from public.document_counters where series = 'F' and year = ${year}`;
    expect(after!.last_number).toBe(before!.last_number);
    const [doc] = await sql<{ number: number }[]>`select number from app.issue_invoice(${b.id})`;
    expect(doc!.number).toBe(before!.last_number + 1);
  });

  it("refuse de faire reculer ou sauter le compteur", async () => {
    await expect(sql`update public.document_counters set last_number = last_number - 1 where series = 'F' and year = ${year}`)
      .rejects.toThrow(/n'avance que d'un numéro/);
    await expect(sql`update public.document_counters set last_number = last_number + 2 where series = 'F' and year = ${year}`)
      .rejects.toThrow(/n'avance que d'un numéro/);
    await expect(sql`delete from public.document_counters where series = 'F'`).rejects.toThrow(/suppression interdite/);
  });
});

describe("immutabilité (R-FACT-2)", () => {
  it("refuse toute modification ou suppression, même au propriétaire des tables", async () => {
    const b = await paidBooking(20_000);
    const [doc] = await documentsOf(b.id);
    await expect(sql`update public.invoices set total_cents = 1 where id = ${doc!.id}`).rejects.toThrow(/Document émis : modification interdite/);
    await expect(sql`delete from public.invoices where id = ${doc!.id}`).rejects.toThrow(/Document émis : modification interdite/);
    await expect(sql`update public.invoice_lines set label = 'x' where invoice_id = ${doc!.id}`).rejects.toThrow(/modification interdite/);
    await expect(sql`truncate public.invoice_lines`).rejects.toThrow(/modification interdite/);
  });

  it("retire l'écriture aux rôles applicatifs, clé de service comprise", async () => {
    for (const role of ["authenticated", "service_role"]) {
      await expect(sql.begin(async (tx) => {
        await tx.unsafe(`set local role ${role}`);
        await tx`update public.invoices set total_cents = 1`;
      })).rejects.toThrow(/permission denied/);
      await expect(sql.begin(async (tx) => {
        await tx.unsafe(`set local role ${role}`);
        await tx`select app.issue_invoice(gen_random_uuid())`;
      })).rejects.toThrow(/permission denied/);
    }
  });

  it("détecte une altération faite en contournant les déclencheurs", async () => {
    const b = await paidBooking(21_000);
    const [doc] = await documentsOf(b.id);
    // Seul un superutilisateur peut désactiver un déclencheur ; tout est annulé à la fin du test.
    const verdict = await sql.begin(async (tx) => {
      await tx`alter table public.invoices disable trigger invoices_immutable`;
      await tx`update public.invoices set total_cents = 1 where id = ${doc!.id}`;
      const [row] = await tx`select * from app.verify_invoice_chain('F', ${year})`;
      throw Object.assign(new Error("rollback"), { row });
    }).catch((e: { row?: unknown }) => e.row);
    expect(verdict).toMatchObject({ valid: false, first_invalid: doc!.display_number, problem: "Contenu ou chaînage modifié après émission" });
    expect(await chain("F")).toMatchObject({ valid: true });
  });
});

describe("avoirs et remboursements (R-FACT-3, R-FACT-5)", () => {
  it("un remboursement partiel émet un avoir du même montant, lié à la facture et au remboursement", async () => {
    const b = await paidBooking(49_500);
    const r = await refund(b.paymentId, 10_000);
    expect(r).toMatchObject({ refund_status: "succeeded", booking_status: "partially_refunded" });
    const docs = await documentsOf(b.id);
    expect(docs).toHaveLength(2);
    expect(docs[1]).toMatchObject({ kind: "credit_note", total_cents: 10_000, corrects_invoice_id: docs[0]!.id, refund_id: r.refundId, cause: "refund" });
    expect(docs[1]!.display_number).toBe(r.credit_note);
    expect(docs[1]!.display_number).toMatch(new RegExp(`^AV-${year}-\\d{6}$`));
    const [ledger] = await sql`select * from app.booking_ledger(${b.id})`;
    expect(ledger).toEqual({ collected_cents: 49_500, refunded_cents: 10_000, invoiced_cents: 49_500, credited_cents: 10_000 });
  });

  it("le cumul des avoirs ne dépasse jamais le facturé, et le solde remboursé clôt la réservation", async () => {
    const b = await paidBooking(30_000);
    await refund(b.paymentId, 10_000);
    await expect(sql`select app.begin_refund(${b.paymentId}, 20_001, 'Trop')`).rejects.toThrow(/remboursables au plus/);
    const [doc] = await documentsOf(b.id);
    await expect(sql`select app.issue_credit_note(${doc!.id}, 20_001, 'Trop')`).rejects.toThrow(/Avoir impossible/);
    const last = await refund(b.paymentId, 20_000);
    expect(last.booking_status).toBe("refunded");
    const credited = (await documentsOf(b.id)).filter((d) => d.kind === "credit_note").reduce((s, d) => s + d.total_cents, 0);
    expect(credited).toBe(30_000);
  });

  it("deux remboursements simultanés ne dépassent pas l'encaissé", async () => {
    const b = await paidBooking(10_000);
    const results = await Promise.allSettled([1, 2].map(() => sql`select app.begin_refund(${b.paymentId}, 7_000, 'Concurrence')`));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("rembourser un double encaissement n'émet pas d'avoir et rend la réservation à son état réglé", async () => {
    const b = await paidBooking(25_000);
    await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 25_000 });
    expect((await bookingStatus(b.id)).status).toBe("needs_review");
    const [second] = await sql<{ id: string }[]>`
      select id from public.payments where booking_id = ${b.id} and status = 'succeeded' and id <> ${b.paymentId}`;
    const r = await refund(second!.id, 25_000, "Double paiement");
    expect(r).toMatchObject({ booking_status: "paid", credit_note: null });
    expect(await documentsOf(b.id)).toHaveLength(1);
  });

  it("rembourser un montant non conforme ne crée aucun document : rien n'était facturé", async () => {
    const b = await createBooking({ amountCents: 45_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 40_000 });
    const [payment] = await sql<{ id: string }[]>`select id from public.payments where booking_id = ${b.id} and status = 'succeeded'`;
    const r = await refund(payment!.id, 40_000, "Montant non conforme");
    expect(r).toMatchObject({ booking_status: "refunded", credit_note: null });
    expect(await documentsOf(b.id)).toHaveLength(0);
  });

  it("une réponse du prestataire reçue deux fois n'est appliquée qu'une fois", async () => {
    const b = await paidBooking(15_000);
    const [r] = await sql<{ id: string }[]>`select id from app.begin_refund(${b.paymentId}, 5_000, 'Geste commercial')`;
    await sql`select * from app.complete_refund(${r!.id}, 're_once', true)`;
    await sql`select * from app.complete_refund(${r!.id}, 're_once', true)`;
    const [payment] = await sql`select refunded_cents from public.payments where id = ${b.paymentId}`;
    expect(payment!.refunded_cents).toBe(5_000);
    expect((await documentsOf(b.id)).filter((d) => d.kind === "credit_note")).toHaveLength(1);
  });
});

describe("décisions et corrections tracées (R-FACT-4)", () => {
  it("un agent valide un paiement conforme reçu après expiration : réglée puis facturée", async () => {
    const b = await createBooking({ amountCents: 18_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    await sql`update public.bookings set status = 'expired' where id = ${b.id}`;
    await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 18_000 });
    expect((await bookingStatus(b.id)).status).toBe("needs_review");
    await expect(sql`select app.accept_review(${b.id}, '')`).rejects.toThrow(/motif/);
    await sql`select app.accept_review(${b.id}, 'Client joint par téléphone, vol toujours disponible')`;
    expect((await bookingStatus(b.id)).status).toBe("paid");
    expect(await documentsOf(b.id)).toMatchObject([{ kind: "invoice", cause: "agent_decision" }]);
  });

  it("refuse de valider un encaissement qui ne correspond pas au montant attendu", async () => {
    const b = await createBooking({ amountCents: 45_000 });
    await openCheckout(b.id, `cs_${uid()}`);
    await applyEvent({ eventId: `evt_${uid()}`, type: "payment_intent.succeeded", bookingId: b.id, paymentIntentId: `pi_${uid()}`, amountCents: 40_000 });
    await expect(sql`select app.accept_review(${b.id}, 'Validation')`).rejects.toThrow(/remboursez l'écart/);
  });

  it("corrige une facture par un avoir total puis une facture de remplacement, sans rien réécrire", async () => {
    const b = await paidBooking(33_000);
    const [original] = await documentsOf(b.id);
    await sql`select app.correct_invoice(${original!.id}, 'Société Exemple SAS', 'compta@example.com', 'Raison sociale manquante')`;
    const docs = await documentsOf(b.id);
    expect(docs.map((d) => [d.kind, d.cause, d.total_cents])).toEqual([
      ["invoice", "payment", 33_000],
      ["credit_note", "correction", 33_000],
      ["invoice", "correction", 33_000],
    ]);
    expect(docs[2]!.replaces_invoice_id).toBe(original!.id);
    const [replacement] = await sql`select bill_to from public.invoices where id = ${docs[2]!.id}`;
    expect(replacement!.bill_to).toMatchObject({ name: "Société Exemple SAS", email: "compta@example.com" });
    const [ledger] = await sql`select invoiced_cents - credited_cents as net from app.booking_ledger(${b.id})`;
    expect(ledger!.net).toBe(33_000);
    await expect(sql`select app.correct_invoice(${original!.id}, 'Autre', null, 'Encore')`).rejects.toThrow(/déjà été remplacée/);
    // Un remboursement ultérieur crédite la facture en vigueur, pas l'originale.
    const r = await refund(b.paymentId, 3_000);
    const [credit] = await sql`select corrects_invoice_id from public.invoices where display_number = ${r.credit_note}`;
    expect(credit!.corrects_invoice_id).toBe(docs[2]!.id);
  });

  it("garde les deux séries intègres après tous ces scénarios", async () => {
    expect(await chain("F")).toMatchObject({ valid: true });
    expect(await chain("AV")).toMatchObject({ valid: true });
  });
});

describe("service de remboursement (prestataire simulé par le test)", () => {
  it("une réponse perdue laisse la demande en cours ; la relance, avec la même clé, ne rembourse qu'une fois", async () => {
    const { refundPayment, retryRefund } = await import("@/modules/payments/application/refunds");
    const { AppError } = await import("@/shared/errors");
    const b = await paidBooking(40_000);
    const email = `admin-${uid()}@test.example`;
    const [admin] = await sql<{ id: string }[]>`insert into auth.users (id, email) values (gen_random_uuid(), ${email}) returning id`;
    await sql`insert into public.profiles (id, email, full_name, platform_role) values (${admin!.id}, ${email}, 'Admin test', 'platform_admin')`;
    const keys: string[] = [];
    const flaky = {
      id: "simulator" as const, label: "Test",
      createCheckout: async () => { throw new Error("inutile"); },
      expireCheckout: async () => {},
      refund: async (r: { idempotencyKey: string }) => {
        keys.push(r.idempotencyKey);
        if (keys.length === 1) throw new Error("réseau coupé");
        return { status: "succeeded" as const, providerRefundId: "re_flaky" };
      },
    };
    const actor = { type: "user" as const, id: admin!.id };
    const first = refundPayment({ paymentId: b.paymentId, amountCents: 15_000, reason: "Annulation", actor }, { sql, gatewayFor: () => flaky });
    await expect(first).rejects.toBeInstanceOf(AppError);
    const [pending] = await sql<{ id: string; status: string }[]>`select id, status from public.refunds where payment_id = ${b.paymentId}`;
    expect(pending!.status).toBe("pending");
    // Tant qu'elle est en cours, la demande bloque son montant : pas de second remboursement par-dessus.
    await expect(sql`select app.begin_refund(${b.paymentId}, 25_001, 'Trop')`).rejects.toThrow(/remboursables au plus/);

    const retried = await retryRefund(pending!.id, actor, { sql, gatewayFor: () => flaky });
    expect(retried).toMatchObject({ status: "succeeded", bookingStatus: "partially_refunded" });
    expect(retried.creditNote).toMatch(/^AV-/);
    expect(new Set(keys).size).toBe(1); // même clé d'idempotence aux deux appels
    await expect(retryRefund(pending!.id, actor, { sql, gatewayFor: () => flaky })).rejects.toThrow(/déjà conclu/);
  });
});
