/**
 * Montants : toujours des centimes entiers. Jamais de nombre à virgule pour de l'argent.
 */
export type Cents = number;

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const eurRounded = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** 49500 → « 495,00 € » ; avec `compact`, les centimes nuls sont omis : « 495 € ». */
export function formatMoney(cents: Cents, opts: { compact?: boolean } = {}): string {
  assertCents(cents);
  if (opts.compact && cents % 100 === 0) return eurRounded.format(cents / 100);
  return eur.format(cents / 100);
}

/** Convertit un montant décimal fourni par un prestataire (« 45.00 », « 45.5 ») en centimes, sans flottant. */
export function decimalToCents(value: string): Cents {
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error(`Montant invalide : ${value}`);
  const [, sign, units, fraction = ""] = match;
  const cents = Number(units) * 100 + Number(fraction.padEnd(2, "0"));
  return sign ? -cents : cents;
}

export function assertCents(value: number): asserts value is Cents {
  if (!Number.isSafeInteger(value)) throw new Error(`Montant non entier : ${value}`);
}

export type MarginSettings = {
  /** Points de base : 500 = 5 % */
  marginBp: number;
  marginFixedPerPaxCents: Cents;
};

/**
 * Marge commerciale (R-PRIX-1) : pourcentage du prix fournisseur, arrondi au centime supérieur,
 * plus un montant fixe par voyageur.
 */
export function computeMargin(providerCents: Cents, passengerCount: number, settings: MarginSettings): Cents {
  assertCents(providerCents);
  if (providerCents <= 0) throw new Error("Prix fournisseur invalide");
  if (!Number.isInteger(passengerCount) || passengerCount < 1) throw new Error("Nombre de voyageurs invalide");
  const percentPart = Math.ceil((providerCents * settings.marginBp) / 10_000);
  return percentPart + settings.marginFixedPerPaxCents * passengerCount;
}

/**
 * Inverse de computeMargin : le prix fournisseur qui donne exactement `targetTotal` avec la marge en vigueur.
 * Sert au fournisseur de démonstration (scénario 430 € → 495 €). Retourne null si aucun prix entier ne convient.
 */
export function providerPriceForTotal(targetTotal: Cents, passengerCount: number, settings: MarginSettings): Cents | null {
  const fixed = settings.marginFixedPerPaxCents * passengerCount;
  const estimate = Math.floor(((targetTotal - fixed) * 10_000) / (10_000 + settings.marginBp));
  for (let candidate = estimate + 2; candidate >= Math.max(1, estimate - 2); candidate--) {
    if (candidate + computeMargin(candidate, passengerCount, settings) === targetTotal) return candidate;
  }
  return null;
}
