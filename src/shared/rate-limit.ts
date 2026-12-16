/**
 * Limitation simple par fenêtre glissante, en mémoire du processus.
 * Suffisante pour une instance ; sur plusieurs instances (serverless), la remplacer par un compteur
 * partagé (table PostgreSQL ou Redis). Limite documentée dans le README.
 */
const hits = new Map<string, number[]>();

export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) hits.clear(); // garde-fou mémoire
  return true;
}
