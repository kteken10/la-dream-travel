import { ArrowUpRight, BadgeCheck, Check, Layers, ShieldCheck, TrendingUp } from "lucide-react";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Eyebrow, FlightArc } from "@/components/brand/signature";
import { Photo, PhotoCredit } from "@/components/media/photo";
import { SearchForm } from "@/components/search/search-form";
import { SearchFormSkeleton } from "@/components/search/search-form-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Price } from "@/components/ui/price";
import { StatusGlyph } from "@/components/ui/status";
import { Container } from "@/components/ui/surfaces";
import { roundTrip, searchHref } from "@/content/demo-scenarios";
import { curatedImage, type ImageId } from "@/content/images";
import { cn } from "@/lib/cn";
import { distanceKm, findAirport } from "@/modules/flights/domain/airports";
import { todayIso } from "@/shared/format";

/** Date du jour à Paris, calculée à chaque requête (jamais figée au moment du build). */
async function today() {
  await io();
  return todayIso();
}

export default function HomePage() {
  const hero = curatedImage("hero");
  return (
    <>
      {/* Ouverture : la photo occupe toute la largeur, l'en-tête se pose dessus en transparence. */}
      <section className="relative isolate overflow-hidden bg-accent">
        <div className="absolute inset-0 -z-10">
          <Photo
            image={hero}
            sizes="100vw"
            preload
            decorative
            className="animate-hero-drift object-[50%_55%] motion-reduce:animate-none"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(100deg,rgb(9_21_50/0.78)_0%,rgb(9_21_50/0.45)_42%,rgb(9_21_50/0.05)_75%)]"
          />
          {/* Téléphone : le titre couvre toute la largeur, sable compris ; un voile uniforme garde le blanc lisible. */}
          <div aria-hidden className="absolute inset-0 bg-[rgb(9_21_50/0.28)] sm:hidden" />
          <div aria-hidden className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[rgb(9_21_50/0.55)] to-transparent" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[rgb(9_21_50/0.55)] to-transparent" />
        </div>
        <Container className="pt-36 pb-44 sm:pt-44 sm:pb-52 lg:pt-48 lg:pb-60">
          <div className="max-w-2xl">
            <Eyebrow inverse className="animate-rise-in">
              Agence de voyages · Vols internationaux
            </Eyebrow>
            <h1 className="mt-5 font-display text-[44px] leading-[1.04] font-extrabold tracking-[-0.035em] text-white [text-wrap:balance] sm:text-display-xl lg:text-display-2xl">
              Le monde vous attend,{" "}
              <span className="relative inline-block whitespace-nowrap">
                au juste prix.
                <SwooshUnderline />
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-[16.5px] leading-relaxed text-white/90 [text-shadow:0_1px_14px_rgb(9_21_50/0.45)] sm:text-[18px]">
              Nous comparons les compagnies, reconfirmons chaque tarif juste avant le paiement et ne débitons jamais un montant que
              vous n&apos;avez pas accepté.
            </p>
          </div>
        </Container>
        <PhotoCredit
          image={hero}
          className="absolute top-[88px] right-5 hidden rounded-full bg-black/25 px-2.5 py-1 text-white/85 backdrop-blur-sm sm:block lg:right-8"
        />
      </section>

      <Container className="relative z-10 -mt-32 sm:-mt-36 lg:-mt-40">
        <div id="recherche" className="rounded-[28px] bg-surface p-5 shadow-float ring-1 ring-black/5 sm:p-7 lg:p-8">
          <Suspense fallback={<SearchFormSkeleton />}>
            <HomeSearchForm />
          </Suspense>
        </div>
        <Assurances />
      </Container>

      <section className="mt-24 sm:mt-28" aria-labelledby="destinations-titre">
        <Container>
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between lg:mb-12">
            <h2 id="destinations-titre" className="max-w-xl font-display text-[32px] text-ink sm:text-display-lg">
              Où partez-vous cette fois ?
            </h2>
            <p className="max-w-sm text-[14.5px] leading-relaxed text-ink-2">
              Au départ de Paris, un clic lance la recherche d&apos;un aller-retour d&apos;une semaine, dans trois semaines. Vous
              ajustez ensuite.
            </p>
          </div>
          <Suspense fallback={<DestinationsSkeleton />}>
            <Destinations />
          </Suspense>
          <DestinationCredits />
        </Container>
      </section>

      <PriceGuarantee />
    </>
  );
}

/** Soulignement en arc, repris du geste du logo. */
function SwooshUnderline() {
  return (
    <svg
      viewBox="0 0 300 24"
      preserveAspectRatio="none"
      aria-hidden
      className="absolute -bottom-2 left-0 h-[0.28em] w-[96%] overflow-visible sm:-bottom-3"
    >
      <path d="M3 18 C 80 4, 200 2, 297 12" fill="none" className="stroke-sky" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

async function HomeSearchForm() {
  return (
    <SearchForm
      today={await today()}
      note="Tarifs comparés entre nos fournisseurs, frais de service inclus. Aucun débit sans votre accord."
    />
  );
}

/* ----------------------------------------------------------------------------- Assurances */

const assurances = ["Tarif reconfirmé juste avant le paiement", "Aucun débit sans votre accord", "Plusieurs fournisseurs comparés"];

function Assurances() {
  return (
    <ul className="mt-5 flex flex-col gap-2 px-1 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-8">
      {assurances.map((text) => (
        <li key={text} className="flex items-center gap-2 text-[13.5px] font-medium text-ink-2">
          <Check className="size-4 shrink-0 text-sky-ink" strokeWidth={2.5} aria-hidden />
          {text}
        </li>
      ))}
    </ul>
  );
}

/* ----------------------------------------------------------------------------- Destinations */

/**
 * Mosaïque : les destinations phares de L.A Dream Travel (Afrique du Sud, Tanzanie, Mozambique) en tête,
 * puis de grands classiques ; Los Angeles en large pour clore, clin d'œil au nom de la marque.
 */
const destinations: { code: string; image: ImageId; span?: "feature" | "wide" }[] = [
  { code: "CPT", image: "CPT", span: "feature" },
  { code: "ZNZ", image: "ZNZ" },
  { code: "MPM", image: "MPM" },
  { code: "LIS", image: "LIS" },
  { code: "NYC", image: "JFK" },
  { code: "RAK", image: "RAK" },
  { code: "TYO", image: "HND" },
  { code: "LAX", image: "LAX", span: "wide" },
];

/** Durée de vol estimée (croisière ~820 km/h, plus roulage), arrondie aux 5 minutes : un ordre de grandeur. */
function approximateFlight(km: number): string {
  const minutes = Math.round(((km / 820) * 60 + 35) / 5) * 5;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

const mosaic = "grid auto-rows-[200px] grid-cols-2 gap-3 sm:auto-rows-[240px] sm:gap-4 lg:grid-cols-4 lg:auto-rows-[250px] lg:gap-5";
const spanClass = { feature: "col-span-2 row-span-2", wide: "col-span-2" } as const;

async function Destinations() {
  const date = await today();
  return (
    <ul className={mosaic}>
      {destinations.map(({ code, image: imageId, span }) => {
        const airport = findAirport(code)!;
        const image = curatedImage(imageId);
        const km = distanceKm("PAR", code);
        const feature = span === "feature";
        return (
          <li key={code} className={cn(span && spanClass[span])}>
            <Link
              href={searchHref(roundTrip(code, date))}
              className="group relative isolate flex h-full overflow-hidden rounded-[24px] bg-muted"
              aria-label={`Vols Paris – ${airport.city}, ${airport.country}`}
            >
              <Photo
                image={image}
                decorative
                sizes={feature ? "(min-width: 1024px) 620px, 100vw" : "(min-width: 1024px) 310px, 50vw"}
                className="-z-10 transition-transform duration-[900ms] ease-out group-hover:scale-[1.06]"
              />
              <div
                aria-hidden
                className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_45%,rgb(9_21_50/0.78)_100%)] transition-opacity duration-500 group-hover:opacity-90"
              />
              <div className="mt-auto flex w-full items-end justify-between gap-3 p-4 sm:p-5">
                <div className="flex min-w-0 flex-col gap-1 text-white">
                  <span className={cn("font-display leading-none tracking-[-0.02em]", feature ? "text-[30px] sm:text-[40px]" : "text-[21px] sm:text-[24px]")}>
                    {airport.city}
                  </span>
                  <span className="flex flex-col text-[12.5px] leading-snug text-white/80 sm:flex-row sm:flex-wrap sm:gap-x-1 sm:text-[13px]">
                    <span>{airport.country}</span>
                    <span className="whitespace-nowrap">
                      <span aria-hidden className="hidden sm:inline">· </span>env. {approximateFlight(km)} de vol
                    </span>
                  </span>
                </div>
                <span className="absolute top-4 right-4 hidden size-10 -translate-y-1 items-center justify-center rounded-full bg-white text-accent opacity-0 shadow-raised transition-[opacity,transform] duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 sm:flex">
                  <ArrowUpRight className="size-4" aria-hidden />
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Crédits Unsplash des destinations, réunis sous la mosaïque plutôt que posés sur chaque photo. */
function DestinationCredits() {
  const credited = destinations.flatMap(({ image }) => {
    const img = curatedImage(image);
    return img ? [img] : [];
  });
  if (credited.length === 0) return null;
  return (
    <p className="mt-6 text-xs leading-relaxed text-ink-3">
      Photos :{" "}
      {credited.map((img, i) => (
        <span key={img.unsplashId}>
          <a href={img.authorUrl} target="_blank" rel="noopener noreferrer" className="hover:text-ink hover:underline">
            {img.author}
          </a>
          {i < credited.length - 1 ? ", " : " "}
        </span>
      ))}
      sur{" "}
      <a
        href="https://unsplash.com/?utm_source=la_dream_travel&utm_medium=referral"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-ink hover:underline"
      >
        Unsplash
      </a>
      .
    </p>
  );
}

function DestinationsSkeleton() {
  return (
    <div className={mosaic} aria-hidden>
      {destinations.map((d) => (
        <div key={d.code} className={cn("rounded-[24px] bg-muted", d.span && spanClass[d.span])} />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------- Prix garanti */

const guarantees = [
  {
    icon: Layers,
    title: "Comparés",
    text: "Les offres de plusieurs fournisseurs sont réunies et classées, frais de service compris : le prix affiché est le prix payé.",
  },
  {
    icon: BadgeCheck,
    title: "Reconfirmés",
    text: "Juste avant le paiement, le tarif est revérifié auprès de la compagnie. S'il a bougé, vous voyez l'écart et vous décidez.",
  },
  {
    icon: ShieldCheck,
    title: "Protégés",
    text: "Votre réservation n'est payée qu'à réception de la confirmation signée du prestataire de paiement.",
  },
];

/**
 * La promesse de la marque montrée par le produit lui-même : l'écran qui s'affiche quand un tarif change
 * avant le paiement (le scénario 430 € → 495 € du parcours), reproduit à l'identique, en vitrine.
 */
function PriceGuarantee() {
  return (
    <section className="mt-28 mb-12 sm:mt-36 sm:mb-24" aria-labelledby="garantie-titre">
      <Container>
        <div className="grid items-center gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
          <div className="flex flex-col">
            <h2 id="garantie-titre" className="max-w-lg font-display text-[32px] text-ink [text-wrap:balance] sm:text-display-lg">
              Si le prix change, vous le savez avant de payer.
            </h2>
            <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-ink-2">
              Entre la recherche et le paiement, un tarif aérien peut bouger. Nous le reconfirmons au dernier moment et vous montrons
              l&apos;écart : rien n&apos;est débité sans votre accord, et vos informations restent saisies.
            </p>
            <ul className="mt-10 flex flex-col gap-6">
              {guarantees.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-accent text-white">
                    <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="text-[16px] font-bold text-ink">{title}</span>
                    <span className="max-w-md text-[14.5px] leading-relaxed text-ink-2">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <figure className="relative">
            <div
              aria-hidden
              className="relative isolate h-[440px] overflow-hidden rounded-[32px] bg-accent sm:h-[500px]"
            >
              <div className="absolute inset-0 -z-10 bg-[radial-gradient(90%_70%_at_85%_10%,rgb(50_168_221/0.45),transparent_60%),radial-gradient(70%_60%_at_0%_100%,rgb(32_149_174/0.5),transparent_65%)]" />
              <FlightArc stretch className="absolute top-16 left-10 h-40 w-[78%] opacity-70" />
            </div>

            <div aria-hidden className="absolute top-8 right-6 flex items-center gap-2.5 rounded-full bg-surface py-2 pr-4 pl-2.5 text-[13px] font-semibold text-ink shadow-raised sm:right-10">
              <StatusGlyph kind="done" />
              Tarif revérifié auprès de la compagnie
            </div>

            <div
              aria-hidden
              className="absolute inset-x-5 bottom-8 rounded-[24px] bg-surface p-5 shadow-float sm:inset-x-auto sm:right-10 sm:bottom-12 sm:left-10 sm:p-6"
            >
              <p className="text-[17px] font-bold text-ink">Le prix de ce vol a changé</p>
              <p className="mt-1 text-[13px] text-ink-2">La compagnie a modifié son tarif. Rien n&apos;a été débité.</p>
              <div className="mt-4 flex items-end justify-between gap-3 rounded-2xl bg-subtle px-4 py-3.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] font-medium text-ink-3">Prix affiché</span>
                  <span className="tabular text-[18px] font-bold text-ink-3 line-through decoration-2">430 €</span>
                </div>
                <span className="mb-1 flex items-center gap-1 text-[12.5px] font-semibold text-sun-ink">
                  <TrendingUp className="size-3.5" />
                  +65 €
                </span>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[12px] font-medium text-ink-3">Nouveau prix</span>
                  <Price cents={49_500} className="text-[28px]" />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <span className={buttonVariants({ variant: "secondary", size: "sm" })}>Voir d&apos;autres vols</span>
                <span className={buttonVariants({ size: "sm" })}>Accepter 495 €</span>
              </div>
            </div>
            <figcaption className="sr-only">
              Aperçu de l&apos;écran de vérification : le tarif est passé de 430 € à 495 €, le client accepte ou choisit un autre vol.
            </figcaption>
          </figure>
        </div>
      </Container>
    </section>
  );
}
