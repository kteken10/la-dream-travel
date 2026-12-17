import { ArrowRight, Check, Search } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { BookingStatusBadge } from "@/components/admin/status-badge";
import { Logo, LogoBadge, LogoMark } from "@/components/brand/logo";
import { Eyebrow, FlightArc, FlightPath } from "@/components/brand/signature";
import { FieldSpecimens } from "@/components/design/field-specimens";
import { SearchForm } from "@/components/search/search-form";
import { SearchFormSkeleton } from "@/components/search/search-form-skeleton";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { Alert, Badge, Container } from "@/components/ui/surfaces";
import { contrastRatio } from "@/design/contrast";
import { colorGroups } from "@/design/tokens";
import type { BookingStatus } from "@/modules/booking/domain/status";
import { todayIso } from "@/shared/format";

export const metadata: Metadata = {
  title: "Design system",
  description: "La charte de L.A Dream Travel appliquée au produit : principes, couleurs, typographie, composants.",
};

/**
 * Référence vivante du design system : chaque exemple est rendu par les composants de l'application,
 * pas par une maquette. Si un composant change, cette page change avec lui.
 */
export default function DesignSystemPage() {
  return (
    <Container className="flex flex-col gap-24 py-14 sm:py-20">
      <header className="flex max-w-3xl flex-col gap-5">
        <Eyebrow>Design system</Eyebrow>
        <h1 className="font-display text-[48px] leading-none text-ink sm:text-display-xl">
          La charte L.A Dream Travel, prolongée.
        </h1>
        <p className="text-[17px] leading-relaxed text-ink-2">
          Les couleurs et le logo du site officiel, une typographie plus fine, des contrastes vérifiés. Le marine agit, le ciel signe,
          le soleil distingue ; la photographie apporte le reste. La qualité vient de l&apos;espace et de la précision des états, pas de
          la décoration.
        </p>
      </header>

      <Section eyebrow="01" title="Principes">
        <ol className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
          {principles.map(({ title, text }) => (
            <li key={title} className="flex flex-col gap-3 bg-surface p-7">
              <h3 className="text-[16px] font-semibold text-ink">{title}</h3>
              <p className="text-[14.5px] leading-relaxed text-ink-2">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        eyebrow="02"
        title="Couleurs"
        aside="Relevées sur la-dreamtravel.com. Contrastes calculés ici et vérifiés par un test automatique : texte courant ≥ 4,5:1, texte principal ≥ 7:1."
      >
        <div className="flex flex-col gap-12">
          {colorGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1">
                <h3 className="text-[16px] font-semibold text-ink">{group.title}</h3>
                <p className="max-w-2xl text-[14px] text-ink-2">{group.description}</p>
              </div>
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {group.tokens.map((t) => (
                  <li key={t.name} className="overflow-hidden rounded-lg border border-line">
                    <div className="h-20 border-b border-line" style={{ backgroundColor: t.hex }} />
                    <div className="flex flex-col gap-1 p-3.5">
                      <p className="font-mono text-[12px] text-ink">{t.name}</p>
                      <p className="font-mono text-[11.5px] text-ink-3 uppercase">{t.hex}</p>
                      <p className="text-[12.5px] leading-snug text-ink-2">{t.role}</p>
                      {t.text && (
                        <p className="tabular mt-1 text-[11.5px] text-ink-3">
                          {contrastRatio(t.hex, "#ffffff").toLocaleString("fr-FR", { maximumFractionDigits: 1 })}:1 sur blanc
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section
        eyebrow="03"
        title="Typographie"
        aside="Plus Jakarta Sans, géométrique comme la Poppins du site officiel mais plus fine : 700–800 et approche resserrée pour les titres, 400–600 pour l'interface, chiffres tabulaires dès qu'on compare."
      >
        <div className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {displayScale.map(({ token, size, className, sample }) => (
            <div key={token} className="grid gap-3 p-6 sm:grid-cols-[11rem_1fr] sm:items-baseline">
              <div className="font-mono text-[12px] text-ink-3">
                {token}
                <br />
                {size}
              </div>
              <p className={className}>{sample}</p>
            </div>
          ))}
          {textScale.map(({ token, size, className, sample }) => (
            <div key={token} className="grid gap-3 p-6 sm:grid-cols-[11rem_1fr] sm:items-baseline">
              <div className="font-mono text-[12px] text-ink-3">
                {token}
                <br />
                {size}
              </div>
              <div className={className}>{sample}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        eyebrow="04"
        title="Composants"
        aside="Les exemples ci-dessous sont les composants de production, dans leurs différents états."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Specimen title="Boutons" note="Pilule. Un seul bouton principal par zone ; l'action secondaire est contournée.">
            <div className="flex flex-wrap items-center gap-3">
              <Button>
                <Search aria-hidden />
                Rechercher
              </Button>
              <Button variant="secondary">Voir d&apos;autres vols</Button>
              <Button variant="ghost">Annuler</Button>
              <Button variant="link">Détail du vol</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg">
                Continuer
                <ArrowRight aria-hidden />
              </Button>
              <Button size="sm" variant="secondary">
                Utiliser
              </Button>
              <Button loading>Paiement</Button>
              <Button disabled>Indisponible</Button>
              <Button variant="danger">Abandonner</Button>
            </div>
          </Specimen>

          <Specimen title="Champs" note="Étiquette au-dessus, aide en dessous ; l'erreur remplace l'aide et reste reliée au champ.">
            <FieldSpecimens />
          </Specimen>

          <Specimen
            title="Statuts"
            note="Pas de pastille colorée : un pictogramme qui se remplit avec le dossier, puis un mot. La couleur n'apparaît que pour l'exception."
          >
            <dl className="flex flex-col gap-4">
              {statusRows.map((row) => (
                <div key={row.title} className="flex flex-col gap-2">
                  <dt className="text-[12.5px] font-semibold text-ink-3">{row.title}</dt>
                  <dd className="flex flex-wrap gap-x-5 gap-y-2">
                    {row.statuses.map((st) => (
                      <BookingStatusBadge key={st} status={st} />
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              <BookingStatusBadge status="confirmed" prominent />
              <BookingStatusBadge status="needs_review" prominent />
            </div>
          </Specimen>

          <Specimen title="Étiquettes et prix" note="Une étiquette qualifie (le moins cher, vol fictif), elle ne dit jamais un état. Le prix se lit en euros, les centimes suivent.">
            <div className="flex flex-wrap gap-2">
              <Badge tone="sun">Le moins cher</Badge>
              <Badge tone="sky">Le plus rapide</Badge>
              <Badge tone="accent">Sélection</Badge>
              <Badge tone="neutral">Démo, vol fictif</Badge>
            </div>
            <div className="flex flex-wrap items-end gap-8">
              <Price cents={68_415} className="text-[34px]" />
              <Price cents={49_500} className="text-[34px]" />
              <Price cents={100_230} className="text-[26px] text-ink-2" />
            </div>
          </Specimen>

          <Specimen title="Messages" note="Une surface blanche ; la couleur tient dans la tuile de l'icône. Une phrase qui dit quoi faire ensuite.">
            <div className="flex flex-col gap-3">
              <Alert tone="success" title="Paiement reçu">
                La réservation est confirmée par la notification signée du prestataire.
              </Alert>
              <Alert tone="warning" title="Le prix a changé">
                Rien n&apos;a été débité : acceptez le nouveau tarif ou choisissez un autre vol.
              </Alert>
              <Alert tone="danger" title="Paiement refusé">
                Carte refusée : fonds insuffisants. Vous pouvez réessayer.
              </Alert>
            </div>
          </Specimen>
          <div className="flex flex-col gap-5 rounded-xl border border-line p-6 lg:col-span-2">
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-semibold text-ink">Barre de recherche et calendrier</h3>
              <p className="text-[13px] leading-relaxed text-ink-3">
                Une barre découpée en zones ; la zone active se détache. Le calendrier montre deux mois, la plage au survol et des
                durées types ; il se pilote au clavier (flèches, Page précédente/suivante, Entrée).
              </p>
            </div>
            <Suspense fallback={<SearchFormSkeleton />}>
              <LiveSearchForm />
            </Suspense>
          </div>
        </div>
      </Section>

      <Section
        eyebrow="05"
        title="Signature"
        aside="Le logo officiel, vectorisé pour rester net à toutes les tailles. Son avion et son arc deviennent trajectoire en pointillés entre les étapes et soulignent le titre d'accueil."
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-line p-8">
            <Logo />
          </div>
          <div className="flex min-h-48 items-center justify-center rounded-xl bg-accent p-8">
            <Logo inverse />
          </div>
          <div className="flex min-h-48 flex-wrap items-center justify-center gap-6 rounded-xl bg-subtle p-8">
            <LogoBadge className="size-24" title="Badge du logo" />
            <LogoMark className="h-12" />
            <LogoMark className="h-8" />
            <LogoMark className="h-5" />
          </div>
          <div className="flex flex-col justify-center gap-8 rounded-xl border border-line p-8 lg:col-span-3">
            <div className="flex flex-wrap items-center gap-8">
              <Eyebrow>Sur-titre : capitales espacées, ciel lisible</Eyebrow>
              <FlightArc />
              <Badge tone="sun">Le moins cher</Badge>
            </div>
            <FlightPath />
          </div>
        </div>
      </Section>

      <Section eyebrow="06" title="Formes, élévation, mouvement">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Specimen title="Rayons" note="Plus un élément est grand, plus il s'arrondit.">
            <div className="flex flex-wrap items-end gap-3">
              {radii.map(({ label, className }) => (
                <div key={label} className="flex flex-col items-center gap-2">
                  <div className={`size-14 border border-line-strong bg-subtle ${className}`} />
                  <span className="font-mono text-[11px] text-ink-3">{label}</span>
                </div>
              ))}
            </div>
          </Specimen>
          <Specimen title="Élévation" note="Presque rien au repos ; une ombre longue et douce pour ce qui flotte.">
            <div className="flex flex-wrap gap-4">
              {elevations.map(({ label, className }) => (
                <div key={label} className={`flex size-20 items-end rounded-lg bg-surface p-2 ${className}`}>
                  <span className="font-mono text-[11px] text-ink-3">{label}</span>
                </div>
              ))}
            </div>
          </Specimen>
          <Specimen title="Mouvement" note="Court et amorti, jamais gratuit ; désactivé si le système le demande.">
            <ul className="flex flex-col gap-2 text-[13.5px] text-ink-2">
              {motion.map((m) => (
                <li key={m} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-sky-ink" aria-hidden />
                  {m}
                </li>
              ))}
            </ul>
          </Specimen>
        </div>
      </Section>
    </Container>
  );
}

function Section({ eyebrow, title, aside, children }: { eyebrow: string; title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-col gap-4 border-t border-line pt-8 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
        <div className="flex items-baseline gap-5">
          <span className="font-display text-[22px] text-sky-ink">{eyebrow}</span>
          <h2 className="font-display text-[38px] leading-none text-ink sm:text-display-lg">{title}</h2>
        </div>
        {aside && <p className="max-w-md text-[14px] leading-relaxed text-ink-2">{aside}</p>}
      </div>
      {children}
    </section>
  );
}

function Specimen({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5 rounded-xl border border-line p-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        <p className="text-[13px] leading-relaxed text-ink-3">{note}</p>
      </div>
      {children}
    </div>
  );
}

const principles = [
  {
    title: "La photo raconte, l'interface s'efface",
    text: "Des destinations en grand, un fond blanc, des filets fins : l'œil va à l'essentiel, le prix et l'horaire.",
  },
  {
    title: "Une seule couleur d'action",
    text: "Le marine de la marque désigne ce qui se clique ou se choisit. Rien d'autre ne le porte, pour qu'il reste un signal.",
  },
  {
    title: "Le ciel signe, il ne parle pas",
    text: "Avion du logo, trajectoires, repères. Blanc sur ciel n'atteint que 2,7:1 : le texte passe par sa variante foncée (5,3:1).",
  },
  {
    title: "Un statut se lit à sa forme",
    text: "Le cycle normal remplit un cercle marine ; le soleil signale ce qu'un humain doit regarder, le rouge l'échec. Forme, mot et couleur : lisible sans la couleur.",
  },
];

const displayScale = [
  {
    token: "display-2xl",
    size: "72 px · accueil",
    className: "font-display text-[48px] leading-none font-extrabold text-ink sm:text-display-2xl",
    sample: "Le monde vous attend",
  },
  { token: "display-xl", size: "56 px · grands titres", className: "font-display text-display-xl text-ink", sample: "Au juste prix" },
  { token: "display-lg", size: "42 px · sections", className: "font-display text-display-lg text-ink", sample: "Où partez-vous cette fois ?" },
  { token: "display-md", size: "34 px · pages", className: "font-display text-display-md text-ink", sample: "Tableau de bord" },
  {
    token: "display-sm",
    size: "26 px · fenêtres",
    className: "font-display text-display-sm text-ink",
    sample: "Le prix de ce vol a changé",
  },
];

const textScale = [
  { token: "titre", size: "15,5–17 px · 600", className: "text-[17px] font-semibold text-ink", sample: "Conditions du tarif" },
  {
    token: "texte",
    size: "14,5–15 px · 400",
    className: "max-w-xl text-[15px] leading-relaxed text-ink-2",
    sample: "Le tarif est reconfirmé auprès de la compagnie juste avant le paiement.",
  },
  { token: "méta", size: "12,5–13 px", className: "text-[13px] text-ink-3", sample: "Prestataire de paiement · 17 déc., 07:41" },
  {
    token: "sur-titre",
    size: "12 px · capitales",
    className: "text-[12px] font-semibold tracking-[0.18em] text-sky-ink uppercase",
    sample: "Montant encaissé",
  },
  { token: "chiffres", size: "tabulaires", className: "tabular text-[19px] font-medium text-ink", sample: "07:05 → 12:26 · 1 990,95 €" },
];

const statusRows: { title: string; statuses: BookingStatus[] }[] = [
  { title: "Cycle normal : le cercle se remplit", statuses: ["draft", "pending_payment", "paid", "confirmed"] },
  { title: "Exceptions : regard humain, échec", statuses: ["needs_review", "payment_failed"] },
  { title: "Fins de parcours", statuses: ["expired", "cancelled", "refunded"] },
];

/** Date du jour à la requête (jamais figée au build), pour le calendrier de démonstration. */
async function LiveSearchForm() {
  await io();
  return <SearchForm today={todayIso()} />;
}

const radii = [
  { label: "8", className: "rounded-sm" },
  { label: "12", className: "rounded-md" },
  { label: "16", className: "rounded-lg" },
  { label: "20", className: "rounded-xl" },
  { label: "28", className: "rounded-2xl" },
];

const elevations = [
  { label: "card", className: "shadow-card ring-1 ring-line" },
  { label: "raised", className: "shadow-raised" },
  { label: "float", className: "shadow-float" },
];

const motion = [
  "Apparition : 180 ms, fondu.",
  "Entrée d'un panneau : 240 ms, légère montée.",
  "Survol : 200 à 300 ms, courbe amortie ; une carte de vol se soulève de 2 px.",
  "Résultats : les cartes arrivent en cascade, 40 ms d'écart.",
  "Attente : l'avion parcourt l'arc du logo pendant la recherche.",
  "prefers-reduced-motion : animations coupées.",
];
