/**
 * Back-office : connexion, cloisonnement par la base (RLS), indicateurs et laboratoire de paiement.
 * Le code applicatif est appelé tel quel, sur la base de test (sans Stripe : le laboratoire passe par le simulateur).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql, TEST_DATABASE_URL } from "../support/test-db";

process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.GUEST_ACCESS_SECRET ??= "test-secret-for-guest-access-0123456789";
delete process.env.STRIPE_SECRET_KEY;
delete process.env.STRIPE_WEBHOOK_SECRET;

const { loadDashboard, listBookings, listPaymentEvents } = await import("@/modules/backoffice/application/queries");
const { runLabScenario, labScenarios } = await import("@/modules/payments/application/lab");
const { db } = await import("@/shared/db");

const PASSWORD = "Mot-de-passe-de-test-42";

async function createAccount(platformRole: "agent" | "platform_admin" | null) {
  const id = randomUUID();
  const email = `${id.slice(0, 8)}@test.example`;
  await sql`insert into auth.users (id, email, encrypted_password) values (${id}, ${email}, extensions.crypt(${PASSWORD}, extensions.gen_salt('bf', 4)))`;
  await sql`insert into public.profiles (id, email, full_name, platform_role) values (${id}, ${email}, 'Compte de test', ${platformRole})`;
  return { id, email, fullName: "Compte de test", platformRole, orgRole: null, org: null };
}

let agent: Awaited<ReturnType<typeof createAccount>>;
let outsider: Awaited<ReturnType<typeof createAccount>>;

beforeAll(async () => {
  agent = await createAccount("agent");
  outsider = await createAccount(null);
  await sql`insert into public.bookings (channel, customer_name, status, amount_cents) values ('agency', 'Client A', 'pending_payment', 45000)`;
});

afterAll(async () => {
  await db().end();
});

describe("connexion", () => {
  it("vérifie le mot de passe, sans tenir compte de la casse de l'email", async () => {
    const [ok] = await sql`select app.verify_password(${agent.email.toUpperCase()}, ${PASSWORD}) as id`;
    const [wrong] = await sql`select app.verify_password(${agent.email}, 'mauvais') as id`;
    const [unknown] = await sql`select app.verify_password('personne@test.example', ${PASSWORD}) as id`;
    expect(ok!.id).toBe(agent.id);
    expect(wrong!.id).toBeNull();
    expect(unknown!.id).toBeNull();
  });

  it("n'expose ni les sessions ni la vérification du mot de passe au rôle de l'API", async () => {
    const [privileges] = await sql`
      select has_function_privilege('authenticated', 'app.verify_password(text,text)', 'execute') as verify,
             has_table_privilege('authenticated', 'app.sessions', 'select') as sessions,
             has_function_privilege('anon', 'app.verify_password(text,text)', 'execute') as anon_verify`;
    expect(privileges).toEqual({ verify: false, sessions: false, anon_verify: false });
  });
});

describe("cloisonnement par la base", () => {
  it("donne au personnel de l'agence les réservations et les indicateurs", async () => {
    const dashboard = await loadDashboard(agent);
    expect(dashboard.collections.bookingCount).toBeGreaterThan(0);
    expect(dashboard.collections.totalCents).toBeGreaterThanOrEqual(45000);
    const list = await listBookings(agent, { filter: "all", query: "", page: 1 });
    expect(list.items.length).toBeGreaterThan(0);
  });

  it("ne renvoie rien à un compte sans rôle, même si le code serveur l'oubliait", async () => {
    // Les mêmes requêtes, exécutées pour un compte sans rôle : la RLS filtre tout.
    const dashboard = await loadDashboard(outsider);
    expect(dashboard.collections).toMatchObject({ bookingCount: 0, totalCents: 0, collectedCents: 0 });
    expect(dashboard.activity).toEqual([]);
    expect((await listBookings(outsider, { filter: "all", query: "", page: 1 })).items).toEqual([]);
    expect((await listPaymentEvents(outsider, { filter: "all", page: 1 })).items).toEqual([]);
  });
});

describe("laboratoire de paiement (simulateur)", () => {
  for (const scenario of labScenarios) {
    it(`scénario ${scenario.n} : ${scenario.title}`, async () => {
      const run = await runLabScenario(scenario.key, { type: "user", id: agent.id });
      expect(run.mode).toBe("simulator");
      expect(run.verdict).toMatch(/^Conforme/);
      expect(run.passed).toBe(true);
    });
  }

  it("historise le lancement au nom de l'agent", async () => {
    const [row] = await sql`
      select count(*)::int as n from public.audit_logs
       where actor_id = ${agent.id} and action = 'booking.created' and data ->> 'reason' like 'Laboratoire de paiement%'`;
    expect(row!.n).toBeGreaterThanOrEqual(5);
  });

  it("affiche un écart de montant en euros, pas en centimes", async () => {
    const [row] = await sql`
      select review_reason from public.bookings where customer_name = 'Laboratoire · scénario 4' order by created_at desc limit 1`;
    expect(row!.review_reason).toBe("Montant reçu 400,00\u00a0€, attendu 450,00\u00a0€");
  });
});
