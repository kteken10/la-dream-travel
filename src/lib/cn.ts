import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Fait connaître nos jetons de couleur à tailwind-merge (sinon `text-ink` et `text-sm` se neutraliseraient).
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        "white", "black", "canvas", "surface", "subtle", "muted", "line", "line-strong",
        "ink", "ink-2", "ink-3", "ink-inverse", "accent", "accent-hover", "accent-soft", "accent-ink",
        "success", "success-soft", "warning", "warning-soft", "danger", "danger-soft", "info", "info-soft", "scrim",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
