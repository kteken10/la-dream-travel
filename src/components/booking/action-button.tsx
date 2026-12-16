"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/surfaces";
import type { ActionResult } from "@/shared/errors";

type Props = {
  action: () => Promise<ActionResult<unknown> | void>;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** Bouton qui déclenche une action serveur : état de chargement, et message d'erreur lisible en cas d'échec. */
export function ActionButton({ action, children, variant, size = "lg", className }: Props) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <Button
        variant={variant}
        size={size}
        className={className}
        loading={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await action();
            if (result && !result.ok) setError(result.error.message);
          })
        }
      >
        {children}
      </Button>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}
