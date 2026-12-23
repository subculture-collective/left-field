import { describe, expect, it } from "vitest";

import { comingElectionYear, contestedClause, electionHeld, nextRegularElectionYear } from "./election-years";
import { getDefaultPriorityRepository } from "./priority-index-store";

const now = new Date("2026-12-22T00:00:00Z");

describe("election years", () => {
  it("holds a year once its November general election has passed", () => {
    expect(electionHeld(2026, new Date("2026-11-03T12:00:00Z"))).toBe(false);
    expect(electionHeld(2026, new Date("2026-11-04T12:00:00Z"))).toBe(true);
    expect(electionHeld(2027, now)).toBe(false);
    // 1 November 2027 is a Monday, so the election is on the 2nd.
    expect(electionHeld(2027, new Date("2027-11-03T12:00:00Z"))).toBe(true);
  });

  it("rolls only the House forward from a held year", () => {
    expect(comingElectionYear({ chamber: "house", nextElectionYear: 2026 }, now)).toBe(2028);
    expect(comingElectionYear({ chamber: "senate", nextElectionYear: 2026 }, now)).toBeNull();
    expect(comingElectionYear({ chamber: "state_house", nextElectionYear: 2027 }, now)).toBe(2027);
  });

  it("never calls a held election the next one in a generated summary", () => {
    expect(contestedClause("seat", 2026, false, now)).toBe("the seat was on the 2026 ballot");
    expect(contestedClause("seat", 2028, true, now)).toBe("the seat is next regularly contested in 2028");
    const stale = getDefaultPriorityRepository().getBriefs().filter((row) => /next (regularly )?contested in 2026/.test(`${row.personSummary} ${row.districtSummary} ${row.scoreSummary}`));
    expect(stale.map((row) => row.seatCycleId)).toEqual([]);
  });

  describe("nextRegularElectionYear", () => {
    const next = (chamber: Parameters<typeof nextRegularElectionYear>[0]["chamber"], nextElectionYear: number, stateCode: string) =>
      nextRegularElectionYear({ chamber, nextElectionYear, stateCode }, now);

    it("gives the year itself while that election is still to come", () => {
      expect(next("senate", 2028, "AZ")).toBe(2028);
      expect(next("governor", 2027, "KY")).toBe(2027);
      expect(next("house", 2028, "NY")).toBe(2028);
    });

    it("rolls the House on by two years from a held year", () => {
      expect(next("house", 2026, "NY")).toBe(2028);
      expect(next("house", 2022, "NY")).toBe(2028);
    });

    it("adds a six-year Senate term to a held year", () => {
      expect(next("senate", 2026, "TX")).toBe(2032);
      expect(next("senate", 2024, "TX")).toBe(2030);
    });

    it("gives Florida and Ohio 2028 for their 2026 Senate races, which filled the rest of a term", () => {
      expect(next("senate", 2026, "FL")).toBe(2028);
      expect(next("senate", 2026, "OH")).toBe(2028);
      expect(next("senate", 2024, "FL")).toBe(2030);
    });

    it("adds a four-year governor's term, or two years in New Hampshire and Vermont", () => {
      expect(next("governor", 2026, "TX")).toBe(2030);
      expect(next("governor", 2026, "NH")).toBe(2028);
      expect(next("governor", 2026, "VT")).toBe(2028);
    });

    it("has no answer for a state chamber's held year", () => {
      expect(next("state_house", 2026, "NY")).toBeNull();
      expect(next("state_senate", 2026, "NY")).toBeNull();
    });
  });
});
