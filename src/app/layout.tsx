import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "L.A Dream Travel : vols au meilleur tarif", template: "%s · L.A Dream Travel" },
  description: "Comparez les offres de plusieurs fournisseurs et réservez votre vol en quelques étapes.",
  // Prototype de test technique : il ne doit pas apparaître dans les moteurs de recherche.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${jakarta.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#contenu"
          className="sr-only z-50 rounded-md bg-surface px-4 py-2 text-sm font-medium shadow-raised focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Aller au contenu
        </a>
        {children}
        <Toaster position="top-center" toastOptions={{ className: "!rounded-xl !border-line !font-sans !shadow-raised" }} />
      </body>
    </html>
  );
}
