import type { OrgRole, PlatformRole } from "@/modules/access/permissions";

/**
 * Comptes de démonstration, créés par `npm run db:seed` et proposés sur la page de connexion.
 * Ils n'existent que dans les bases de démonstration et de test : le mot de passe commun n'ouvre rien d'autre.
 */
export const DEMO_PASSWORD = "LaDream-Demo-2026";

/** Entreprises clientes fictives : deux, pour montrer que l'une ne voit jamais rien de l'autre. */
export const demoOrganizations = [
  { slug: "atelier-horizon", name: "Atelier Horizon" },
  { slug: "nordlys-conseil", name: "Nordlys Conseil" },
] as const;
export type DemoOrgSlug = (typeof demoOrganizations)[number]["slug"];

export type DemoAccount = {
  id: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole | null;
  org?: { slug: DemoOrgSlug; role: OrgRole; approvalLimitCents?: number };
  /** Proposé sur la page de connexion (les autres comptes servent seulement à peupler les données). */
  listed?: boolean;
};

export const demoAccounts: DemoAccount[] = [
  { id: "a0000000-0000-4000-8000-000000000001", email: "admin@ladream.example", fullName: "Camille Roussel", platformRole: "platform_admin", listed: true },
  { id: "a0000000-0000-4000-8000-000000000002", email: "agent@ladream.example", fullName: "Yanis Benali", platformRole: "agent", listed: true },
  {
    id: "b0000000-0000-4000-8000-000000000001",
    email: "admin@horizon.example",
    fullName: "Inès Marchand",
    platformRole: null,
    org: { slug: "atelier-horizon", role: "org_admin" },
    listed: true,
  },
  {
    id: "b0000000-0000-4000-8000-000000000002",
    email: "manager@horizon.example",
    fullName: "Hugo Lefèvre",
    platformRole: null,
    org: { slug: "atelier-horizon", role: "manager", approvalLimitCents: 150_000 },
    listed: true,
  },
  {
    id: "b0000000-0000-4000-8000-000000000003",
    email: "collaborateur@horizon.example",
    fullName: "Léa Fontaine",
    platformRole: null,
    org: { slug: "atelier-horizon", role: "collaborator" },
    listed: true,
  },
  {
    id: "b0000000-0000-4000-8000-000000000004",
    email: "malik.diallo@horizon.example",
    fullName: "Malik Diallo",
    platformRole: null,
    org: { slug: "atelier-horizon", role: "collaborator" },
  },
  {
    id: "c0000000-0000-4000-8000-000000000001",
    email: "admin@nordlys.example",
    fullName: "Sofia Lindqvist",
    platformRole: null,
    org: { slug: "nordlys-conseil", role: "org_admin" },
    listed: true,
  },
  {
    id: "c0000000-0000-4000-8000-000000000002",
    email: "collaborateur@nordlys.example",
    fullName: "Mathis Garnier",
    platformRole: null,
    org: { slug: "nordlys-conseil", role: "collaborator" },
  },
];

export const demoOrgName = (slug: DemoOrgSlug) => demoOrganizations.find((o) => o.slug === slug)!.name;
