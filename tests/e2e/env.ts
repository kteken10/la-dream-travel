/** Paramètres partagés par la configuration Playwright, le serveur de test et les tests. */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3200);
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
/** Base dédiée, recréée à chaque exécution : jamais la base de développement ni Supabase. */
export const E2E_DATABASE_URL = `postgres://postgres@127.0.0.1:${process.env.LOCAL_PG_PORT ?? "54329"}/travel_e2e`;
