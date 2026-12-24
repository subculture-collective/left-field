import { describe, expect, it } from "vitest";

import { nextHolder } from "./next-holder";
import { seatFacts, type SeatFacts } from "./seat-facts";
import { marginBands, officesOf, STATE_CODES, stateOverview, summariseOffice } from "./state-overview";

const base = seatFacts().find(({ chamber, stateCode }) => chamber === "state_house" && stateCode === "NY")!;
const seat = (over: Partial<SeatFacts>): SeatFacts => ({ ...base, ...over });
const primary = (over: Partial<NonNullable<SeatFacts["primary"]>>): SeatFacts["primary"] => ({ ...seatFacts().find((row) => row.primary?.kind === "party_primary" && row.primary.contested)!.primary!, kind: "party_primary", contested: true, places: 1, won: true, share: 55, totalVotes: 1000, ...over });

describe("a state's offices", () => {
  it("counts holders, their primaries and the votes a typical one takes", () => {
    const seats = [100, 200, 300, 400, 501].map((totalVotes, index) => seat({ party: "Democratic", primary: primary({ totalVotes, share: 50 + index * 5 }) }));
    const office = summariseOffice("state_house", [...seats, seat({ party: "Democratic", primary: null }), seat({ party: "Republican", primary: primary({ totalVotes: 9000 }), president: { ...base.president!, margin: 3 } }), seat({ party: "Other", primary: null })]);
    expect(office).toMatchObject({ seats: 8, democratic: 6, republican: 1, other: 1, primaries: 5, opposed: 5, under60: 2, crossed: 1, contests: 5, votesToWin: 151 });
  });
  it("calls no primary typical when fewer than five are retained", () => {
    expect(summariseOffice("state_house", [seat({ party: "Democratic", primary: primary({}) })])).toMatchObject({ contests: 1, votesToWin: null });
  });
  it("gives no party share where every party shares the primary ballot", () => {
    const california = officesOf("CA").find(({ chamber }) => chamber === "house")!;
    expect(california.primaries).toBeGreaterThan(30);
    expect(california).toMatchObject({ under60: null, votesToWin: null });
    expect(officesOf("NY").find(({ chamber }) => chamber === "house")!.under60).toBeGreaterThan(0);
  });
});

describe("a legislature by its districts' vote for president", () => {
  const at = (margin: number, party: SeatFacts["party"] = "Democratic") => seat({ party, president: { ...base.president!, margin } });
  it("puts each seat in one ten-point band and keeps the rest at the ends", () => {
    const { bands, placed, missing } = marginBands([at(-88, "Republican"), at(-10), at(-0.1), at(0), at(9.9, "Republican"), at(10, "Other"), at(97), seat({ president: null })]);
    const of = (from: number) => bands.find((band) => band.from === from)!;
    expect({ placed, missing, bands: bands.length }).toEqual({ placed: 7, missing: 1, bands: 12 });
    expect(of(-60)).toMatchObject({ to: -50, republican: 1 });
    expect(of(-10)).toMatchObject({ democratic: 2 });
    expect(of(0)).toMatchObject({ democratic: 1, republican: 1 });
    expect(of(10)).toMatchObject({ other: 1 });
    expect(of(50)).toMatchObject({ to: 60, democratic: 1 });
  });
});

describe("a state's page", () => {
  it("covers every seat once across the fifty states and DC", () => {
    expect(STATE_CODES).toHaveLength(51);
    const states = STATE_CODES.map((code) => stateOverview(code)!);
    expect(states.reduce((sum, { seats }) => sum + seats.length, 0)).toBe(seatFacts().length);
    for (const { seats, offices, legislature } of states) {
      expect(offices.reduce((sum, office) => sum + office.seats, 0)).toBe(seats.length);
      expect(legislature.placed + legislature.missing).toBe(seats.filter(({ chamber }) => chamber.startsWith("state_")).length);
    }
  });
  it("lists the best-ranked seats first and none from the lower half of the country", () => {
    const { leads } = stateOverview("NY")!, ranked = seatFacts().filter(({ rank }) => rank !== null).length;
    expect(leads).toHaveLength(10);
    expect(leads.map(({ rank }) => rank!)).toEqual(leads.map(({ rank }) => rank!).sort((left, right) => left - right));
    for (const code of STATE_CODES) for (const seat of stateOverview(code)!.leads) { expect(seat.rank!).toBeLessThanOrEqual(ranked / 2); expect(nextHolder(seat).isNew, seat.label).toBe(false); }
  });
  it("knows only real states", () => {
    for (const code of ["ZZ", "ny", "", "constructor", "PR"]) expect(stateOverview(code), code).toBeNull();
  });
});
