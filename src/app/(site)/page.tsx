import { ArrowRight, ArrowUpRight, BadgeCheck, CircleAlert, Layers, ShieldCheck, TrendingUp } from "lucide-react";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { Eyebrow } from "@/components/brand/signature";
import { Photo, PhotoCredit } from "@/components/media/photo";
import { SearchForm } from "@/components/search/search-form";
import { SearchFormSkeleton } from "@/components/search/search-form-skeleton";
import { Badge, Container } from "@/components/ui/surfaces";
import { curatedImage, type ImageId } from "@/content/images";
import { distanceKm, findAirport } from "@/modules/flights/domain/airports";
import type { SearchQuery } from "@/modules/flights/domain/types";
import { searchQueryToParams } from "@/modules/search/domain/query";
import { addDays, todayIso } from "@/shared/format";

/** Date du jour à Paris, calculée à chaque requête (jamais figée au moment du build). */
async function today() {
  await io();
  return todayIso();
}

const searchHref = (q: SearchQuery) => `/vols?${searchQueryToParams(q)}`;

function roundTrip(destination: string, from: string, origin = "PAR"): SearchQuery {
  const departureDate = addDays(from, 21);
  return {
    origin,
    destination,
    departureDate,
    returnDate: addDays(departureDate, 7),
    passengers: { adults: 1, children: 0, infants: 0 },
    cabin: "economy",
  };
}

export default function HomePage() {
  const hero = curatedImage("hero");
  return (
    <>
      <section className="pt-12 sm:pt-16 lg:pt-20">
        <Container>
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <Eyebrow>Agence de voyages en ligne</Eyebrow>
            <h1 className="mt-6 font-display text-[44px] leading-[1.02] tracking-[-0.015em] text-ink sm:text-display-xl lg:text-display-2xl">
              Le monde vous attend,
              <br />
              <em className="text-accent">au juste prix.</em>
            </h1>
            <p className="mt-6 max-w-xl text-[16.5px] leading-relaxed text-ink-2 sm:text-[17.5px]">
              Nous comparons les compagnies, vérifions chaque tarif juste avant le paiement et ne débitons jamais un montant que vous
              n&apos;avez pas accepté.
            </p>
          </div>

          <div className="relative mt-12 sm:mt-14">
            <div className="relative h-[240px] overflow-hidden rounded-[28px] bg-muted sm:h-[380px] lg:h-[460px]">
              <Photo image={hero} sizes="(min-width: 1280px) 1200px, 100vw" preload decorative className="object-[50%_60%]" />
              <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgb(8_18_31/0.28)_100%)]" />
              <PhotoCredit
                image={hero}
                className="absolute top-4 right-4 rounded-full bg-black/30 px-2.5 py-1 text-white/90 backdrop-blur-sm"
              />
            </div>
            <div id="recherche" className="relative z-10 -mt-20 px-2 sm:-mt-28 sm:px-6 lg:px-10">
              <div className="rounded-[24px] bg-surface p-5 shadow-float ring-1 ring-line/70 sm:p-7">
                <Suspense fallback={<SearchFormSkeleton />}>
                  <HomeSearchForm />
                </Suspense>
              </div>
            </div>
          </div>

          <ul className="mx-auto mt-10 grid max-w-4xl gap-4 text-[13.5px] text-ink-2 sm:grid-cols-3 sm:gap-6">
            {assurances.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center justify-center gap-2.5 text-center">
                <Icon className="size-4 shrink-0 text-gold-ink" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="mt-24 sm:mt-32" aria-labelledby="destinations-titre">
        <Container>
          <SectionTitle
            id="destinations-titre"
            eyebrow="Inspirations"
            title={
              <>
                Huit envies d&apos;ailleurs, <em>au départ de Paris</em>
              </>
            }
            aside="Un clic lance la recherche pour un aller-retour d'une semaine, dans trois semaines."
          />
          <Suspense fallback={<DestinationsSkeleton />}>
            <Destinations />
          </Suspense>
          <DestinationCredits />
        </Container>
      </section>

      <section className="mt-24 sm:mt-32" aria-labelledby="methode-titre">
        <Container>
          <div className="rounded-[28px] bg-subtle px-6 py-14 sm:px-12 sm:py-16 lg:px-16">
            <SectionTitle
              id="methode-titre"
              eyebrow="Notre méthode"
              title={
                <>
                  Trois engagements, <em>tenus à chaque réservation</em>
                </>
              }
            />
            <ol className="grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
              {promises.map(({ title, text }, i) => (
                <li key={title} className="flex flex-col gap-3 md:px-10 md:first:pl-0 md:last:pr-0">
                  <span className="font-display text-[44px] leading-none text-gold">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="mt-2 text-[17px] font-semibold text-ink">{title}</h3>
                  <p className="text-[14.5px] leading-relaxed text-ink-2">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </section>

      <section className="mt-24 sm:mt-32" aria-labelledby="essai-titre">
        <Container>
          <SectionTitle
            id="essai-titre"
            eyebrow="Démonstration"
            title={
              <>
                Deux imprévus, <em>rejoués à volonté</em>
              </>
            }
            aside="Le fournisseur de démonstration reproduit ces situations à l'identique. Ses compagnies et ses vols sont fictifs, et signalés comme tels dans les résultats."
          />
          <Suspense fallback={<ScenarioCardsSkeleton />}>
            <ScenarioCards />
          </Suspense>
        </Container>
      </section>
    </>
  );
}

async function HomeSearchForm() {
  return <SearchForm today={await today()} />;
}

function SectionTitle({ id, eyebrow, title, aside }: { id: string; eyebrow: string; title: ReactNode; aside?: string }) {
  return (
    <div className="mb-10 flex flex-col gap-5 lg:mb-12 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
      <div className="flex max-w-2xl flex-col gap-4">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 id={id} className="font-display text-[34px] leading-[1.08] text-ink sm:text-display-lg [&_em]:text-ink-2">
          {title}
        </h2>
      </div>
      {aside && <p className="max-w-sm text-[14.5px] leading-relaxed text-ink-2 lg:pb-2">{aside}</p>}
    </div>
  );
}

/* ----------------------------------------------------------------------------- Scénarios */

const scenarios = [
  {
    icon: TrendingUp,
    tone: "warning" as const,
    tag: "Changement de prix",
    title: "Paris → Lisbonne",
    text: "Le vol X1 430 de 07 h 05 est affiché à 430 €. À la vérification, la compagnie le propose à 495 € : vous choisissez en connaissance de cause, sans ressaisir vos informations.",
    destination: "LIS",
  },
  {
    icon: CircleAlert,
    tone: "danger" as const,
    tag: "Vol complet",
    title: "Paris → Rome",
    text: "Le vol X2 412 de 12 h 30 n'a plus de place au moment de la vérification. Le parcours le signale et propose les autres vols du même trajet.",
    destination: "ROM",
  },
];

async function ScenarioCards() {
  const date = await today();
  return (
    <ul className="grid gap-5 md:grid-cols-2">
      {scenarios.map(({ icon: Icon, tone, tag, title, text, destination }) => (
        <li key={tag}>
          <Link
            href={searchHref(roundTrip(destination, date))}
            className="group flex h-full flex-col gap-4 rounded-[22px] border border-line bg-surface p-6 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised sm:p-8"
          >
            <div className="flex items-center gap-2">
              <Badge tone={tone}>
                <Icon aria-hidden />
                {tag}
              </Badge>
              <Badge tone="neutral">Démo</Badge>
            </div>
            <h3 className="font-display text-[30px] leading-tight text-ink">{title}</h3>
            <p className="text-[14.5px] leading-relaxed text-ink-2">{text}</p>
            <span className="mt-auto inline-flex items-center gap-2 pt-2 text-[14px] font-medium text-ink">
              Essayer ce parcours
              <ArrowRight className="size-4 text-gold-ink transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ScenarioCardsSkeleton() {
  return (
    <div className="grid gap-5 md:grid-cols-2" aria-hidden>
      {[0, 1].map((i) => (
        <div key={i} className="h-64 rounded-[22px] border border-line" />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------- Destinations */

const destinations: { code: string; image: ImageId }[] = [
  { code: "LIS", image: "LIS" },
  { code: "NYC", image: "JFK" },
  { code: "RAK", image: "RAK" },
  { code: "TYO", image: "HND" },
  { code: "ROM", image: "FCO" },
  { code: "YUL", image: "YUL" },
  { code: "KEF", image: "KEF" },
  { code: "LAX", image: "LAX" },
];

/** Durée de vol estimée (croisière ~820 km/h, plus roulage), arrondie aux 5 minutes : un ordre de grandeur. */
function approximateFlight(km: number): string {
  const minutes = Math.round(((km / 820) * 60 + 35) / 5) * 5;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

async function Destinations() {
  const date = await today();
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
      {destinations.map(({ code, image: imageId }) => {
        const airport = findAirport(code)!;
        const image = curatedImage(imageId);
        const km = distanceKm("PAR", code);
        return (
          <li key={code}>
            <Link href={searchHref(roundTrip(code, date))} className="group flex flex-col gap-4 rounded-[22px]">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[22px] bg-muted">
                <Photo
                  image={image}
                  sizes="(min-width: 1024px) 290px, 50vw"
                  className="transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
                <span className="absolute right-3 bottom-3 flex size-10 translate-y-1 items-center justify-center rounded-full bg-white/90 text-ink opacity-0 shadow-raised backdrop-blur transition-[opacity,transform] duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                  <ArrowUpRight className="size-4" aria-hidden />
                </span>
              </div>
              <div className="flex flex-col gap-1 px-1">
                <span className="font-display text-[26px] leading-none text-ink">{airport.city}</span>
                <span className="flex flex-col text-[13.5px] leading-snug text-ink-3 sm:flex-row sm:flex-wrap sm:gap-x-1.5">
                  <span>{airport.country}</span>
                  <span aria-hidden className="hidden sm:inline">
                    ·
                  </span>
                  <span>environ {approximateFlight(km)} de vol</span>
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Crédits Unsplash des destinations, réunis sous la grille plutôt que posés sur chaque photo. */
function DestinationCredits() {
  const credited = destinations.flatMap(({ image }) => {
    const img = curatedImage(image);
    return img ? [img] : [];
  });
  if (credited.length === 0) return null;
  return (
    <p className="mt-10 text-xs leading-relaxed text-ink-3">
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
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4" aria-hidden>
      {destinations.map((d) => (
        <div key={d.code} className="flex flex-col gap-4">
          <div className="aspect-[4/5] rounded-[22px] bg-muted" />
          <div className="h-12" />
        </div>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------- Engagements */

const promises = [
  {
    title: "Nous comparons",
    text: "Les offres de plusieurs fournisseurs sont réunies, dédoublonnées et classées du moins cher au plus cher, frais de service compris.",
  },
  {
    title: "Nous vérifions",
    text: "Juste avant le paiement, le tarif est reconfirmé auprès de la compagnie. S'il a changé, vous le voyez et vous décidez.",
  },
  {
    title: "Vous êtes protégé",
    text: "Une réservation n'est payée qu'à réception de la confirmation signée du prestataire de paiement, jamais sur la seule page de retour.",
  },
];

const assurances = [
  { icon: BadgeCheck, text: "Tarif reconfirmé avant le paiement" },
  { icon: ShieldCheck, text: "Aucun débit sans votre accord" },
  { icon: Layers, text: "Plusieurs fournisseurs comparés" },
];
