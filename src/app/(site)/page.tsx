import { ArrowRight, BadgeCheck, CircleAlert, Layers, ShieldCheck, TrendingUp } from "lucide-react";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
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
      <section className="relative isolate overflow-hidden bg-ink">
        <Photo image={hero} sizes="100vw" preload decorative className="-z-10 opacity-90" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(105deg,rgb(10_22_33/0.78)_0%,rgb(10_22_33/0.45)_55%,rgb(10_22_33/0.1)_100%)]" />
        <Container className="flex min-h-[380px] flex-col justify-center pt-14 pb-36 sm:min-h-[440px] sm:pb-40">
          <p className="text-xs font-semibold tracking-[0.14em] text-white/80 uppercase">Comparateur de vols</p>
          <h1 className="mt-3 max-w-xl font-display text-[40px] leading-[1.05] font-medium tracking-tight text-white sm:text-[56px]">
            Le bon vol, au prix juste.
          </h1>
          <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-white/85">
            Nous comparons plusieurs fournisseurs, vérifions le tarif juste avant le paiement et ne débitons jamais un montant
            que vous n&apos;avez pas accepté.
          </p>
        </Container>
        <PhotoCredit image={hero} className="absolute top-3 right-4 text-white/70 sm:right-6" />
      </section>

      <Container className="relative -mt-28 sm:-mt-32" id="recherche">
        <div className="rounded-2xl bg-surface p-5 shadow-float ring-1 ring-line sm:p-7">
          <Suspense fallback={<SearchFormSkeleton />}>
            <HomeSearchForm />
          </Suspense>
        </div>
      </Container>

      <Container className="mt-16 sm:mt-20">
        <SectionTitle
          eyebrow="Pour essayer"
          title="Deux situations délicates, rejouées à volonté"
          description="Le fournisseur de démonstration reproduit des cas réels de façon déterministe. Ses compagnies et ses vols sont fictifs, et signalés comme tels dans les résultats."
        />
        <Suspense fallback={<ScenarioCardsSkeleton />}>
          <ScenarioCards />
        </Suspense>
      </Container>

      <Container className="mt-16 sm:mt-20">
        <SectionTitle eyebrow="Inspiration" title="Au départ de Paris" />
        <Suspense fallback={<DestinationsSkeleton />}>
          <Destinations />
        </Suspense>
        <DestinationCredits />
      </Container>

      <Container className="mt-16 mb-20 sm:mt-20">
        <ul className="grid gap-4 md:grid-cols-3">
          {promises.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4 rounded-xl bg-surface p-5 ring-1 ring-line">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
                <Icon className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="font-semibold text-ink">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </>
  );
}

async function HomeSearchForm() {
  return <SearchForm today={await today()} />;
}

function SectionTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <div className="mb-6 flex max-w-2xl flex-col gap-1.5">
      <p className="text-xs font-semibold tracking-[0.12em] text-accent-ink uppercase">{eyebrow}</p>
      <h2 className="font-display text-[26px] leading-tight font-medium tracking-tight text-ink sm:text-[30px]">{title}</h2>
      {description && <p className="text-[15px] leading-relaxed text-ink-2">{description}</p>}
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
    <ul className="grid gap-4 md:grid-cols-2">
      {scenarios.map(({ icon: Icon, tone, tag, title, text, destination }) => (
        <li key={tag}>
          <Link
            href={searchHref(roundTrip(destination, date))}
            className="group flex h-full flex-col gap-3 rounded-xl bg-surface p-5 ring-1 ring-line transition-shadow hover:shadow-raised hover:ring-line-strong sm:p-6"
          >
            <div className="flex items-center gap-2">
              <Badge tone={tone}>
                <Icon className="size-3.5" aria-hidden />
                {tag}
              </Badge>
              <Badge tone="neutral">Démo</Badge>
            </div>
            <h3 className="text-lg font-semibold text-ink">{title}</h3>
            <p className="text-sm leading-relaxed text-ink-2">{text}</p>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-accent">
              Lancer la recherche
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ScenarioCardsSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-hidden>
      {[0, 1].map((i) => (
        <div key={i} className="h-52 rounded-xl bg-surface ring-1 ring-line" />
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

const kmFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

async function Destinations() {
  const date = await today();
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {destinations.map(({ code, image: imageId }) => {
        const airport = findAirport(code)!;
        const image = curatedImage(imageId);
        const km = Math.round(distanceKm("PAR", code) / 10) * 10;
        return (
          <li key={code} className="group relative aspect-[4/5] overflow-hidden rounded-xl bg-muted sm:aspect-[3/4]">
            <Photo
              image={image}
              sizes="(min-width: 1024px) 270px, 50vw"
              className="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(10_22_33/0.78)_100%)]" />
            <Link
              href={searchHref(roundTrip(code, date))}
              className="absolute inset-0 flex flex-col justify-end p-4 text-white"
              aria-label={`Rechercher un vol Paris → ${airport.city}`}
            >
              <span className="text-lg leading-tight font-semibold">{airport.city}</span>
              <span className="text-sm text-white/80">
                {airport.country}
                <span className="whitespace-nowrap"> · {kmFormat.format(km)} km</span>
              </span>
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
    <p className="mt-3 text-xs leading-relaxed text-ink-3">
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
      <a href="https://unsplash.com/?utm_source=la_dream_travel&utm_medium=referral" target="_blank" rel="noopener noreferrer" className="hover:text-ink hover:underline">
        Unsplash
      </a>
      .
    </p>
  );
}

function DestinationsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-hidden>
      {destinations.map((d) => (
        <div key={d.code} className="aspect-[4/5] rounded-xl bg-muted sm:aspect-[3/4]" />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------- Engagements */

const promises = [
  {
    icon: Layers,
    title: "Plusieurs fournisseurs comparés",
    text: "Les offres sont réunies, dédoublonnées et classées du moins cher au plus cher, frais de service compris.",
  },
  {
    icon: BadgeCheck,
    title: "Prix vérifié avant paiement",
    text: "Le tarif est reconfirmé auprès du fournisseur. S'il change, vous décidez : rien n'est débité sans votre accord.",
  },
  {
    icon: ShieldCheck,
    title: "Paiement sécurisé",
    text: "Une réservation n'est payée qu'à réception de la notification du prestataire, vérifiée par le serveur, jamais sur la seule page de retour.",
  },
];
