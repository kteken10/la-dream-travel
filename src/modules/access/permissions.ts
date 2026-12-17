/**
 * Matrice des permissions (docs/05-securite-roles-permissions.md, §5.2), écrite une seule fois.
 * Le serveur s'en sert pour refuser une action, l'interface pour masquer ce qui serait refusé.
 * Les règles qui dépendent de la ressource (même entreprise, pas sa propre demande, plafond)
 * sont vérifiées en plus, au plus près des données, par les fonctions SQL.
 */
export type PlatformRole = "agent" | "platform_admin";
export type OrgRole = "org_admin" | "manager" | "collaborator";
type Role = PlatformRole | OrgRole;

export type Principal = { platformRole: PlatformRole | null; orgRole: OrgRole | null };

const ORG_ALL = ["collaborator", "manager", "org_admin"] as const;
const ORG_SUPERVISORS = ["manager", "org_admin"] as const;
const AGENCY = ["agent", "platform_admin"] as const;

export const permissionMatrix = {
  "travel_request.create": ORG_ALL,
  "travel_request.read_own": ORG_ALL,
  "travel_request.read_org": [...ORG_SUPERVISORS, "platform_admin"],
  "travel_request.cancel_own": ORG_ALL,
  "travel_request.decide": ORG_SUPERVISORS,
  "org.pay": ORG_SUPERVISORS,
  "org.spending.read": [...ORG_SUPERVISORS, "platform_admin"],
  "org.members.manage": ["org_admin", "platform_admin"],
  "bookings.read_all": AGENCY,
  "payments.create_link": AGENCY,
  "payments.lab": AGENCY,
  "payments.reconcile": AGENCY,
  "payments.refund": ["platform_admin"],
  "bookings.resolve_review": AGENCY,
  "invoices.read": AGENCY,
  "invoices.verify": AGENCY,
  "invoices.correct": ["platform_admin"],
  "pricing.update": ["platform_admin"],
  "organizations.create": ["platform_admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof permissionMatrix;

export function can(principal: Principal, permission: Permission): boolean {
  const allowed: readonly Role[] = permissionMatrix[permission];
  return (
    (principal.platformRole !== null && allowed.includes(principal.platformRole)) ||
    (principal.orgRole !== null && allowed.includes(principal.orgRole))
  );
}

export const isAgencyStaff = (p: Principal) => p.platformRole !== null;

export const roleLabels: Record<Role, string> = {
  platform_admin: "Administrateur plateforme",
  agent: "Agent",
  org_admin: "Administrateur d'entreprise",
  manager: "Manager",
  collaborator: "Collaborateur",
};

/**
 * Destination après connexion : uniquement un chemin interne (pas de `//domaine`, pas d'URL absolue),
 * pour qu'un lien piégé ne puisse pas renvoyer l'utilisateur vers un autre site.
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\r\n]/.test(next)) return fallback;
  return next;
}

/** Page d'accueil d'un compte selon son rôle. */
export function homePathFor(p: Principal): string {
  if (p.platformRole) return "/admin";
  if (p.orgRole) return "/entreprise";
  return "/";
}
