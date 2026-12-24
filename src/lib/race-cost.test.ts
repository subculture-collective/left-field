import { describe, expect, it } from "vitest";

import { costNorms } from "./legislative-costs";
import { openSeatFor } from "./open-seats";
import { memberRuns, votePriceFor } from "./race-cost";
import { seatFacts } from "./seat-facts";
import { costOf, roughly } from "./vote-price";

const find = (test: (seat: ReturnType<typeof seatFacts>[number]) => boolean) => seatFacts().find(test)!;

describe("what a vote has cost", () => {
  it("gives a range for a House seat a Democrat holds, running or leaving, and none for a Republican one", () => {
    const held = votePriceFor(find((seat) => seat.chamber === "house" && memberRuns(seat)))!;
    expect(held.campaigns).toBeGreaterThan(25);
    expect(held.low).toBeGreaterThan(8); expect(held.low).toBeLessThan(held.middle); expect(held.middle).toBeLessThan(held.high); expect(held.high).toBeLessThan(120);
    const open = votePriceFor(find((seat) => seat.chamber === "house" && seat.party === "Democratic" && Boolean(openSeatFor(seat.id))))!;
    expect(open.who).toContain("open House primaries"); expect(open.campaigns).toBeGreaterThan(45); expect(open.low).toBeLessThan(open.middle); expect(open.middle).toBeLessThan(open.high); expect(open.high).toBeLessThan(120);
    expect(votePriceFor(find((seat) => seat.chamber === "house" && seat.party === "Republican"))).toBeNull();
    expect(votePriceFor(find((seat) => seat.chamber === "senate"))).toBeNull();
  });
  it("uses Massachusetts winners for a legislative seat, with the middle its own page shows", () => {
    for (const chamber of ["state_house", "state_senate"] as const) {
      const seat = find((one) => one.chamber === chamber && memberRuns(one)), price = votePriceFor(seat)!, norm = costNorms().find((one) => one.chamber === chamber && one.held)!;
      expect(price.campaigns).toBe(norm.primaries); expect(Math.abs(price.middle - norm.perVote) / norm.perVote).toBeLessThan(0.15); expect(price.who).toContain("Massachusetts");
    }
  });
  it("keeps two figures", () => {
    expect([roughly(1_237_400), roughly(98_499), roughly(705), roughly(7), roughly(0)]).toEqual([1_200_000, 98_000, 710, 7, 0]);
    expect(costOf(40_000, { low: 16.8, high: 43.2 })).toEqual([670_000, 1_700_000]);
  });
});
