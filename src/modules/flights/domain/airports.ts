/**
 * Aéroports proposés à la saisie : grands aéroports et villes multi-aéroports.
 * Liste statique : suggestions instantanées, sans appel réseau. Coordonnées pour estimer les durées (démo).
 */
export type Airport = {
  iata: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  /** Code ville regroupant plusieurs aéroports (PAR, LON, NYC…). */
  isCity?: boolean;
};

type Row = [iata: string, name: string, city: string, country: string, lat: number, lon: number, isCity?: 1];

const rows: Row[] = [
  ["PAR", "Tous les aéroports", "Paris", "France", 48.86, 2.35, 1],
  ["CDG", "Paris-Charles de Gaulle", "Paris", "France", 49.01, 2.55],
  ["ORY", "Paris-Orly", "Paris", "France", 48.72, 2.38],
  ["NCE", "Nice Côte d'Azur", "Nice", "France", 43.66, 7.21],
  ["LYS", "Lyon Saint-Exupéry", "Lyon", "France", 45.73, 5.08],
  ["MRS", "Marseille Provence", "Marseille", "France", 43.44, 5.22],
  ["TLS", "Toulouse-Blagnac", "Toulouse", "France", 43.63, 1.37],
  ["BOD", "Bordeaux-Mérignac", "Bordeaux", "France", 44.83, -0.72],
  ["NTE", "Nantes Atlantique", "Nantes", "France", 47.16, -1.61],
  ["BSL", "Bâle-Mulhouse", "Bâle-Mulhouse", "France", 47.59, 7.53],
  ["MPL", "Montpellier Méditerranée", "Montpellier", "France", 43.58, 3.96],
  ["AJA", "Ajaccio Napoléon Bonaparte", "Ajaccio", "France", 41.92, 8.8],
  ["PTP", "Pointe-à-Pitre Le Raizet", "Pointe-à-Pitre", "Guadeloupe", 16.27, -61.53],
  ["FDF", "Martinique Aimé Césaire", "Fort-de-France", "Martinique", 14.59, -61.0],
  ["RUN", "La Réunion Roland Garros", "Saint-Denis", "La Réunion", -20.89, 55.51],
  ["LON", "Tous les aéroports", "Londres", "Royaume-Uni", 51.51, -0.13, 1],
  ["LHR", "Londres Heathrow", "Londres", "Royaume-Uni", 51.47, -0.45],
  ["LGW", "Londres Gatwick", "Londres", "Royaume-Uni", 51.15, -0.19],
  ["MAN", "Manchester", "Manchester", "Royaume-Uni", 53.36, -2.27],
  ["EDI", "Édimbourg", "Édimbourg", "Royaume-Uni", 55.95, -3.37],
  ["DUB", "Dublin", "Dublin", "Irlande", 53.42, -6.27],
  ["AMS", "Amsterdam Schiphol", "Amsterdam", "Pays-Bas", 52.31, 4.76],
  ["BRU", "Bruxelles", "Bruxelles", "Belgique", 50.9, 4.48],
  ["GVA", "Genève", "Genève", "Suisse", 46.24, 6.11],
  ["ZRH", "Zurich", "Zurich", "Suisse", 47.46, 8.55],
  ["FRA", "Francfort", "Francfort", "Allemagne", 50.04, 8.56],
  ["MUC", "Munich", "Munich", "Allemagne", 48.35, 11.79],
  ["BER", "Berlin Brandebourg", "Berlin", "Allemagne", 52.37, 13.5],
  ["CPH", "Copenhague", "Copenhague", "Danemark", 55.62, 12.66],
  ["ARN", "Stockholm Arlanda", "Stockholm", "Suède", 59.65, 17.92],
  ["OSL", "Oslo Gardermoen", "Oslo", "Norvège", 60.19, 11.1],
  ["HEL", "Helsinki-Vantaa", "Helsinki", "Finlande", 60.32, 24.96],
  ["VIE", "Vienne", "Vienne", "Autriche", 48.11, 16.57],
  ["PRG", "Prague Václav Havel", "Prague", "Tchéquie", 50.1, 14.26],
  ["WAW", "Varsovie Chopin", "Varsovie", "Pologne", 52.17, 20.97],
  ["BUD", "Budapest", "Budapest", "Hongrie", 47.44, 19.26],
  ["LIS", "Lisbonne Humberto Delgado", "Lisbonne", "Portugal", 38.77, -9.13],
  ["OPO", "Porto", "Porto", "Portugal", 41.24, -8.68],
  ["FAO", "Faro", "Faro", "Portugal", 37.01, -7.97],
  ["MAD", "Madrid-Barajas", "Madrid", "Espagne", 40.49, -3.57],
  ["BCN", "Barcelone-El Prat", "Barcelone", "Espagne", 41.3, 2.08],
  ["PMI", "Palma de Majorque", "Palma", "Espagne", 39.55, 2.74],
  ["AGP", "Malaga", "Malaga", "Espagne", 36.67, -4.5],
  ["SVQ", "Séville", "Séville", "Espagne", 37.42, -5.9],
  ["TFS", "Tenerife Sud", "Tenerife", "Espagne", 28.04, -16.57],
  ["ROM", "Tous les aéroports", "Rome", "Italie", 41.9, 12.5, 1],
  ["FCO", "Rome Fiumicino", "Rome", "Italie", 41.8, 12.25],
  ["MXP", "Milan Malpensa", "Milan", "Italie", 45.63, 8.72],
  ["VCE", "Venise Marco Polo", "Venise", "Italie", 45.51, 12.35],
  ["NAP", "Naples", "Naples", "Italie", 40.88, 14.29],
  ["FLR", "Florence", "Florence", "Italie", 43.81, 11.2],
  ["CTA", "Catane", "Catane", "Italie", 37.47, 15.07],
  ["ATH", "Athènes", "Athènes", "Grèce", 37.94, 23.94],
  ["JTR", "Santorin", "Santorin", "Grèce", 36.4, 25.48],
  ["IST", "Istanbul", "Istanbul", "Turquie", 41.26, 28.74],
  ["DBV", "Dubrovnik", "Dubrovnik", "Croatie", 42.56, 18.27],
  ["KEF", "Reykjavik Keflavik", "Reykjavik", "Islande", 63.99, -22.62],
  ["RAK", "Marrakech Ménara", "Marrakech", "Maroc", 31.61, -8.04],
  ["CMN", "Casablanca Mohammed V", "Casablanca", "Maroc", 33.37, -7.59],
  ["TUN", "Tunis-Carthage", "Tunis", "Tunisie", 36.85, 10.23],
  ["ALG", "Alger Houari Boumediene", "Alger", "Algérie", 36.69, 3.22],
  ["DSS", "Dakar Blaise Diagne", "Dakar", "Sénégal", 14.67, -17.07],
  ["ABJ", "Abidjan Félix Houphouët-Boigny", "Abidjan", "Côte d'Ivoire", 5.26, -3.93],
  ["CAI", "Le Caire", "Le Caire", "Égypte", 30.12, 31.41],
  ["JNB", "Johannesburg O. R. Tambo", "Johannesburg", "Afrique du Sud", -26.14, 28.25],
  ["CPT", "Le Cap", "Le Cap", "Afrique du Sud", -33.97, 18.6],
  ["MPM", "Maputo", "Maputo", "Mozambique", -25.92, 32.57],
  ["ZNZ", "Zanzibar Abeid Amani Karume", "Zanzibar", "Tanzanie", -6.22, 39.22],
  ["JRO", "Kilimandjaro", "Kilimandjaro", "Tanzanie", -3.43, 37.07],
  ["NBO", "Nairobi Jomo Kenyatta", "Nairobi", "Kenya", -1.32, 36.93],
  ["MRU", "Maurice", "Port-Louis", "Maurice", -20.43, 57.68],
  ["DXB", "Dubaï", "Dubaï", "Émirats arabes unis", 25.25, 55.36],
  ["DOH", "Doha Hamad", "Doha", "Qatar", 25.27, 51.61],
  ["TLV", "Tel Aviv Ben Gourion", "Tel Aviv", "Israël", 32.01, 34.89],
  ["DEL", "Delhi Indira Gandhi", "Delhi", "Inde", 28.56, 77.1],
  ["BOM", "Bombay", "Bombay", "Inde", 19.09, 72.87],
  ["BKK", "Bangkok Suvarnabhumi", "Bangkok", "Thaïlande", 13.69, 100.75],
  ["SIN", "Singapour Changi", "Singapour", "Singapour", 1.36, 103.99],
  ["HKG", "Hong Kong", "Hong Kong", "Chine", 22.31, 113.91],
  ["PEK", "Pékin Capitale", "Pékin", "Chine", 40.08, 116.6],
  ["TYO", "Tous les aéroports", "Tokyo", "Japon", 35.68, 139.69, 1],
  ["HND", "Tokyo Haneda", "Tokyo", "Japon", 35.55, 139.78],
  ["NRT", "Tokyo Narita", "Tokyo", "Japon", 35.77, 140.39],
  ["ICN", "Séoul Incheon", "Séoul", "Corée du Sud", 37.46, 126.44],
  ["SYD", "Sydney", "Sydney", "Australie", -33.95, 151.18],
  ["NYC", "Tous les aéroports", "New York", "États-Unis", 40.71, -74.0, 1],
  ["JFK", "New York John F. Kennedy", "New York", "États-Unis", 40.64, -73.78],
  ["EWR", "Newark Liberty", "New York", "États-Unis", 40.69, -74.17],
  ["LAX", "Los Angeles", "Los Angeles", "États-Unis", 33.94, -118.41],
  ["SFO", "San Francisco", "San Francisco", "États-Unis", 37.62, -122.38],
  ["MIA", "Miami", "Miami", "États-Unis", 25.8, -80.29],
  ["ORD", "Chicago O'Hare", "Chicago", "États-Unis", 41.98, -87.9],
  ["BOS", "Boston Logan", "Boston", "États-Unis", 42.36, -71.01],
  ["IAD", "Washington Dulles", "Washington", "États-Unis", 38.95, -77.46],
  ["LAS", "Las Vegas Harry Reid", "Las Vegas", "États-Unis", 36.08, -115.15],
  ["YUL", "Montréal-Trudeau", "Montréal", "Canada", 45.47, -73.74],
  ["YYZ", "Toronto Pearson", "Toronto", "Canada", 43.68, -79.63],
  ["CUN", "Cancún", "Cancún", "Mexique", 21.04, -86.88],
  ["MEX", "Mexico Benito Juárez", "Mexico", "Mexique", 19.44, -99.07],
  ["GRU", "São Paulo Guarulhos", "São Paulo", "Brésil", -23.43, -46.47],
  ["GIG", "Rio de Janeiro Galeão", "Rio de Janeiro", "Brésil", -22.81, -43.25],
  ["EZE", "Buenos Aires Ezeiza", "Buenos Aires", "Argentine", -34.82, -58.54],
  ["PUJ", "Punta Cana", "Punta Cana", "République dominicaine", 18.57, -68.36],
];

export const airports: Airport[] = rows.map(([iata, name, city, country, lat, lon, isCity]) => ({
  iata,
  name,
  city,
  country,
  lat,
  lon,
  ...(isCity ? { isCity: true } : {}),
}));

const byCode = new Map(airports.map((a) => [a.iata, a]));

export function findAirport(iata: string): Airport | undefined {
  return byCode.get(iata.toUpperCase());
}

/** Libellé court : « Lisbonne (LIS) ». */
export function airportLabel(iata: string): string {
  const a = findAirport(iata);
  return a ? `${a.city} (${a.iata})` : iata;
}

/** Aéroport principal d'un code ville (PAR → CDG) ; un code d'aéroport est renvoyé tel quel. */
export function primaryAirport(iata: string): string {
  const a = findAirport(iata);
  if (!a?.isCity) return iata.toUpperCase();
  return airports.find((x) => !x.isCity && x.city === a.city)?.iata ?? a.iata;
}

export const cityName = (iata: string) => findAirport(iata)?.city ?? iata;

function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Suggestions : code IATA exact d'abord, puis début de ville, puis correspondance dans le nom ou le pays. */
export function searchAirports(input: string, limit = 8): Airport[] {
  const q = normalize(input.trim());
  if (!q) return [];
  const scored = airports
    .map((a) => {
      const code = a.iata.toLowerCase();
      const city = normalize(a.city);
      let score = -1;
      if (code === q) score = 100;
      else if (city.startsWith(q)) score = 80;
      else if (code.startsWith(q)) score = 60;
      else if (normalize(a.name).includes(q)) score = 40;
      else if (normalize(a.country).startsWith(q)) score = 20;
      // Le bonus « toute la ville » ne s'applique qu'à un aéroport qui correspond déjà à la saisie.
      return { a, score: score >= 0 && a.isCity ? score + 5 : score };
    })
    .filter((s) => s.score >= 0)
    .sort((x, y) => y.score - x.score || x.a.city.localeCompare(y.a.city, "fr"));
  return scored.slice(0, limit).map((s) => s.a);
}

/** Distance orthodromique en kilomètres. */
export function distanceKm(from: string, to: string): number {
  const a = findAirport(from);
  const b = findAirport(to);
  if (!a || !b) return 1500;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
