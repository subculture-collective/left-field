import { describe, expect, it } from "vitest";

import { planSeat, primaryTurnoutNorm, targetShares } from "./planning-norms";
import { seatFactsFor } from "./seat-facts";

const planned = (id: string) => planSeat(seatFactsFor(id)!);

describe("targetShares", () => {
  const rows = targetShares();
  const row = (advance: number, candidates: number) => rows.find((entry) => entry.advance === advance && entry.candidates === candidates)!;

  it("has a row for every field of two to six in a one-nominee primary, and three to six where two go on", () => {
    expect(rows.filter((entry) => entry.advance === 1).map((entry) => entry.candidates)).toEqual([2, 3, 4, 5, 6]);
    expect(rows.filter((entry) => entry.advance === 2).map((entry) => entry.candidates)).toEqual([3, 4, 5, 6]);
    expect(rows.every((entry) => entry.advance === 1 || entry.advance === 2)).toBe(true);
  });

  it("falls as more candidates run, from two candidates up to five", () => {
    const shares = [2, 3, 4, 5].map((candidates) => row(1, candidates).share);
    expect(shares).toEqual([...shares].sort((left, right) => right - left));
    expect(new Set(shares).size).toBe(shares.length);
  });

  it("puts the two-candidate share below half and every share under what nobody else can beat", () => {
    expect(row(1, 2).share).toBeLessThan(50);
    for (const entry of rows) {
      expect(entry.share, `${entry.advance}|${entry.candidates}`).toBeGreaterThan(0);
      expect(entry.share, `${entry.advance}|${entry.candidates}`).toBeLessThanOrEqual(100 / (entry.advance + 1));
    }
  });

  it("is built from enough contests in every row to mean something", () => {
    for (const entry of rows) expect(entry.contests, `${entry.advance}|${entry.candidates}`).toBeGreaterThanOrEqual(5);
    expect(row(1, 2).contests).toBeGreaterThan(row(1, 6).contests);
  });

  it("reports the median share of the last candidate to go on", () => {
    expect(row(1, 2).medianLast).toBeGreaterThan(50);
    for (const entry of rows) expect(entry.medianLast).toBeLessThan(100);
    expect(row(1, 6).medianLast).toBeLessThan(row(1, 2).medianLast);
  });

  it("is measured once", () => {
    expect(targetShares()).toBe(rows);
  });
});

describe("primaryTurnoutNorm", () => {
  it("compares a contested Democratic primary with the seat's Democratic votes, from the state's own contests", () => {
    const norm = primaryTurnoutNorm(seatFactsFor("seat_house_ny_14_current")!)!;
    expect(norm).toMatchObject({ contests: 8, where: "NY U.S. House seats", base: "the Democratic votes for the seat in 2026" });
    expect(norm.low).toBeLessThanOrEqual(norm.ratio);
    expect(norm.ratio).toBeLessThanOrEqual(norm.high);
  });
});

describe("planSeat", () => {
  it("plans a Democratic House seat as a one-nominee primary", () => {
    const plan = planned("seat_house_ny_14_current");
    expect(plan).toMatchObject({ id: "seat_house_ny_14_current", label: "NY-14", office: "U.S. House", party: "Democratic", nextElection: 2028, race: "primary", advance: 1, runoffShare: null });
    // The seat's last contested primary leads, with a typical one from its state's contests beside it.
    expect(plan.turnout.primary.map((row) => row.label)).toEqual(["Last Democratic primary, 2026", "A typical contested primary here"]);
    expect(plan.turnout.primary[0]).toMatchObject({ value: 35_767, source: "35,767 votes." });
    expect(plan.turnout.primary[1]!.source).toContain("the median of 8 contested Democratic primaries for NY U.S. House seats");
    // 2028 is a presidential year, so the count from the last one comes before the newer, smaller one.
    expect(plan.turnout.general).toEqual([{ value: 192_551, label: "2024 general election, a presidential year", source: "192,551 votes." }, { value: 143_212, label: "Last general election, 2026", source: "143,212 votes." }]);
  });

  it("starts the general election from the lower of Harris's share and the Democrat's own", () => {
    expect(planned("seat_house_ny_14_current").generalBase).toEqual({ value: 65.9, label: "Harris’s share in 2024", source: "Harris took 65.9% of the votes for her or Trump." });
    expect(planned("seat_governor_la_current").generalBase).toMatchObject({ label: "The Democrat’s share in 2023", value: 28.5 });
  });

  it("plans an all-party primary that sends two on", () => {
    const plan = planned("seat_house_ca_12_current");
    expect(plan).toMatchObject({ race: "primary", advance: 2, runoffShare: null });
    // An all-party primary has no Democratic-only norm to set beside it.
    expect(plan.turnout.primary).toEqual([{ value: 181_562, label: "Last primary, 2026", source: "181,562 votes, with no more candidates than places." }]);
    expect(plan.turnout.general[0]).toMatchObject({ value: 283_025, label: "2024 general election, a presidential year" });
    expect(plan.turnout.general[0]!.source).toContain("California has redrawn its U.S. House districts since");
    expect(plan.turnout.general[1]).toEqual({ value: 257_852, label: "Last general election, 2026", source: "257,852 votes." });
  });

  it("carries a state's runoff line as a percent", () => {
    expect(planned("seat_house_ga_05_current").runoffShare).toBe(50);
    expect(planned("seat_house_nc_04_current").runoffShare).toBe(30);
    expect(planned("seat_house_ny_14_current").runoffShare).toBeNull();
  });

  it("plans a Republican seat as a general election", () => {
    const plan = planned("seat_house_az_01_current");
    expect(plan).toMatchObject({ party: "Republican", race: "general", advance: 1 });
    expect(plan.turnout.general[0]).toMatchObject({ label: "2024 general election, a presidential year", value: 434_504 });
    expect(plan.generalBase).toMatchObject({ label: "Harris’s share in 2024" });
  });

  it("puts a typical contested primary ahead of an uncontested one", () => {
    const plan = planned("seat_house_ny_16_current");
    expect(plan.turnout.primary.map((row) => row.label)).toEqual(["A typical contested primary here"]);
  });

  it("puts a contested primary held on other lines after a typical one", () => {
    const [first, last] = planned("seat_state_ms_lower_66_1").turnout.primary;
    expect(first!.label).toBe("A typical contested primary here");
    expect(last).toMatchObject({ label: "Last Democratic primary, 2023", source: expect.stringMatching(/votes\. The district’s lines have moved since\.$/) });
    expect(planned("seat_state_ms_upper_29_1").turnout.primary[0]!.label).toBe("Last Democratic primary, 2023");
  });

  it("plans a state legislative seat from the district's presidential vote", () => {
    const plan = planned("seat_state_nm_lower_10_1");
    expect(plan.office).toBe("State House");
    expect(plan.advance).toBe(1);
    expect(plan.generalBase!.value).toBeGreaterThan(0);
  });
});
