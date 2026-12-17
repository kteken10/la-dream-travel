import type { OrgRole, PlatformRole } from "@/modules/access/permissions";

/**
 * Comptes de démonstration, créés par `npm run db:seed` et proposés sur la page de connexion.
 * Ils n'existent que dans les bases de démonstration et de test : le mot de passe commun n'ouvre rien d'autre.
 */
export const DEMO_PASSWORD = "LaDream-Demo-2026";

export type DemoAccount = {
  id: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole | null;
  org?: { slug: string; role: OrgRole; approvalLimitCents?: number };
};

export const demoAccounts: DemoAccount[] = [
  { id: "a0000000-0000-4000-8000-000000000001", email: "admin@ladream.example", fullName: "Camille Roussel", platformRole: "platform_admin" },
  { id: "a0000000-0000-4000-8000-000000000002", email: "agent@ladream.example", fullName: "Yanis Benali", platformRole: "agent" },
];
