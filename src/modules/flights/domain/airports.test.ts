import { describe, expect, it } from "vitest";
import { airportLabel, primaryAirport, searchAirports } from "./airports";

describe("suggestions d'aéroports", () => {
  it("ne propose que des aéroports qui correspondent à la saisie", () => {
    const codes = searchAirports("rom").map((a) => a.iata);
    expect(codes).toEqual(expect.arrayContaining(["ROM", "FCO"]));
    expect(codes).not.toContain("LON");
    expect(codes).not.toContain("NYC");
  });

  it("place la ville entière avant ses aéroports, et le code exact en premier", () => {
    expect(searchAirports("paris").map((a) => a.iata).slice(0, 3)).toEqual(["PAR", "CDG", "ORY"]);
    expect(searchAirports("lis")[0]?.iata).toBe("LIS");
  });

  it("ignore les accents et la casse", () => {
    expect(searchAirports("montreal")[0]?.iata).toBe("YUL");
    expect(searchAirports("ZÜRICH".toLowerCase()).length).toBeGreaterThan(0);
  });

  it("ne renvoie rien pour une saisie vide", () => {
    expect(searchAirports("   ")).toEqual([]);
  });

  it("formate un libellé et résout l'aéroport principal d'une ville", () => {
    expect(airportLabel("LIS")).toBe("Lisbonne (LIS)");
    expect(primaryAirport("PAR")).toBe("CDG");
  });
});
