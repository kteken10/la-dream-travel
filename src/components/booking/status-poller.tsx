"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Actualise la page tant que le statut attend une notification du serveur (paiement, émission du billet).
 * Arrêt au bout de 2 minutes : un message invite alors à revenir plus tard, sans inquiéter.
 */
export function StatusPoller({ active, intervalMs = 2500, maxMs = 120_000 }: { active: boolean; intervalMs?: number; maxMs?: number }) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    const id = setInterval(() => {
      if (Date.now() - started > maxMs) {
        clearInterval(id);
        setTimedOut(true);
        return;
      }
      router.refresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs, maxMs, router]);
  if (!active || !timedOut) return null;
  return (
    <p className="text-sm text-ink-2" role="status">
      La confirmation prend plus de temps que d&apos;habitude. Vous pouvez fermer cette page : votre réservation sera mise à jour dès
      la réception de la confirmation, et vous la retrouverez avec sa référence.
    </p>
  );
}
