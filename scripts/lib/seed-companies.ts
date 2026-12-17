/**
 * Espace B2B de démonstration : deux entreprises, leurs membres, et des demandes de voyage dans chaque état.
 * Les demandes passent par les MÊMES fonctions SQL que l'application, sous l'identité de chaque membre
 * (rôle `authenticated`, RLS active) : les données de démo respectent donc les règles qu'elles illustrent.
 * Les vols viennent du fournisseur de démonstration (compagnies fictives « Démo »).
 */
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { demoAccounts, demoOrganizations } from "../../src/content/demo-accounts";
import { createDemoProvider } from "../../src/modules/flights/infrastructure/demo-provider";
import type { ProviderOffer, SearchQuery } from "../../src/modules/flights/domain/types";
import { computeMargin, type MarginSettings } from "../../src/shared/money";

type Sql = postgres.Sql;
type Tx = postgres.TransactionSql;

const account = (email: string) => demoAccounts.find((a) => a.email === email)!;
const LEA = account("collaborateur@horizon.example");
const MALIK = account("malik.diallo@horizon.example");
const HUGO = account("manager@horizon.example");
const MATHIS = account("collaborateur@nordlys.example");
const SOFIA = account("admin@nordlys.example");

const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

type Scenario = {
  requester: typeof LEA;
  traveler: { title: "mr" | "ms"; givenName: string; familyName: string; bornOn: string };
  query: Omit<SearchQuery, "passengers">;
  pick: (o: ProviderOffer) => boolean;
  justification: string;
  then?: { by: typeof HUGO; approve: boolean; comment?: string; pay?: boolean };
};

const direct = (o: ProviderOffer) => o.itinerary.slices.every((s) => s.segments.length === 1);
const flight = (number: string) => (o: ProviderOffer) => o.itinerary.slices[0]!.segments[0]!.flightNumber === number;
const lea = { title: "ms", givenName: "Léa", familyName: "Fontaine", bornOn: "1991-03-14" } as const;
const malik = { title: "mr", givenName: "Malik", familyName: "Diallo", bornOn: "1987-11-02" } as const;
const mathis = { title: "mr", givenName: "Mathis", familyName: "Garnier", bornOn: "1994-06-21" } as const;

/** Une demande par état utile à la démonstration (docs/03-reservations-et-paiements.md). */
const scenarios = (): Scenario[] => [
  {
    // À l'approbation, le prix passe de 430 € à 495 € : la demande revient à Léa (cas imposé, version entreprise).
    requester: LEA, traveler: lea, pick: flight("X1 430"),
    query: { origin: "PAR", destination: "LIS", departureDate: day(12), returnDate: day(14), cabin: "economy" },
    justification: "Atelier de cadrage avec l'équipe de Tejo Arquitectura, deux jours sur place.",
  },
  {
    requester: MALIK, traveler: malik, pick: direct,
    query: { origin: "PAR", destination: "BCN", departureDate: day(9), returnDate: day(10), cabin: "economy" },
    justification: "Visite de chantier du projet Poblenou avec le maître d'ouvrage.",
  },
  {
    // Au-dessus du plafond de Hugo (1 500 €) : seule Inès, administratrice, peut l'approuver.
    requester: MALIK, traveler: malik, pick: direct,
    query: { origin: "PAR", destination: "NYC", departureDate: day(30), returnDate: day(35), cabin: "business" },
    justification: "Présentation du concours du Hudson Yards Pavilion devant le jury, à New York.",
  },
  {
    // Demande du manager lui-même : il ne peut pas se l'approuver.
    requester: HUGO, traveler: { title: "mr", givenName: "Hugo", familyName: "Lefèvre", bornOn: "1983-01-09" }, pick: direct,
    query: { origin: "PAR", destination: "GVA", departureDate: day(16), returnDate: day(17), cabin: "economy" },
    justification: "Comité de pilotage trimestriel chez le client genevois.",
  },
  {
    requester: LEA, traveler: lea, pick: direct,
    query: { origin: "PAR", destination: "MXP", departureDate: day(20), returnDate: day(22), cabin: "economy" },
    justification: "Salon du meuble de Milan : rendez-vous fournisseurs pour le projet Ombra.",
    then: { by: HUGO, approve: true, comment: "OK, pensez à grouper les rendez-vous sur deux jours." },
  },
  {
    requester: LEA, traveler: lea, pick: direct,
    query: { origin: "PAR", destination: "AMS", departureDate: day(6), returnDate: day(7), cabin: "economy" },
    justification: "Réception des maquettes chez l'atelier partenaire d'Amsterdam.",
    then: { by: HUGO, approve: true, pay: true },
  },
  {
    requester: MALIK, traveler: malik, pick: direct,
    query: { origin: "PAR", destination: "LHR", departureDate: day(8), returnDate: day(9), cabin: "economy" },
    justification: "Réunion de lancement avec le bureau d'études londonien.",
    then: { by: HUGO, approve: false, comment: "La réunion est maintenue en visio : pas de déplacement ce mois-ci." },
  },
  {
    requester: MATHIS, traveler: mathis, pick: direct,
    query: { origin: "PAR", destination: "OSL", departureDate: day(11), returnDate: day(13), cabin: "economy" },
    justification: "Séminaire annuel de l'équipe conseil à Oslo.",
  },
  {
    requester: MATHIS, traveler: mathis, pick: direct,
    query: { origin: "PAR", destination: "CPH", departureDate: day(5), returnDate: day(6), cabin: "economy" },
    justification: "Audit de processus chez un client à Copenhague.",
    then: { by: SOFIA, approve: true, pay: true },
  },
];

/** Exécute `fn` sous l'identité d'un membre, exactement comme l'application (`withUser`). */
async function as<T>(sql: Sql, userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: "authenticated" })}, true)`;
    await tx`set local role authenticated`;
    return fn(tx);
  }) as Promise<T>;
}

export async function seedCompanies(sql: Sql, log: (msg: string) => void) {
  await sql.begin(async (tx) => {
    await tx`select app.set_actor('system', null, 'Données initiales du test')`;
    for (const org of demoOrganizations) {
      await tx`insert into public.organizations (name, slug) values (${org.name}, ${org.slug}) on conflict (slug) do nothing`;
    }
    for (const a of demoAccounts.filter((x) => x.org)) {
      await tx`
        insert into public.memberships (org_id, user_id, role, approval_limit_cents)
        select id, ${a.id}, ${a.org!.role}, ${a.org!.approvalLimitCents ?? null} from public.organizations where slug = ${a.org!.slug}
        on conflict (user_id) do nothing`;
    }
  });

  const [{ existing }] = await sql<{ existing: number }[]>`
    select count(*)::int as existing from public.travel_requests t
      join public.organizations o on o.id = t.org_id where o.slug in ${sql(demoOrganizations.map((o) => o.slug))}`;
  if (existing > 0) {
    log(`  espace entreprise : ${existing} demandes déjà présentes`);
    return;
  }

  const [m] = await sql<{ margin_bp: number; margin_fixed_per_pax_cents: number }[]>`select margin_bp, margin_fixed_per_pax_cents from public.pricing_settings where id = 1`;
  const margin: MarginSettings = { marginBp: m!.margin_bp, marginFixedPerPaxCents: m!.margin_fixed_per_pax_cents };
  const provider = createDemoProvider({ getMargin: async () => margin });

  for (const s of scenarios()) {
    const query: SearchQuery = { ...s.query, passengers: { adults: 1, children: 0, infants: 0 } };
    const offer = (await provider.search(query, { signal: new AbortController().signal })).find(s.pick);
    if (!offer) throw new Error(`Aucune offre de démonstration pour ${query.origin} → ${query.destination}`);
    const marginCents = computeMargin(offer.providerAmountCents, 1, margin);
    const total = offer.providerAmountCents + marginCents;

    // Offre conservée 30 jours (au lieu de 48 h) pour que les demandes en attente restent décidables pendant l'évaluation.
    const [row] = await sql<{ id: string }[]>`
      with search as (
        insert into public.flight_searches (query, provider_statuses, expires_at)
        values (${sql.json(query)}, '[]', now() + interval '30 days') returning id)
      insert into public.flight_offers (search_id, provider, provider_offer_id, itinerary, provider_passengers, provider_meta,
                                        provider_amount_cents, margin_cents, total_cents, expires_at)
      select id, 'demo', ${offer.providerOfferId}, ${sql.json(offer.itinerary)}, ${sql.json(offer.providerPassengers)}, '{}',
             ${offer.providerAmountCents}, ${marginCents}, ${total}, now() + interval '30 days'
        from search returning id`;

    const [request] = await as(sql, s.requester.id, (tx) => tx<{ id: string; reference: string }[]>`
      select id, reference from app.create_travel_request(${row!.id}, ${tx.json(s.traveler)}, ${s.justification})`);
    let status = "pending_approval";

    if (s.then) {
      const t = s.then;
      [{ status }] = await as(sql, t.by.id, (tx) => tx<{ status: string }[]>`
        select app.decide_travel_request(${request!.id}, ${t.approve}, ${t.comment ?? null}, ${total}, ${offer.providerAmountCents}, ${marginCents}) as status`);
      if (t.pay) {
        const [booking] = await as(sql, t.by.id, (tx) => tx<{ id: string }[]>`select app.book_travel_request(${request!.id}) as id`);
        status = await payWithSimulator(sql, booking!.id, total);
      }
    }
    log(`  demande ${request!.reference} (${query.origin} → ${query.destination}) : ${status}`);
  }
}

/** Même enchaînement que le simulateur de paiement : tentative, session, puis notifications « payé ». */
async function payWithSimulator(sql: Sql, bookingId: string, amountCents: number) {
  const [attempt] = await sql<{ payment_id: string }[]>`select * from app.begin_payment_attempt(${bookingId}, 'simulator')`;
  const sessionId = `sim_cs_${randomUUID()}`;
  await sql`update public.payments set status = 'open', checkout_session_id = ${sessionId} where id = ${attempt!.payment_id}`;
  const [booking] = await sql<{ reference: string }[]>`select reference from public.bookings where id = ${bookingId}`;
  const intent = `sim_pi_${attempt!.payment_id.replaceAll("-", "")}`;
  for (const type of ["checkout.session.completed", "payment_intent.succeeded"]) {
    const id = `sim_evt_${randomUUID()}`;
    await sql`
      select * from app.apply_payment_event('simulator', ${id}, ${type}, ${sql.json({ simulated: true, seed: true })},
                                            ${bookingId}::uuid, ${booking!.reference}, ${sessionId}, ${intent}, ${amountCents}, 'eur', null)`;
  }
  const [{ status }] = await sql<{ status: string }[]>`
    select t.status from public.travel_requests t where t.booking_id = ${bookingId}`;
  return status;
}
