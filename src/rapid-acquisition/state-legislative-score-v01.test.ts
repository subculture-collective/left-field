import { describe, expect, it } from "vitest";

import { blueBaselineScore } from "@/lib/seat-score";
import { buildStateLegislativeScoreV01Projection, ownRaceBlueBaselineScore, readStateLegislativeScoreV01Projection, stateSeatLabel, SWING_SCENARIOS, termYearsFor } from "./state-legislative-score-v01";

/** Seats matched to a baseline contest: ranked, or held back because that contest had no Democrat. */
const matched = (row: { status: string }): boolean => row.status === "scored" || row.status === "no_democrat_in_baseline";

describe("state-legislative score v0.1", () => {
  it("uses chamber term defaults", () => {
    expect(termYearsFor("GA", "lower")).toBe(2);
    expect(termYearsFor("GA", "upper")).toBe(2);
    expect(termYearsFor("VA", "upper")).toBe(4);
    expect(termYearsFor("AL", "lower")).toBe(4);
    expect(termYearsFor("NE", "unicameral")).toBe(4);
    expect(stateSeatLabel("VA", "lower", "12")).toBe("VA House 12");
  });

  it("scores every seat in a covered state and carries the rest unscored with a reason", () => {
    const value = buildStateLegislativeScoreV01Projection();
    expect(value.coveredStates).toEqual(["AK", "AL", "AR", "AZ", "CA", "CO", "CT", "DC", "DE", "FL", "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY"]);
    // Who holds each seat moves every count but the covered states, so a roster refresh changes them: check that the
    // summary counts its own rows and that no state fell out, rather than pinning the numbers.
    const withStatus = (status: string) => value.rows.filter((row) => row.status === status).length;
    expect(value.summary).toMatchObject({
      seats: value.rows.length, coveredStates: 51, stateNotCovered: 0, noContestForDistrict: withStatus("no_contest_for_district"), noMajorPartyInContest: withStatus("no_major_party_in_contest"),
      holderPartyNotScored: withStatus("holder_party_not_scored"), noDemocratInBaseline: withStatus("no_democrat_in_baseline"), holderLostPrimary: 0, partyMismatches: value.rows.filter((row) => row.partyMismatch).length,
    });
    expect(value.summary.rosterPredatesContest ?? 0).toBe(withStatus("roster_predates_contest"));
    expect(value.summary.noContestForDistrict).toBeLessThan(400);
    expect(value.summary.scored).toBeGreaterThan(4500);
    expect(value.summary.democraticScored + value.summary.republicanScored).toBe(value.summary.scored);
    expect(value.summary.stateNotCovered + value.summary.scored + value.summary.noContestForDistrict + value.summary.noMajorPartyInContest + value.summary.holderPartyNotScored + (value.summary.rosterPredatesContest ?? 0) + value.summary.noDemocratInBaseline + value.summary.holderLostPrimary).toBe(value.summary.seats);
    const ga = value.rows.filter((row) => row.stateCode === "GA");
    // Georgia's 2026 canvass is retained; holders who did not win it wait for the roster to seat their successors.
    expect(ga.every((row) => (matched(row) || row.status === "roster_predates_contest") && row.nextElectionYear === 2028 && row.baselineCycleYear === 2026)).toBe(true);
    const vaHouse = value.rows.filter((row) => row.stateCode === "VA" && row.chamber === "lower");
    expect(vaHouse.every((row) => row.baselineCycleYear === 2025 && row.nextElectionYear === 2027)).toBe(true);
    const vaSenate = value.rows.filter((row) => row.stateCode === "VA" && row.chamber === "upper");
    expect(vaSenate.every((row) => row.baselineCycleYear === 2023 && row.nextElectionYear === 2027)).toBe(true);
    const caSenate = value.rows.filter((row) => row.stateCode === "CA" && row.chamber === "upper");
    expect(new Set(caSenate.map((row) => `${row.baselineCycleYear}->${row.nextElectionYear}`))).toEqual(new Set(["2024->2028", "2026->2030"]));
    expect(caSenate.every((row) => (Number(row.district) % 2 === 1) === (row.baselineCycleYear === 2024))).toBe(true);
    expect(value.rows.filter((row) => row.stateCode === "NY").every((row) => (matched(row) || row.status === "roster_predates_contest") && row.baselineCycleYear === 2026 && row.nextElectionYear === 2028)).toBe(true);
    const wiSenate = value.rows.filter((row) => row.stateCode === "WI" && row.chamber === "upper");
    expect(wiSenate.every((row) => (Number(row.district) % 2 === 0) === (row.baselineCycleYear === 2024))).toBe(true);
    expect(value.rows.filter((row) => row.stateCode === "IL").every((row) => matched(row) || row.status === "roster_predates_contest")).toBe(true);
    const waHouse = value.rows.filter((row) => row.stateCode === "WA" && row.chamber === "lower");
    // Holders who did not win their 2026 position wait for the roster. In district 6 neither member ran in 2026, so
    // neither position contest names them and both stay without a contest until the roster seats the winners.
    expect(waHouse.every((row) => matched(row) || row.status === "roster_predates_contest" || (row.district === "6" && row.status === "no_contest_for_district"))).toBe(true);
    const positions = new Map<string, string[]>();
    for (const row of waHouse.filter((row) => row.baselineContestId !== null)) positions.set(row.district, [...(positions.get(row.district) ?? []), row.baselineContestId!]);
    expect([...positions.values()].every((ids) => ids.length === 2 && new Set(ids).size === 2)).toBe(true);
    expect(value.rows.filter((row) => row.status === "holder_party_not_scored").every((row) => row.incumbentParty !== "Democratic" && row.incumbentParty !== "Republican")).toBe(true);
    // Florida leaves unopposed races off the ballot: those seats have no contest and stay unscored rather than inferred.
    // An older race never stands in: a House member elected in 2024 sat for a term that the 2026 file covers.
    const florida = value.rows.filter((row) => row.stateCode === "FL" && row.status === "no_contest_for_district");
    expect(florida).toHaveLength(33);
    expect(value.rows.filter((row) => row.stateCode === "FL" && row.chamber === "lower" && row.baselineCycleYear === 2024)).toEqual([]);
    // A 2024 special filled a term that ended in 2026, so it does not stand in for Oklahoma Senate 46, left off the 2026 ballot.
    expect(value.rows.find((row) => row.stateCode === "OK" && row.chamber === "upper" && row.district === "46")).toMatchObject({ status: "no_contest_for_district", baselineContestId: null });
    expect(value.rows.find((row) => row.stateCode === "CO" && row.chamber === "upper" && row.district === "17")).toMatchObject({ baselineCycleYear: 2026, nextElectionYear: 2028 });
    // Florida's odd districts next vote in 2028 and its even ones in 2030, also where a 2026 special filled an odd seat.
    expect(value.rows.filter((row) => row.stateCode === "FL" && row.chamber === "upper" && row.status === "scored").every((row) => row.nextElectionYear === (Number(row.district) % 2 === 1 ? 2028 : 2030))).toBe(true);
    // Maine's tribal members are not chosen at the general election; every other Maine seat has a contest.
    const maine = value.rows.filter((row) => row.stateCode === "ME" && row.status === "no_contest_for_district").map((row) => row.district);
    expect(maine).toContain("Passamaquoddy Tribe");
    expect(maine.filter((district) => !/\b(Band|Nation|Tribe)\b/.test(district))).toEqual([]);
    // West Virginia Senate districts elect two members in different years; each holder gets their own year's contest.
    const wvSenate = value.rows.filter((row) => row.stateCode === "WV" && row.chamber === "upper");
    expect(wvSenate.every((row) => matched(row) || row.status === "roster_predates_contest")).toBe(true);
    const wvByDistrict = new Map<string, string[]>();
    for (const row of wvSenate) wvByDistrict.set(row.district, [...(wvByDistrict.get(row.district) ?? []), row.baselineContestId!]);
    expect([...wvByDistrict.values()].every((ids) => new Set(ids).size === ids.length)).toBe(true);
    // Utah's 2022 Senate canvass is a scanned PDF, so senators elected that year have no contest.
    expect(value.rows.filter((row) => row.stateCode === "UT" && row.status === "no_contest_for_district").every((row) => row.chamber === "upper")).toBe(true);
    expect(value.rows.filter((row) => row.stateCode === "ID" && row.chamber === "lower").every((row) => (matched(row) || row.status === "roster_predates_contest") && /^\d+[AB]$/.test(row.district))).toBe(true);
    // Holders whose roster caucus differs from the line they won on are flagged, not re-scored; few ever do.
    const switched = value.rows.filter((row) => row.partyMismatch);
    expect(switched.every((row) => row.holderBaselineParty !== null && row.holderBaselineParty !== row.incumbentParty)).toBe(true);
    expect(switched.length).toBeLessThan(20);
    // A contest with no Democratic or Republican candidate has no margin.
    expect(value.rows.filter((row) => row.status === "no_major_party_in_contest").every((row) => row.ownRaceDemocraticMargin === null)).toBe(true);
    // New Jersey Assembly districts elect two members from one contest; both holders share it.
    const njAssembly = value.rows.filter((row) => row.stateCode === "NJ" && row.chamber === "lower");
    expect(njAssembly.every((row) => row.status === "scored" && row.baselineSeats === 2 && row.nextElectionYear === 2027)).toBe(true);
    const other = value.rows.find((row) => row.stateCode === "NE" && row.status !== "roster_predates_contest");
    expect(other).toMatchObject({ status: "no_major_party_in_contest", score: null, route: null, drivers: [] });
  });

  it("reads primary feasibility from the holder's 2026 Democratic primary in every state", () => {
    const value = buildStateLegislativeScoreV01Projection();
    const democrats = value.rows.filter((row) => row.status === "scored" && row.caucus === "Democratic");
    const seat = (label: string) => value.rows.find((row) => row.seatLabel === label);
    expect(democrats.filter((row) => row.primaryEvidenceCycleYear === 2026 && row.primaryFeasibility !== null).length).toBeGreaterThan(1500);
    // Holders are found the way the outcome ledger finds them: "Chris England" is "Christopher John England" on Alabama's ballot.
    expect(seat("AL House 70")).toMatchObject({ primaryEvidenceStatus: "matched", primaryEvidenceContestId: "al:primary:2026:state_lower:70:democratic:primary", primaryEvidenceCycleYear: 2026 });
    // Top-two and top-four primaries have no Democratic share; holders not up in 2026 have no primary at all.
    const allParty = democrats.filter((row) => ["CA", "WA", "AK"].includes(row.stateCode));
    expect(allParty.filter((row) => row.primaryEvidenceStatus === "all_party_primary").length).toBeGreaterThan(100);
    expect(allParty.every((row) => ["all_party_primary", "no_catalog_for_state"].includes(row.primaryEvidenceStatus) && row.primaryFeasibility === null)).toBe(true);
    // A missing value is a named status, never a zero.
    const withoutValue = democrats.filter((row) => ["all_party_primary", "multi_seat_primary", "holder_not_in_latest_primary"].includes(row.primaryEvidenceStatus));
    expect(withoutValue.length).toBeGreaterThan(250);
    expect(withoutValue.every((row) => row.primaryFeasibility === null)).toBe(true);
  });

  it("does not rank a holder who lost the 2026 primary while the state's general is not retained", async () => {
    const { NEW_YORK_GENERAL } = await import("./state-general/new-york");
    const { buildStateLegislativeGeneralResults } = await import("./state-legislative-general-results");
    const { readSourceLock } = await import("./intake/source-lock");
    const { readStateLegislativeRoster } = await import("./state-legislative-roster");
    const lock = readSourceLock();
    // Once a state's certified general is retained, these seats move to roster_predates_contest, so read New York as of 2024.
    const before = buildStateLegislativeGeneralResults(process.cwd(), lock, [{ ...NEW_YORK_GENERAL, sources: NEW_YORK_GENERAL.sources.filter((source) => source.cycleYear === 2024) }]);
    // Two of the members who lost, put back in their seats: the current roster drops them once their successors sit.
    const holders: Record<string, { name: string; givenName: string; familyName: string }> = {
      seat_state_ny_lower_38_1: { name: "Jenifer Rajkumar", givenName: "Jenifer", familyName: "Rajkumar" }, seat_state_ny_upper_13_1: { name: "Jessica Ramos", givenName: "Jessica", familyName: "Ramos" },
    };
    const current = readStateLegislativeRoster(process.cwd(), lock);
    const roster = { ...current, rows: current.rows.map((row) => holders[row.seatId] ? { ...row, ...holders[row.seatId], party: "Democratic" as const, rawParty: "Democratic" } : row) };
    const value = buildStateLegislativeScoreV01Projection(process.cwd(), lock, before, undefined, roster);
    const lost = value.rows.filter((row) => row.status === "holder_lost_primary");
    expect(value.summary.holderLostPrimary).toBe(lost.length);
    expect(lost.every((row) => row.caucus === "Democratic" && row.score === null && row.route === null)).toBe(true);
    expect(lost.map((row) => row.seatLabel)).toEqual(expect.arrayContaining(["NY House 38", "NY Senate 13"]));
  });

  it("keeps the own-race blue baseline rising past D+30 and equal to the shared curve up to D+27.5", () => {
    for (const margin of [-40, 0, 5, 10, 20, 27.5]) expect(ownRaceBlueBaselineScore(margin)).toBe(blueBaselineScore(margin));
    expect([30, 50, 75, 99, 100].map(ownRaceBlueBaselineScore)).toEqual([90.3, 93.1, 96.6, 99.9, 100]);
  });

  it("applies the shared routes: uncontested Democratic seats top out at the blue-only ceiling", () => {
    const value = buildStateLegislativeScoreV01Projection();
    const uncontestedDemocrat = value.rows.find((row) => row.status === "scored" && row.caucus === "Democratic" && row.ownRaceDemocraticMargin === 100 && row.primaryFeasibility === null);
    expect(uncontestedDemocrat).toMatchObject({ blueBaseline: 100, availableWeight: 0.65, score: 86, route: "democratic_incumbent_primary", baselineContested: false });
    const safe = value.rows.filter((row) => row.status === "scored" && row.caucus === "Democratic" && row.primaryFeasibility === null && row.ownRaceDemocraticMargin! >= 30 && row.ownRaceDemocraticMargin! < 99);
    expect(new Set(safe.map((row) => row.score)).size).toBeGreaterThan(50);
    expect(safe.every((row) => row.score! < 86 && row.blueBaseline === ownRaceBlueBaselineScore(row.ownRaceDemocraticMargin!))).toBe(true);
    const republican = value.rows.find((row) => row.status === "scored" && row.caucus === "Republican" && row.baselineContested);
    expect(republican?.route).toBe("republican_fringe_general");
    expect(republican?.competitiveness).toBeGreaterThanOrEqual(0);
    expect(republican?.drivers.map((driver) => driver.key)).toEqual(["general_election_competitiveness", "cash_vulnerability", "local_context", "state_primary_contestation"]);
  });

  it("holds back Republican seats whose baseline had no Democrat, flags seats with no 2026 Democratic filer, and rescores under a swing", () => {
    const value = buildStateLegislativeScoreV01Projection();
    const noDemocrat = value.rows.filter((row) => row.status === "no_democrat_in_baseline");
    expect(noDemocrat.length).toBe(value.summary.noDemocratInBaseline);
    expect(noDemocrat.every((row) => row.caucus === "Republican" && row.baselineContestId !== null && row.score === null && row.route === null)).toBe(true);
    const flagged = value.rows.filter((row) => row.noDemocratFiled);
    expect(flagged.length).toBe(value.summary.noDemocratFiled);
    expect(flagged.length).toBeGreaterThan(0);
    expect(flagged.every((row) => row.status === "scored" && row.caucus === "Republican" && row.nextElectionYear === 2026)).toBe(true);
    // Kentucky printed only a Republican for House 88 in its 2026 primary. Its certified 2026 general is now the
    // baseline, so the seat is held back instead of flagged.
    const ky88 = value.rows.find((row) => row.stateCode === "KY" && row.chamber === "lower" && row.district === "88");
    expect(ky88).toMatchObject({ status: "no_democrat_in_baseline", baselineCycleYear: 2026 });
    expect(ky88?.noDemocratFiled).toBeUndefined();
    const republicans = value.rows.filter((row) => row.status === "scored" && row.caucus === "Republican");
    expect(value.summary.swingScenarios.map((row) => row.shift)).toEqual([...SWING_SCENARIOS]);
    expect(value.summary.swingScenarios.find((row) => row.shift === 0)).toEqual({ shift: 0, atLeast50: republicans.filter((row) => row.score! >= 50).length, atLeast70: republicans.filter((row) => row.score! >= 70).length });
    const counts = value.summary.swingScenarios.map((row) => row.atLeast50);
    expect(counts.every((count, index) => index === 0 || count >= counts[index - 1]!)).toBe(true);
    expect(Object.values(value.summary.republicanBaselineCycles).reduce((sum, count) => sum + count, 0)).toBe(republicans.length);
  });

  it("matches the pinned artifact", () => {
    expect(readStateLegislativeScoreV01Projection().packageSha256).toBe(buildStateLegislativeScoreV01Projection().packageSha256);
  });
});

describe("result status through the score layer", () => {
  it("carries an unofficial baseline onto every row it scores, and drops it once the certified file replaces it", async () => {
    const { WEST_VIRGINIA_GENERAL } = await import("./state-general/west-virginia");
    const { buildStateLegislativeGeneralResults } = await import("./state-legislative-general-results");
    const { readSourceLock } = await import("./intake/source-lock");
    const lock = readSourceLock();
    const unofficial = buildStateLegislativeGeneralResults(process.cwd(), lock, [{ ...WEST_VIRGINIA_GENERAL, sources: WEST_VIRGINIA_GENERAL.sources.map((source) => source.cycleYear === 2026 ? { ...source, resultStatus: "unofficial" as const } : source) }]);
    const before = buildStateLegislativeScoreV01Projection(process.cwd(), lock, unofficial);
    const scored2026 = before.rows.filter((row) => row.stateCode === "WV" && row.baselineCycleYear === 2026);
    expect(scored2026.length).toBeGreaterThan(50);
    expect(scored2026.every((row) => row.baselineResultStatus === "unofficial")).toBe(true);
    expect(before.rows.filter((row) => row.stateCode === "WV" && row.baselineCycleYear === 2024).some((row) => "baselineResultStatus" in row)).toBe(false);
    const certified = buildStateLegislativeGeneralResults(process.cwd(), lock, [WEST_VIRGINIA_GENERAL]);
    const after = buildStateLegislativeScoreV01Projection(process.cwd(), lock, certified);
    expect(after.rows.filter((row) => row.stateCode === "WV").some((row) => "baselineResultStatus" in row)).toBe(false);
    expect(after.rows.filter((row) => row.stateCode === "WV").map((row) => [row.seatId, row.status, row.score])).toEqual(before.rows.filter((row) => row.stateCode === "WV").map((row) => [row.seatId, row.status, row.score]));
  });
});
