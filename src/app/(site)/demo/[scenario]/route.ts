import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { demoScenarios, roundTrip, searchHref } from "@/content/demo-scenarios";
import { todayIso } from "@/shared/format";

/** /demo/<slug> : lance la recherche du scénario avec des dates calculées aujourd'hui. */
export async function GET(_request: Request, { params }: RouteContext<"/demo/[scenario]">) {
  const { scenario } = await params;
  const found = demoScenarios.find((s) => s.slug === scenario);
  if (!found) notFound();
  await io();
  redirect(searchHref(roundTrip(found.destination, todayIso()), found.airline));
}
