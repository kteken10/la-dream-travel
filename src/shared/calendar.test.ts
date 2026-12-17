import { describe, expect, it } from "vitest";
import {
  addMonths,
  clampIso,
  formatDaySpoken,
  formatMonth,
  monthGrid,
  monthsBetween,
  nightsBetween,
  shiftMonth,
  weekdayIndex,
} from "./calendar";

describe("calendrier", () => {
  it("avance et recule de mois en changeant d'année", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2027-03", 14)).toBe("2028-05");
    expect(monthsBetween("2026-12", "2028-01")).toBe(13);
  });

  it("commence la semaine le lundi", () => {
    expect(weekdayIndex("2027-01-04")).toBe(0); // lundi
    expect(weekdayIndex("2027-01-03")).toBe(6); // dimanche
  });

  it("construit la grille d'un mois avec des cases vides autour", () => {
    // Janvier 2027 commence un vendredi et compte 31 jours.
    const grid = monthGrid("2027-01");
    expect(grid[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid.at(-1)?.at(-1)).toBe("2027-01-31");
  });

  it("gère février d'une année bissextile", () => {
    expect(monthGrid("2028-02").flat().filter(Boolean)).toHaveLength(29);
    expect(monthGrid("2027-02").flat().filter(Boolean)).toHaveLength(28);
  });

  it("compte les nuits, y compris au changement d'heure", () => {
    expect(nightsBetween("2027-03-27", "2027-04-03")).toBe(7);
    expect(nightsBetween("2027-10-30", "2027-11-01")).toBe(2);
  });

  it("décale d'un mois sans déborder sur le suivant", () => {
    expect(shiftMonth("2027-01-31", 1)).toBe("2027-02-28");
    expect(shiftMonth("2027-03-15", -1)).toBe("2027-02-15");
  });

  it("borne une date", () => {
    expect(clampIso("2026-01-01", "2026-12-17", "2027-11-12")).toBe("2026-12-17");
    expect(clampIso("2028-01-01", "2026-12-17", "2027-11-12")).toBe("2027-11-12");
  });

  it("formate en français", () => {
    expect(formatMonth("2027-01")).toBe("Janvier 2027");
    expect(formatDaySpoken("2027-01-07")).toBe("jeudi 7 janvier 2027");
  });
});
