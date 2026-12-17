import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyEvent, sql } from "../support/test-db";

/**
 * Preuve de l'isolation entre entreprises et des droits (docs/02-donnees-et-securite.md), rejouée contre la vraie base :
 * les lectures passent sous le rôle `authenticated` avec la session de l'utilisateur (RLS active),
 * les écritures par les fonctions SQL qui revérifient tout à partir de auth.uid().
 */
afterAll(() => sql.end());

type Role = "org_admin" | "manager" | "collaborator";
type Account = { id: string; membershipId: string | null };

/** Exécute `fn` exactement comme le serveur le fait pour un utilisateur connecté (withUser). */
async function as<T>(user: Account | { id: string }, fn: (tx: typeof sql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user.id, role: "authenticated" })}, true)`;
    await tx`set local role authenticated`;
    return fn(tx as unknown as typeof sql);
  }) as Promise<T>;
}

async function account(orgId: string | null, role: Role | null, opts: { limitCents?: number; platformRole?: "agent" } = {}): Promise<Account> {
  const id = randomUUID();
  const email = `${id.slice(0, 8)}@test.example`;
  await sql`insert into auth.users (id, email) values (${id}, ${email})`;
  await sql`insert into public.profiles (id, email, full_name, platform_role) values (${id}, ${email}, ${`Compte ${id.slice(0, 4)}`}, ${opts.platformRole ?? null})`;
  if (!orgId || !role) return { id, membershipId: null };
  const [m] = await sql<{ id: string }[]>`
    insert into public.memberships (org_id, user_id, role, approval_limit_cents) values (${orgId}, ${id}, ${role}, ${opts.limitCents ?? null}) returning id`;
  return { id, membershipId: m!.id };
}

async function org(name: string) {
  const [row] = await sql<{ id: string }[]>`insert into public.organizations (name, slug) values (${name}, ${`${name.toLowerCase().replace(/\W+/g, "-")}-${randomUUID().slice(0, 6)}`}) returning id`;
  return row!.id;
}

/** Offre enregistrée comme après une recherche : 1 adulte, fournisseur de démonstration. */
async function offer(totalCents = 49_500, marginCents = 3_215) {
  const [search] = await sql<{ id: string }[]>`
    insert into public.flight_searches (query, expires_at)
    values (${sql.json({ origin: "PAR", destination: "LIS", departureDate: "2027-01-12", passengers: { adults: 1, children: 0, infants: 0 }, cabin: "economy" })},
            now() + interval '1 day') returning id`;
  const [o] = await sql<{ id: string }[]>`
    insert into public.flight_offers (search_id, provider, provider_offer_id, itinerary, provider_passengers,
                                      provider_amount_cents, margin_cents, total_cents, expires_at)
    values (${search!.id}, 'demo', ${`demo_${randomUUID()}`}, ${sql.json({ owner: { iata: "X1", name: "Azur Démo" }, slices: [] })},
            ${sql.json([{ id: "pas_1", type: "adult" }])}, ${totalCents - marginCents}, ${marginCents}, ${totalCents}, now() + interval '1 day')
    returning id`;
  return o!.id;
}

const traveler = { title: "ms", givenName: "Léa", familyName: "Fontaine", bornOn: "1990-04-02" };

async function createRequest(user: Account, offerId?: string) {
  const id = offerId ?? (await offer());
  const [row] = await as(user, (tx) => tx<{ id: string; status: string; total_cents: number }[]>`
    select id, status, total_cents from app.create_travel_request(${id}, ${sql.json(traveler)}, 'Rendez-vous client à Lisbonne')`);
  return row!;
}

const decide = (user: Account, requestId: string, approve: boolean, quote: { total: number; margin: number } | null, comment: string | null = null) =>
  as(user, (tx) => tx<{ status: string }[]>`
    select app.decide_travel_request(${requestId}, ${approve}, ${comment}, ${quote?.total ?? null}, ${quote ? quote.total - quote.margin : null}, ${quote?.margin ?? null}) as status`)
    .then((r) => r[0]!.status);

const unchanged = { total: 49_500, margin: 3_215 };

let horizon: string, nordlys: string;
let hAdmin: Account, hManager: Account, hCollab: Account, hCollab2: Account, nManager: Account, nCollab: Account, agent: Account;

beforeAll(async () => {
  horizon = await org("Atelier Horizon");
  nordlys = await org("Nordlys Conseil");
  hAdmin = await account(horizon, "org_admin");
  hManager = await account(horizon, "manager", { limitCents: 150_000 });
  hCollab = await account(horizon, "collaborator");
  hCollab2 = await account(horizon, "collaborator");
  nManager = await account(nordlys, "manager");
  nCollab = await account(nordlys, "collaborator");
  agent = await account(null, null, { platformRole: "agent" });
});

describe("isolation entre entreprises (R-B2B-1)", () => {
  it("un manager d'Atelier Horizon ne lit aucune demande de Nordlys Conseil", async () => {
    await createRequest(nCollab);
    await createRequest(hCollab);
    const seen = await as(hManager, (tx) => tx`select org_id from public.travel_requests`);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((r) => r.org_id === horizon)).toBe(true);
    const direct = await as(hManager, (tx) => tx`select id from public.travel_requests where org_id = ${nordlys}`);
    expect(direct).toHaveLength(0);
  });

  it("un manager d'Atelier Horizon ne peut pas décider d'une demande de Nordlys Conseil, même en appelant la base", async () => {
    const r = await createRequest(nCollab);
    await expect(decide(hManager, r.id, true, unchanged)).rejects.toMatchObject({ code: "42501", hint: "forbidden" });
    const [after] = await sql`select status from public.travel_requests where id = ${r.id}`;
    expect(after!.status).toBe("pending_approval");
  });

  it("ne laisse voir ni les réservations, ni les factures, ni l'historique d'une autre entreprise", async () => {
    const r = await createRequest(nCollab);
    await decide(nManager, r.id, true, unchanged);
    const [booking] = await as(nManager, (tx) => tx<{ id: string }[]>`select app.book_travel_request(${r.id}) as id`);
    await applyEvent({ eventId: `evt_${randomUUID()}`, type: "payment_intent.succeeded", bookingId: booking!.id, paymentIntentId: `pi_${randomUUID()}`, amountCents: 49_500 });
    expect(await as(nManager, (tx) => tx`select id from public.invoices where booking_id = ${booking!.id}`)).toHaveLength(1);
    expect(await as(hManager, (tx) => tx`select id from public.bookings where id = ${booking!.id}`)).toHaveLength(0);
    expect(await as(hManager, (tx) => tx`select id from public.invoices where booking_id = ${booking!.id}`)).toHaveLength(0);
    expect(await as(hAdmin, (tx) => tx`select id from public.audit_logs where entity_id = ${r.id}`)).toHaveLength(0);
    expect(await as(hAdmin, (tx) => tx`select id from public.memberships where org_id = ${nordlys}`)).toHaveLength(0);
  });

  it("le personnel de l'agence voit les demandes de toutes les entreprises (support)", async () => {
    const orgs = await as(agent, (tx) => tx<{ org_id: string }[]>`select distinct org_id from public.travel_requests`);
    expect(orgs.map((o) => o.org_id).sort()).toEqual([horizon, nordlys].sort());
  });
});

describe("droits dans une même entreprise (R-B2B-2)", () => {
  it("un collaborateur ne lit que ses propres demandes", async () => {
    const mine = await createRequest(hCollab);
    await createRequest(hCollab2);
    const seen = await as(hCollab, (tx) => tx<{ id: string; requester_id: string }[]>`select id, requester_id from public.travel_requests`);
    expect(seen.map((r) => r.id)).toContain(mine.id);
    expect(seen.every((r) => r.requester_id === hCollab.id)).toBe(true);
  });

  it("un collaborateur ne peut pas approuver une demande", async () => {
    const r = await createRequest(hCollab2);
    await expect(decide(hCollab, r.id, true, unchanged)).rejects.toMatchObject({ code: "42501" });
  });

  it("un manager ne peut pas approuver sa propre demande", async () => {
    const r = await createRequest(hManager);
    await expect(decide(hManager, r.id, true, unchanged)).rejects.toThrow(/propre demande/);
    expect(await decide(hAdmin, r.id, true, unchanged)).toBe("approved");
  });

  it("un manager ne peut pas approuver au-delà de son plafond", async () => {
    const r = await createRequest(hCollab, await offer(180_000, 9_000));
    await expect(decide(hManager, r.id, true, { total: 180_000, margin: 9_000 })).rejects.toMatchObject({ hint: "approval_limit_exceeded" });
    expect(await decide(hAdmin, r.id, true, { total: 180_000, margin: 9_000 })).toBe("approved"); // sans plafond
  });

  it("aucune écriture directe : statut de réservation, demande ou membre", async () => {
    const r = await createRequest(hCollab);
    await expect(as(hManager, (tx) => tx`update public.travel_requests set status = 'approved' where id = ${r.id}`)).rejects.toThrow(/permission denied/);
    await expect(as(hManager, (tx) => tx`update public.bookings set status = 'paid'`)).rejects.toThrow(/permission denied/);
    await expect(as(hAdmin, (tx) => tx`update public.memberships set role = 'org_admin'`)).rejects.toThrow(/permission denied/);
    await expect(as(hCollab, (tx) => tx`insert into public.travel_requests (org_id, requester_id, traveler, offer_snapshot, total_cents, justification, status)
      values (${horizon}, ${hCollab.id}, '{}', '{}', 1, 'xxx', 'approved')`)).rejects.toThrow(/permission denied/);
  });

  it("un compte sans entreprise ne peut rien demander", async () => {
    await expect(createRequest(agent)).rejects.toMatchObject({ code: "42501" });
  });
});

describe("cycle d'une demande (docs/03-reservations-et-paiements.md, R-B2B-3, R-B2B-4)", () => {
  it("refus : motif obligatoire, décideur et date enregistrés, historique lisible par l'auteur", async () => {
    const r = await createRequest(hCollab);
    await expect(decide(hManager, r.id, false, null, "")).rejects.toMatchObject({ hint: "reason_required" });
    expect(await decide(hManager, r.id, false, null, "Déplacement non prioritaire ce trimestre")).toBe("rejected");
    const [row] = await sql`select decided_by, decision_comment from public.travel_requests where id = ${r.id}`;
    expect(row).toMatchObject({ decided_by: hManager.id, decision_comment: "Déplacement non prioritaire ce trimestre" });
    const history = await as(hCollab, (tx) => tx<{ from_status: string | null; to_status: string; actor_id: string; data: { reason?: string } }[]>`
      select from_status, to_status, actor_id, data from public.audit_logs where entity_id = ${r.id} order by id`);
    expect(history.map((h) => [h.from_status, h.to_status, h.actor_id])).toEqual([
      [null, "pending_approval", hCollab.id],
      ["pending_approval", "rejected", hManager.id],
    ]);
    expect(history[1]!.data.reason).toBe("Déplacement non prioritaire ce trimestre");
  });

  it("prix revérifié à l'approbation : « prix modifié », l'auteur accepte, puis nouvelle approbation", async () => {
    const r = await createRequest(hCollab);
    expect(await decide(hManager, r.id, true, { total: 56_000, margin: 3_500 })).toBe("price_changed");
    const [changed] = await sql`select total_cents, previous_total_cents, decided_by from public.travel_requests where id = ${r.id}`;
    expect(changed).toMatchObject({ total_cents: 56_000, previous_total_cents: 49_500, decided_by: null });
    await expect(as(hCollab2, (tx) => tx`select app.accept_travel_request_price(${r.id})`)).rejects.toMatchObject({ code: "42501" });
    await as(hCollab, (tx) => tx`select app.accept_travel_request_price(${r.id})`);
    expect(await decide(hManager, r.id, true, { total: 56_000, margin: 3_500 })).toBe("approved");
  });

  it("offre disparue à l'approbation : la demande expire, rien n'est approuvé", async () => {
    const r = await createRequest(hCollab);
    expect(await decide(hManager, r.id, true, null)).toBe("expired");
  });

  it("seul l'auteur annule, et seulement avant la décision", async () => {
    const r = await createRequest(hCollab);
    await expect(as(hCollab2, (tx) => tx`select app.cancel_travel_request(${r.id})`)).rejects.toMatchObject({ code: "42501" });
    await as(hCollab, (tx) => tx`select app.cancel_travel_request(${r.id})`);
    await expect(as(hCollab, (tx) => tx`select app.cancel_travel_request(${r.id})`)).rejects.toMatchObject({ hint: "not_cancellable" });
  });

  it("paiement par l'entreprise : réservation B2B au prix approuvé, puis « Réservée » et facturée au paiement", async () => {
    const r = await createRequest(hCollab);
    await expect(as(hManager, (tx) => tx`select app.book_travel_request(${r.id})`)).rejects.toMatchObject({ hint: "not_approved" });
    await decide(hManager, r.id, true, unchanged);
    await expect(as(hCollab, (tx) => tx`select app.book_travel_request(${r.id})`)).rejects.toMatchObject({ code: "42501" });
    const [first] = await as(hManager, (tx) => tx<{ id: string }[]>`select app.book_travel_request(${r.id}) as id`);
    const [again] = await as(hManager, (tx) => tx<{ id: string }[]>`select app.book_travel_request(${r.id}) as id`);
    expect(again!.id).toBe(first!.id); // idempotent
    const [booking] = await sql`select channel, org_id, status, amount_cents, customer_name from public.bookings where id = ${first!.id}`;
    expect(booking).toMatchObject({ channel: "b2b", org_id: horizon, status: "pending_payment", amount_cents: 49_500, customer_name: "Léa Fontaine" });
    expect(await sql`select type, given_name from public.passengers where booking_id = ${first!.id}`).toEqual([{ type: "adult", given_name: "Léa" }]);

    await applyEvent({ eventId: `evt_${randomUUID()}`, type: "payment_intent.succeeded", bookingId: first!.id, paymentIntentId: `pi_${randomUUID()}`, amountCents: 49_500 });
    const [request] = await sql`select status from public.travel_requests where id = ${r.id}`;
    expect(request!.status).toBe("booked");
    expect(await as(hManager, (tx) => tx`select display_number from public.invoices where booking_id = ${first!.id}`)).toHaveLength(1);
    expect(await as(hCollab, (tx) => tx`select id from public.invoices where booking_id = ${first!.id}`)).toHaveLength(0); // factures : encadrants
  });
});

describe("gestion des membres (US-41)", () => {
  it("seul l'administrateur de l'entreprise change un rôle ou un plafond, jamais dans une autre entreprise", async () => {
    const target = await account(horizon, "collaborator");
    await expect(as(hManager, (tx) => tx`select app.update_membership(${target.membershipId}, 'manager', 50000, true)`)).rejects.toMatchObject({ code: "42501" });
    const nordlysAdmin = await account(nordlys, "org_admin");
    await expect(as(nordlysAdmin, (tx) => tx`select app.update_membership(${target.membershipId}, 'manager', 50000, true)`)).rejects.toMatchObject({ code: "42501" });
    await as(hAdmin, (tx) => tx`select app.update_membership(${target.membershipId}, 'manager', 50000, true)`);
    const [m] = await sql`select role, approval_limit_cents from public.memberships where id = ${target.membershipId}`;
    expect(m).toEqual({ role: "manager", approval_limit_cents: 50_000 });
    const [log] = await sql`select actor_id, data from public.audit_logs where action = 'membership.updated' and entity_id = ${target.membershipId}`;
    expect(log).toMatchObject({ actor_id: hAdmin.id, data: { from: { role: "collaborator" }, to: { role: "manager", limit_cents: 50_000 } } });
  });

  it("l'administrateur ne peut pas se retirer ses propres droits", async () => {
    await expect(as(hAdmin, (tx) => tx`select app.update_membership(${hAdmin.membershipId}, 'collaborator', null, true)`)).rejects.toThrow(/propre rôle/);
  });

  it("un membre désactivé perd immédiatement tout accès", async () => {
    const leaving = await account(horizon, "collaborator");
    const r = await createRequest(leaving);
    await as(hAdmin, (tx) => tx`select app.update_membership(${leaving.membershipId}, 'collaborator', null, false)`);
    expect(await as(leaving, (tx) => tx`select id from public.travel_requests where id = ${r.id}`)).toHaveLength(0);
    await expect(createRequest(leaving)).rejects.toMatchObject({ code: "42501" });
  });
});
