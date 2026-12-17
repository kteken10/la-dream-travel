"use client";

import { Eye, EyeOff, LogIn } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { signInAction, type SignInState } from "@/app/(site)/connexion/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";

export type DemoAccountView = { email: string; fullName: string; roleLabel: string; scope: string };

type Props = { next?: string; demo: { accounts: DemoAccountView[]; password: string } | null };

export function SignInForm({ next, demo }: Props) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInAction, {});
  const [email, setEmail] = useState(state.email ?? "");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const submitRef = useRef<HTMLButtonElement>(null);

  const fillAccount = (account: DemoAccountView) => {
    setEmail(account.email);
    setPassword(demo!.password);
    submitRef.current?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6" noValidate>
        {state.error && <Alert tone="danger">{state.error}</Alert>}
        <input type="hidden" name="suite" value={next ?? ""} />
        <Field label="Email">
          <Input
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field
          label="Mot de passe"
          trailing={
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              aria-pressed={visible}
              className="grid size-9 place-items-center rounded-full text-ink-3 hover:bg-subtle hover:text-ink"
            >
              {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          }
        >
          <Input
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-11"
            required
          />
        </Field>
        <Button ref={submitRef} type="submit" size="lg" loading={pending} className="mt-1 w-full">
          {!pending && <LogIn aria-hidden />}
          Se connecter
        </Button>
      </form>

      {demo && (
        <section aria-labelledby="demo-accounts" className="rounded-2xl border border-gold-line bg-gold-soft/60 p-5">
          <h2 id="demo-accounts" className="text-[10.5px] font-medium tracking-[0.18em] text-gold-ink uppercase">
            Comptes de démonstration
          </h2>
          <p className="mt-2 text-[13px] text-ink-2">
            Mot de passe commun :{" "}
            <code className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[12px] text-ink ring-1 ring-gold-line">
              {demo.password}
            </code>
          </p>
          <ul className="mt-3 flex flex-col divide-y divide-gold-line">
            {demo.accounts.map((account) => (
              <li key={account.email} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {account.roleLabel} <span className="font-normal text-ink-3">· {account.scope}</span>
                  </p>
                  <p className="truncate text-[13px] text-ink-2">{account.email}</p>
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={() => fillAccount(account)}>
                  Utiliser
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
