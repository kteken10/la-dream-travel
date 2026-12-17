import { ArrowRight, Check, Search } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BookingStatusBadge } from "@/components/admin/status-badge";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Eyebrow, Horizon } from "@/components/brand/signature";
import { FieldSpecimens } from "@/components/design/field-specimens";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Container } from "@/components/ui/surfaces";
import { contrastRatio } from "@/design/contrast";
import { colorGroups } from "@/design/tokens";
import type { BookingStatus } from "@/modules/booking/domain/status";

export const metadata: Metadata = {
  title: "Design system",
  description: "Horizon, la direction artistique de L.A Dream Travel : principes, couleurs, typographie, composants.",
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
          Horizon, <em className="text-ink-2">la lumière avant le départ.</em>
        </h1>
        <p className="text-[17px] leading-relaxed text-ink-2">
          Un fond blanc, un bleu nuit pour tout ce qui agit, un champagne pour signer. La qualité vient de l&apos;espace, de la typographie
          et de la précision des états, pas de la décoration.
        </p>
      </header>

      <Section eyebrow="01" title="Principes">
        <ol className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
          {principles.map(({ title, text }, i) => (
            <li key={title} className="flex flex-col gap-3 bg-surface p-7">
              <span className="font-display text-[32px] leading-none text-gold">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="text-[16px] font-semibold text-ink">{title}</h3>
              <p className="text-[14.5px] leading-relaxed text-ink-2">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        eyebrow="02"
        title="Couleurs"
        aside="Contrastes calculés ici et vérifiés par un test automatique : texte courant ≥ 4,5:1, texte principal ≥ 7:1."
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
        aside="Instrument Serif pour les titres et les grands chiffres, jamais en gras. Geist pour l'interface, avec chiffres alignés dès qu'on compare."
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

          <Specimen title="Statuts" note="Icône, mot et couleur : l'état reste lisible sans la couleur, et à l'impression.">
            <div className="flex flex-wrap gap-2">
              {statuses.map((s) => (
                <BookingStatusBadge key={s} status={s} />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="gold">Le moins cher</Badge>
              <Badge tone="neutral">Démo</Badge>
              <Badge tone="accent">Sélection</Badge>
            </div>
          </Specimen>

          <Specimen title="Messages" note="Un ton par situation, une phrase qui dit quoi faire ensuite.">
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
        </div>
      </Section>

      <Section
        eyebrow="05"
        title="Signature"
        aside="Le soleil qui se couche sur l'horizon : il ouvre le logo, ponctue les séparateurs et précède les sur-titres."
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-line p-8">
            <Logo />
          </div>
          <div className="flex min-h-48 items-center justify-center rounded-xl bg-accent p-8">
            <Logo inverse />
          </div>
          <div className="flex min-h-48 items-center justify-center gap-6 rounded-xl bg-subtle p-8">
            <LogoMark className="size-14" />
            <LogoMark className="size-9" />
            <LogoMark className="size-6" />
          </div>
          <div className="flex flex-col justify-center gap-8 rounded-xl border border-line p-8 lg:col-span-3">
            <Eyebrow>Sur-titre : filet champagne et capitales espacées</Eyebrow>
            <Horizon />
          </div>
        </div>
      </Section>

      <Section eyebrow="06" title="Formes, élévation, mouvement">
        <div className="grid gap-6 lg:grid-cols-3">
          <Specimen title="Rayons" note="Plus un élément est grand, plus il s'arrondit.">
            <div className="flex items-end gap-3">
              {radii.map(({ label, className }) => (
                <div key={label} className="flex flex-col items-center gap-2">
                  <div className={`size-14 border border-line-strong bg-subtle ${className}`} />
                  <span className="font-mono text-[11px] text-ink-3">{label}</span>
                </div>
              ))}
            </div>
          </Specimen>
          <Specimen title="Élévation" note="Presque rien au repos ; une ombre longue et douce pour ce qui flotte.">
            <div className="flex gap-4">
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
                  <Check className="mt-0.5 size-4 shrink-0 text-gold-ink" aria-hidden />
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
          <span className="font-display text-[22px] text-gold">{eyebrow}</span>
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
    title: "Le blanc d'abord",
    text: "L'espace porte la qualité. Peu de cadres, des filets fins, des marges généreuses : l'œil va directement à l'essentiel.",
  },
  {
    title: "Une seule couleur d'action",
    text: "Le bleu nuit désigne ce qui se clique ou se choisit. Rien d'autre ne le porte, pour qu'il reste un signal.",
  },
  {
    title: "Le champagne signe, il ne parle pas",
    text: "Filets, soleil du logo, numéros d'étapes, distinctions. Il ne sert au texte que dans sa variante foncée, lisible.",
  },
  {
    title: "Un état ne repose jamais sur la couleur seule",
    text: "Chaque statut associe une icône et un mot. Les erreurs disent ce qui s'est passé et ce qu'il faut faire ensuite.",
  },
];

const displayScale = [
  {
    token: "display-2xl",
    size: "76 px · accueil",
    className: "font-display text-[52px] leading-none text-ink sm:text-display-2xl",
    sample: "Le monde vous attend",
  },
  { token: "display-xl", size: "56 px · grands titres", className: "font-display text-display-xl text-ink", sample: "Au juste prix" },
  { token: "display-lg", size: "44 px · sections", className: "font-display text-display-lg text-ink", sample: "Huit envies d'ailleurs" },
  { token: "display-md", size: "36 px · pages", className: "font-display text-display-md text-ink", sample: "Tableau de bord" },
  {
    token: "display-sm",
    size: "28 px · fenêtres",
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
    size: "10,5–11,5 px · capitales",
    className: "text-[11px] font-medium tracking-[0.16em] text-ink-3 uppercase",
    sample: "Montant encaissé",
  },
  { token: "chiffres", size: "tabulaires", className: "tabular text-[19px] font-medium text-ink", sample: "07:05 → 12:26 · 1 990,95 €" },
];

const statuses: BookingStatus[] = ["confirmed", "paid", "pending_payment", "payment_failed", "needs_review", "cancelled"];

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
  "Survol : 200 à 300 ms, courbe amortie.",
  "prefers-reduced-motion : animations coupées.",
];
