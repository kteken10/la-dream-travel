"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { homePathFor, safeNextPath } from "@/modules/access/permissions";
import { signIn, signOut } from "@/modules/auth";
import { allow } from "@/shared/rate-limit";
import { clientIp } from "@/shared/request";

export type SignInState = { error?: string; email?: string };

/** Même message que l'email existe ou non : la page ne révèle pas quels comptes existent. */
const INVALID = "Email ou mot de passe incorrect.";

export async function signInAction(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("suite") ?? "");
  if (!email || !password) return { email, error: "Saisissez votre email et votre mot de passe." };
  if (email.length > 254 || password.length > 200) return { email, error: INVALID };

  // Deux compteurs : par adresse IP (essais en masse) et par compte (essais ciblés).
  const ip = await clientIp();
  if (!allow(`login:ip:${ip}`, 20, 10 * 60_000) || !allow(`login:email:${email.toLowerCase()}`, 8, 10 * 60_000)) {
    return { email, error: "Trop de tentatives. Réessayez dans quelques minutes." };
  }

  const user = await signIn(email, password, (await headers()).get("user-agent"));
  if (!user) return { email, error: INVALID };
  redirect(safeNextPath(next, homePathFor(user)));
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/connexion");
}
