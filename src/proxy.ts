import { NextResponse, type NextRequest } from "next/server";

/**
 * Contrôle optimiste : sans cookie de session, les espaces protégés renvoient tout de suite vers la connexion,
 * sans afficher le cadre de la page. Ce n'est PAS le contrôle d'accès : chaque page et chaque action
 * revérifient la session et le rôle côté serveur (modules/auth), et la base applique la RLS.
 */
const SESSION_COOKIES = ["__Host-ldt_session", "ldt_session"];

export function proxy(request: NextRequest) {
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name));
  if (hasSession) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/connexion";
  url.search = `?suite=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin/:path*", "/entreprise/:path*"],
};
