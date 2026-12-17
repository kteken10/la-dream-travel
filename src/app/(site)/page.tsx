import { ArrowUpRight, BadgeCheck, Layers, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Eyebrow, FlightArc } from "@/components/brand/signature";
import { Photo, PhotoCredit } from "@/components/media/photo";
import { SearchForm } from "@/components/search/search-form";
import { SearchFormSkeleton } from "@/components/search/search-form-skeleton";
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
            <div className="flex max-w-2xl flex-col gap-3">
              <Eyebrow>Inspirations au départ de Paris</Eyebrow>
              <h2 id="destinations-titre" className="font-display text-[32px] text-ink sm:text-display-lg">
                Où partez-vous <span className="text-sky-ink">cette fois</span> ?
              </h2>
            </div>
            <p className="max-w-sm text-[14.5px] leading-relaxed text-ink-2">
              Un clic lance la recherche d&apos;un aller-retour d&apos;une semaine, dans trois semaines. Vous ajustez ensuite.
            </p>
          </div>
          <Suspense fallback={<DestinationsSkeleton />}>
            <Destinations />
          </Suspense>
          <DestinationCredits />
        </Container>
      </section>

      <Promises />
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

const assurances = [
  { icon: BadgeCheck, title: "Tarif reconfirmé", text: "auprès de la compagnie, juste avant le paiement" },
  { icon: ShieldCheck, title: "Aucun débit surprise", text: "vous payez le montant accepté, ni plus ni moins" },
  { icon: Layers, title: "Plusieurs fournisseurs", text: "comparés et classés, frais de service compris" },
];

function Assurances() {
  return (
    <ul className="mt-6 grid gap-2.5 sm:mt-8 sm:grid-cols-3 sm:gap-6">
      {assurances.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-center gap-3 rounded-2xl px-1 sm:justify-center sm:gap-3.5 sm:px-2 sm:py-1">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-soft text-sky-ink">
            <Icon className="size-[18px]" aria-hidden />
          </span>
          <span className="flex flex-col text-[13.5px] leading-snug">
            <span className="font-semibold text-ink">{title}</span>
            <span className="hidden text-ink-3 sm:inline">{text}</span>
          </span>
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
                <span className="hidden size-10 shrink-0 translate-y-1 items-center justify-center rounded-full bg-white text-accent opacity-0 sm:flex shadow-raised transition-[opacity,transform] duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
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

/* ----------------------------------------------------------------------------- Engagements */

const promises = [
  {
    icon: Layers,
    title: "Nous comparons",
    text: "Les offres de plusieurs fournisseurs sont réunies, dédoublonnées et classées du moins cher au plus cher, frais de service compris.",
  },
  {
    icon: BadgeCheck,
    title: "Nous reconfirmons",
    text: "Juste avant le paiement, le tarif est vérifié auprès de la compagnie. S'il a changé, vous le voyez et vous décidez.",
  },
  {
    icon: ShieldCheck,
    title: "Vous êtes protégé",
    text: "Une réservation n'est payée qu'à réception de la confirmation signée du prestataire de paiement, jamais sur la seule page de retour.",
  },
];

function Promises() {
  return (
    <section className="mt-24 sm:mt-32" aria-labelledby="methode-titre">
      <div className="bg-[linear-gradient(180deg,var(--color-sky-soft)_0%,#ffffff_100%)] py-16 sm:py-24">
        <Container>
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
            <Eyebrow>Réserver en confiance</Eyebrow>
            <h2 id="methode-titre" className="font-display text-[32px] text-ink sm:text-display-lg">
              Le bon prix, <span className="text-sky-ink">sans mauvaise surprise</span>
            </h2>
          </div>
          <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {promises.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative flex flex-col items-center gap-4 text-center">
                {i < promises.length - 1 && (
                  <FlightArc stretch className="absolute top-2 left-[calc(50%+50px)] hidden h-8 w-[calc(100%-100px+2rem)] md:block" />
                )}
                <span className="relative flex size-[68px] items-center justify-center rounded-full bg-white text-accent shadow-raised ring-1 ring-sky-line">
                  <Icon className="size-6" strokeWidth={1.75} aria-hidden />
                  <span className="absolute -top-1 -right-1 flex size-6 items-center justify-center rounded-full bg-sky text-[11px] font-bold text-accent">
                    {i + 1}
                  </span>
                </span>
                <h3 className="mt-1 text-[18px] font-bold text-ink">{title}</h3>
                <p className="max-w-xs text-[14.5px] leading-relaxed text-ink-2">{text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </div>
    </section>
  );
}
