import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { checkoutBranding } = await import("./stripe-gateway");

describe("marque de la page de paiement Stripe", () => {
  it("affiche le nom et les couleurs de L.A Dream Travel, avec le logo servi par le site en HTTPS", () => {
    const branding = checkoutBranding("https://travel.dissangkevin.work");
    expect(branding).toMatchObject({ display_name: "L.A Dream Travel", background_color: "#ffffff", button_color: "#0f2454" });
    expect(branding.logo).toEqual({ type: "url", url: "https://travel.dissangkevin.work/brand/stripe-logo.png" });
  });

  it("n'envoie pas de logo quand Stripe ne pourrait pas le télécharger (application locale en HTTP)", () => {
    const branding = checkoutBranding("http://localhost:3000");
    expect(branding.display_name).toBe("L.A Dream Travel");
    expect(branding.logo).toBeUndefined();
  });
});
