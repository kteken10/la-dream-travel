import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { ResultsSkeleton } from "@/components/results/results-skeleton";
import { ResultsView } from "@/components/results/results-view";
import { SearchSummary } from "@/components/results/search-summary";
import { SearchForm } from "@/components/search/search-form";
import { Alert, Container, PageHeader } from "@/components/ui/surfaces";
import type { SearchQuery } from "@/modules/flights/domain/types";
import { runSearch } from "@/modules/search";
import { parseSearchParams, searchQueryToParams, toSearchQuery } from "@/modules/search/domain/query";
import { airlineParam, AIRLINE_PARAM } from "@/content/demo-scenarios";
import { destinationImage } from "@/content/images";
import { todayIso } from "@/shared/format";

export const metadata: Metadata = { title: "Résultats de recherche" };

export default function FlightsPage({ searchParams }: PageProps<"/vols">) {
  return (
    <Suspense fallback={<FlightsPageFallback />}>
      <FlightsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function FlightsContent({ searchParams }: { searchParams: PageProps<"/vols">["searchParams"] }) {
  const params = await searchParams;
  await io(); // la validation et la date du jour dépendent de l'heure de la requête
  const parsed = parseSearchParams(params);
  const today = todayIso();

  if (!parsed.success) {
    return (
      <Container className="flex flex-col gap-6 py-10">
        <PageHeader title="Précisez votre recherche" />
        <Alert tone="warning" title="Certains critères manquent ou ne sont pas valides">
          {firstIssuePerField(parsed.error.issues).join(" · ")}
        </Alert>
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
          <SearchForm today={today} />
        </div>
      </Container>
    );
  }

  const query = toSearchQuery(parsed.data);
  const airline = airlineParam(params[AIRLINE_PARAM]);
  return (
    <>
      <SearchSummary query={query} today={today} image={destinationImage(query.destination)} />
      <Container className="py-6 sm:py-8">
        {/* La clé relance l'attente (squelette) à chaque nouvelle recherche. */}
        <Suspense key={searchQueryToParams(query).toString()} fallback={<ResultsSkeleton />}>
          <SearchResults query={query} airline={airline} />
        </Suspense>
      </Container>
    </>
  );
}

async function SearchResults({ query, airline }: { query: SearchQuery; airline: string | null }) {
  const result = await runSearch(query).catch((error: unknown) => {
    const ref = crypto.randomUUID().slice(0, 8);
    console.error(`[recherche ${ref}]`, error);
    return { failedRef: ref } as const;
  });
  if ("failedRef" in result) {
    return (
      <Alert tone="danger" title="La recherche n'a pas pu aboutir">
        Un incident technique nous empêche d&apos;afficher les vols. Réessayez dans un instant. Référence : {result.failedRef}.
      </Alert>
    );
  }
  return <ResultsView result={result} initialAirline={airline} />;
}

/** Un seul message par critère : « aéroport manquant » rend inutile « aéroport inconnu ». */
function firstIssuePerField(issues: { path: PropertyKey[]; message: string }[]): string[] {
  const seen = new Map<string, string>();
  for (const issue of issues) {
    const field = String(issue.path[0] ?? "");
    if (!seen.has(field)) seen.set(field, issue.message);
  }
  return [...new Set(seen.values())];
}

function FlightsPageFallback() {
  return (
    <>
      <div className="h-[228px] bg-accent sm:h-[244px]" aria-hidden />
      <Container className="py-6 sm:py-8">
        <ResultsSkeleton />
      </Container>
    </>
  );
}

