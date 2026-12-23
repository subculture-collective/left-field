import { describe, expect, it } from "vitest";

import { readStateLegislativeScoreV01Projection } from "@/rapid-acquisition/state-legislative-score-v01";

import { stateLegislativePriorityBrief, stateLegislativePriorityBriefs } from "./state-legislative-priority-index";
import { seatSummaryOf } from "./state-legislative-seat-record";

describe("state-legislative priority briefs", () => {
  it("turns scored rows into briefs and skips unscored seats", () => {
    const projection = readStateLegislativeScoreV01Projection();
    const briefs = stateLegislativePriorityBriefs();
    expect(briefs).toHaveLength(projection.summary.scored);
    expect(new Set(briefs.map((brief) => brief.chamber))).toEqual(new Set(["state_house", "state_senate"]));
    const va1 = briefs.find((brief) => brief.districtLabel === "VA House 1");
    expect(va1).toMatchObject({ stateCode: "VA", districtCode: "H1", incumbentParty: "Democratic", qualifyingRoute: "democratic_incumbent_primary", nextElectionYear: 2027, presidentialDemocraticMargin2024: 63.2 });
    expect(va1?.scoreDrivers.map((driver) => driver.key)).toEqual(["blue_baseline", "primary_feasibility", "incumbent_alignment_gap", "cash_vulnerability"]);
    expect(va1?.districtSummary).toContain("own race");
  });

  it("says when a seat is scored on the presidential vote because a party sat its race out", () => {
    const briefs = stateLegislativePriorityBriefs(), of = (label: string) => briefs.find((brief) => brief.districtLabel === label)!;
    const democrat = of("AK House 40"), republican = of("VT Senate Lamoille");
    expect(democrat).toMatchObject({ provisionalTargetScore: 0, presidentialDemocraticMargin2024: -9.4 });
    expect(democrat.marginSource).toBeUndefined();
    expect(democrat.districtSummary).toContain("No Republican ran in the 2026 general election for this seat, so the score starts from the 2024 presidential vote in the district: R+9.4, worked out from precinct returns.");
    expect(republican.scoreSummary).toContain("competitiveness in the 2024 presidential vote");
    expect(republican.districtSummary).toContain("No Democrat ran in the");
    expect(republican.limitations).toMatch(/^2024 presidential margin/);
    expect(of("VA House 1")).toMatchObject({ marginSource: "own_race" });
  });

  it("says when a baseline rests on unofficial returns", () => {
    const scored = readStateLegislativeScoreV01Projection().rows.find((row) => row.status === "scored" && row.baselineContested)!;
    const certified = stateLegislativePriorityBrief(seatSummaryOf(scored, "roster"));
    expect(certified.districtSummary).not.toContain("unofficial");
    const unofficial = stateLegislativePriorityBrief(seatSummaryOf({ ...scored, baselineResultStatus: "unofficial" }, "roster"));
    expect(unofficial.districtSummary).toContain(`unofficial returns from the ${scored.baselineCycleYear} general election for this seat; the state has not certified`);
    expect(unofficial.scoreDrivers[0]?.explanation).toContain("unofficial returns");
    expect(unofficial.limitations).toContain("unofficial");
  });

  it("names the holder's party as a person's party", () => {
    const scored = readStateLegislativeScoreV01Projection().rows.find((row) => row.status === "scored")!;
    const summary = (incumbentParty: string) => stateLegislativePriorityBrief(seatSummaryOf({ ...scored, incumbentParty }, "roster")).personSummary;
    expect(summary("Democratic")).toContain(" as a Democrat. ");
    expect(summary("Republican")).toContain(" as a Republican. ");
    expect(summary("Democratic-Farmer-Labor")).toContain(" as a Democratic-Farmer-Labor member. ");
  });

  it("shows a two-nominee primary's votes and says when a party nominated without a primary", () => {
    const briefs = stateLegislativePriorityBriefs();
    const primary = (label: string) => briefs.find((brief) => brief.districtLabel === label)?.scoreDrivers.find((driver) => driver.key === "primary_feasibility");
    expect(primary("NJ House 15")).toMatchObject({ score: null, explanation: "The 2025 Democratic primary chose nominees for 2 seats together: VERLINA REYNOLDS-JACKSON 20,755 votes, ANTHONY S. VERRELLI 17,851 votes. No single holder share applies, so the structural baseline is the presidential margin alone." });
    const uncounted = readStateLegislativeScoreV01Projection().rows.find((row) => row.status === "scored" && row.primaryEvidenceContest)!;
    expect(stateLegislativePriorityBrief(seatSummaryOf({ ...uncounted, primaryEvidenceContest: { seats: 2, candidates: [{ name: "A. Nominee", votes: null }] } }, "roster")).scoreDrivers.find((driver) => driver.key === "primary_feasibility")?.explanation).toContain("2 seats together: A. Nominee unopposed, no count printed.");
    expect(primary("VA Senate 34")).toMatchObject({ score: null, explanation: "Democrats chose their 2023 nominee for this seat without a state-run primary. There is no vote share to read, so the structural baseline is the own-race margin alone." });
    expect(primary("VA Senate 11")?.explanation).toContain("In the 2023 Democratic primary the holder took 50.9%");
  });

  it("refuses an unscored seat", () => {
    const unscored = readStateLegislativeScoreV01Projection().rows.find((row) => row.status !== "scored")!;
    expect(() => stateLegislativePriorityBrief(seatSummaryOf(unscored, "roster"))).toThrow("STATE_LEG_BRIEF_UNSCORED");
  });
});
