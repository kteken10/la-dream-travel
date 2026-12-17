import type { MetadataRoute } from "next";

/** Prototype de test technique : aucune page n'est à indexer. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
