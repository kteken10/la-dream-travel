import "server-only";
import { z } from "zod";

/**
 * Configuration serveur, validée au premier accès. Refuse toute clé de production :
 * ce projet ne fonctionne qu'en mode test (docs/05 §5.6).
 */
const schema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "DATABASE_URL doit être une URL postgres://"),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20).optional(),
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  STRIPE_SECRET_KEY: z
    .string()
    .refine((v) => !/^(sk|rk)_live_/.test(v), "Clé Stripe live refusée : utilisez une clé de test")
    .refine((v) => /^(sk|rk)_test_/.test(v), "Clé Stripe de test attendue (sk_test_…)")
    .optional(),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_").optional(),
  DUFFEL_ACCESS_TOKEN: z
    .string()
    .refine((v) => !v.startsWith("duffel_live_"), "Jeton Duffel live refusé : utilisez le jeton de test")
    .refine((v) => v.startsWith("duffel_test_"), "Jeton Duffel de test attendu (duffel_test_…)")
    .optional(),
  APP_URL: z.url().default("http://localhost:3000"),
  GUEST_ACCESS_SECRET: z.string().min(32, "GUEST_ACCESS_SECRET : 32 caractères au moins"),
  PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(8000),
  /** Affiche les comptes de démonstration sur la page de connexion (instance de démonstration). */
  SHOW_DEMO_ACCOUNTS: z.stringbool().default(true),
  /**
   * Ignore les clés Stripe et Duffel éventuellement présentes : simulateur de paiement et fournisseur simulé sur tous les trajets.
   * Rend les tests de bout en bout reproductibles, sans service externe.
   */
  FORCE_DEMO_PROVIDERS: z.stringbool().default(false),
}).transform((env) =>
  env.FORCE_DEMO_PROVIDERS
    ? { ...env, STRIPE_SECRET_KEY: undefined, STRIPE_WEBHOOK_SECRET: undefined, DUFFEL_ACCESS_TOKEN: undefined }
    : env,
);

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  cached = parseServerEnv(process.env);
  return cached;
}

/** Valide un jeu de variables (exporté pour les tests). Une variable vide (« KEY= ») vaut une variable absente. */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(source).filter(([, value]) => value !== "")));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n");
    throw new Error(`Configuration invalide :\n${issues}`);
  }
  return parsed.data;
}

/** Vrai si Stripe est configuré (sinon le paiement affiche un message clair au lieu d'échouer). */
export const isStripeConfigured = () => Boolean(serverEnv().STRIPE_SECRET_KEY && serverEnv().STRIPE_WEBHOOK_SECRET);
export const isDuffelConfigured = () => Boolean(serverEnv().DUFFEL_ACCESS_TOKEN);
