import { describe, expect, it } from "vitest";
import { requestActions, validateRequestInput } from "./requests";

const manager = { userId: "m", orgRole: "manager" as const };
const collaborator = { userId: "c", orgRole: "collaborator" as const };

describe("actions possibles sur une demande", () => {
  it("un manager décide de la demande d'un autre, jamais de la sienne", () => {
    expect(requestActions(manager, { requesterId: "c", status: "pending_approval", bookingStatus: null }).decide).toBe(true);
    expect(requestActions(manager, { requesterId: "m", status: "pending_approval", bookingStatus: null }).decide).toBe(false);
  });

  it("un collaborateur ne décide ni ne paie", () => {
    const a = requestActions(collaborator, { requesterId: "x", status: "approved", bookingStatus: null });
    expect(a).toEqual({ decide: false, acceptPrice: false, cancel: false, pay: false });
  });

  it("l'auteur accepte un nouveau prix ou annule avant la décision", () => {
    expect(requestActions(collaborator, { requesterId: "c", status: "price_changed", bookingStatus: null })).toMatchObject({ acceptPrice: true, cancel: true });
    expect(requestActions(collaborator, { requesterId: "c", status: "approved", bookingStatus: null }).cancel).toBe(false);
  });

  it("un encadrant paie une demande approuvée tant que la réservation n'est pas réglée", () => {
    expect(requestActions(manager, { requesterId: "c", status: "approved", bookingStatus: "payment_failed" }).pay).toBe(true);
    expect(requestActions(manager, { requesterId: "c", status: "approved", bookingStatus: "paid" }).pay).toBe(false);
  });
});

describe("saisie d'une demande", () => {
  const base = { title: "ms" as const, givenName: "Léa", familyName: "Fontaine", bornOn: "1990-04-02", justification: "Salon professionnel" };

  it("accepte une saisie complète", () => {
    expect(validateRequestInput(base, "2027-01-12", "2027-01-15").ok).toBe(true);
  });

  it("exige un motif et un voyageur adulte au départ", () => {
    const r = validateRequestInput({ ...base, justification: "" }, "2027-01-12", "2027-01-15");
    expect(r.ok ? null : r.errors.justification).toMatch(/motif/);
    const child = validateRequestInput({ ...base, bornOn: "2020-01-01" }, "2027-01-12", "2027-01-15");
    expect(child.ok ? null : child.errors.bornOn).toMatch(/12 ans/);
  });
});
