import { describe, expect, it } from "vitest";

import { seatFacts, type SeatFacts, type SeatPeople } from "./seat-facts";
import { SIMILARITY_TRAITS, similarSeats } from "./similar-seats";

const people = (patch: Partial<SeatPeople> = {}): SeatPeople => ({ adultCitizens: 500_000, renters: 40, rentBurdened: 50, under30: 20, college: 40, poverty: 12, transit: 5, black: 10, hispanic: 20, asian: 5, white: 60, medianIncome: 70_000, ...patch });
const seat = (id: string, margin: number | null, patch: Partial<SeatFacts> = {}): SeatFacts => ({
  id, label: id, stateCode: "NY", chamber: "house", holder: id, party: "Democratic", nextElection: 2028, score: null, rank: null, unscoredReason: null, general: null, generalReason: null, primary: null, primaryReason: null,
  president: margin === null ? null : { margin, quality: "published", harrisVotes: null, trumpVotes: null }, presidentReason: null, people: people(), peopleReason: null, ...patch,
});
const labels = (rows: readonly SeatFacts[]): string[] => rows.map((row) => row.label);

describe("similarSeats on hand-made seats", () => {
  // Only the presidential vote differs, so nearness is the gap in margin.
  const target = seat("A", 0), near = seat("B", 1), middle = seat("C", 5), far = seat("D", 20);
  const everyone = [far, target, middle, near];

  it("lists the nearest first and never the seat itself", () => {
    expect(labels(similarSeats(target, everyone))).toEqual(["B", "C", "D"]);
    expect(labels(similarSeats(far, everyone))).toEqual(["C", "B", "A"]);
  });

  it("stops at the count asked for", () => {
    expect(labels(similarSeats(target, everyone, 2))).toEqual(["B", "C"]);
    expect(labels(similarSeats(target, everyone, 1))).toEqual(["B"]);
    expect(similarSeats(target, everyone, 10)).toHaveLength(3);
  });

  it("takes only seats of the same office", () => {
    const other = [...everyone, seat("S", 0.5, { chamber: "senate" }), seat("H", 0.5, { chamber: "state_house" })];
    expect(labels(similarSeats(target, other))).toEqual(["B", "C", "D"]);
    expect(labels(similarSeats(seat("S", 0.5, { chamber: "senate" }), other))).toEqual([]);
  });

  it("takes only districts within three times the size", () => {
    const sized = [target, seat("small", 0.5, { people: people({ adultCitizens: 200_000 }) }), seat("tiny", 0.5, { people: people({ adultCitizens: 100_000 }) }), seat("big", 0.5, { people: people({ adultCitizens: 1_500_000 }) }), seat("huge", 0.5, { people: people({ adultCitizens: 1_500_001 }) })];
    expect(labels(similarSeats(target, sized))).toEqual(["big", "small"]);
  });

  it("leaves out a seat with a figure missing, and says nothing for a seat that lacks one", () => {
    const gaps = [...everyone, seat("no-vote", 0.1), seat("no-renters", 0.2, { people: people({ renters: null }) }), seat("no-people", 0.3, { people: null })];
    gaps[4] = { ...gaps[4]!, president: null };
    expect(labels(similarSeats(target, gaps))).toEqual(["B", "C", "D"]);
    expect(similarSeats(gaps[4]!, gaps)).toEqual([]);
    expect(similarSeats(gaps[5]!, gaps)).toEqual([]);
    expect(similarSeats(seat("not-listed", 0), everyone)).toEqual([]);
  });

  it("counts a district once, though several seats elect from it", () => {
    const twins = [target, seat("B-1", 1, { label: "Twin" }), seat("B-2", 1, { label: "Twin" }), middle];
    expect(labels(similarSeats(target, twins))).toEqual(["Twin", "C"]);
  });

  it("skips a seat identical to this one in every figure", () => {
    expect(labels(similarSeats(target, [target, seat("copy", 0), near]))).toEqual(["B"]);
  });

  it("weighs the presidential vote twice as much as another trait", () => {
    // Both differ from A by the same number of standard deviations, so with equal weights the tie would go to B by name.
    const rows = [seat("A", 0), seat("B", 10), seat("C", 0, { people: people({ renters: 50 }) })];
    expect(labels(similarSeats(rows[0]!, rows))).toEqual(["C", "B"]);
  });

  it("has names for its traits", () => {
    expect(SIMILARITY_TRAITS).toContain("presidential vote");
    expect(SIMILARITY_TRAITS).toHaveLength(9);
  });
});

describe("similarSeats on the seats Left Field covers", () => {
  const seats = seatFacts(), houses = seats.filter((row) => row.chamber === "house");

  it("never returns the seat itself, a seat of another office or the same district twice", () => {
    for (const row of [...houses, ...seats.filter((other) => other.chamber !== "house").slice(0, 200)]) {
      const found = similarSeats(row, seats);
      expect(found.map((other) => other.id), row.id).not.toContain(row.id);
      expect(found.every((other) => other.chamber === row.chamber), row.id).toBe(true);
      expect(new Set(found.map((other) => other.label)).size, row.id).toBe(found.length);
    }
  });

  it("gives six for a House seat, ten when asked", () => {
    const ocasioCortez = seats.find((row) => row.id === "seat_house_ny_14_current")!;
    expect(similarSeats(ocasioCortez, seats)).toHaveLength(6);
    expect(similarSeats(ocasioCortez, seats, 10)).toHaveLength(10);
    expect(similarSeats(ocasioCortez, seats, 3)).toEqual(similarSeats(ocasioCortez, seats, 10).slice(0, 3));
  });

  it("gives nothing for a seat that has no figure for the presidential vote or its people", () => {
    const gap = seats.find((row) => row.president === null || row.people === null)!;
    expect(similarSeats(gap, seats)).toEqual([]);
  });
});
