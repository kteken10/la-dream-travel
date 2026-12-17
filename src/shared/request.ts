import "server-only";
import { headers } from "next/headers";

/**
 * Adresse du client pour la limitation de débit. Sur Vercel, `x-forwarded-for` est posé par la plateforme
 * (le client ne peut pas l'imposer) ; en local il est absent.
 */
export async function clientIp(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}
