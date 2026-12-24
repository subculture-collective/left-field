import { describe, expect, it } from "vitest";

import { blueBaselineScore } from "@/lib/seat-score";
import { newLinesFor } from "./mississippi-2027-districts";
import { stateLegislativeRosterBeforeNewTerm } from "./roster-before-new-term";
import type { StateChamber } from "./state-legislative-roster";
import { buildStateLegislativeScoreV01Projection, holderPrimaryShare, ownRaceBlueBaselineScore, readStateLegislativeScoreV01Projection, stateSeatLabel, SWING_SCENARIOS, termYearsFor } from "./state-legislative-score-v01";
import type { StatePrimaryContest } from "./state-primary-results-2026";

/** Seats matched to a baseline contest: ranked, or held back because a major party sat it out and no presidential vote is placed in the district. */
const matched = (row: { status: string }): boolean => ["scored", "no_democrat_in_baseline", "no_republican_in_baseline"].includes(row.status);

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
      holderPartyNotScored: withStatus("holder_party_not_scored"), noDemocratInBaseline: withStatus("no_democrat_in_baseline"), noRepublicanInBaseline: withStatus("no_republican_in_baseline"), holderLostPrimary: 0, otherPartyWonBaseline: withStatus("other_party_won_baseline"), partyMismatches: value.rows.filter((row) => row.partyMismatch).length,
    });
    expect(value.summary.rosterPredatesContest ?? 0).toBe(withStatus("roster_predates_contest"));
    expect(value.summary.noContestForDistrict).toBeLessThan(400);
    expect(value.summary.scored).toBeGreaterThan(4500);
    expect(value.summary.democraticScored + value.summary.republicanScored).toBe(value.summary.scored);
    expect(value.summary.stateNotCovered + value.summary.scored + value.summary.noContestForDistrict + value.summary.noMajorPartyInContest + value.summary.holderPartyNotScored + (value.summary.rosterPredatesContest ?? 0) + value.summary.noDemocratInBaseline + value.summary.noRepublicanInBaseline + value.summary.holderLostPrimary + value.summary.otherPartyWonBaseline).toBe(value.summary.seats);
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
    // Holders who did not win their 2026 position wait for the roster.
    expect(waHouse.every((row) => matched(row) || row.status === "roster_predates_contest")).toBe(true);
    const positions = new Map<string, string[]>();
    for (const row of waHouse.filter((row) => row.baselineContestId !== null)) positions.set(row.district, [...(positions.get(row.district) ?? []), row.baselineContestId!]);
    expect([...positions.values()].every((ids) => ids.length === 2 && new Set(ids).size === 2)).toBe(true);
    expect(value.rows.filter((row) => row.status === "holder_party_not_scored").every((row) => row.incumbentParty !== "Democratic" && row.incumbentParty !== "Republican")).toBe(true);
    // Florida leaves unopposed races off the ballot; its candidate list says who was elected, so every seat has a contest.
    // An older race never stands in: a House member elected in 2024 sat for a term that the 2026 file covers.
    expect(value.rows.filter((row) => row.stateCode === "FL" && row.status === "no_contest_for_district")).toEqual([]);
    expect(value.rows.filter((row) => row.stateCode === "FL" && row.chamber === "lower" && row.baselineCycleYear === 2024)).toEqual([]);
    // A 2024 special filled a term that ended in 2026, so it does not stand in for Oklahoma Senate 46, left off the 2026 ballot because one candidate remained.
    expect(value.rows.find((row) => row.stateCode === "OK" && row.chamber === "upper" && row.district === "46")).toMatchObject({ status: "no_republican_in_baseline", baselineCycleYear: 2026, baselineContested: false });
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
    expect(njAssembly.every((row) => matched(row) && row.baselineSeats === 2 && row.nextElectionYear === 2027)).toBe(true);
    const other = value.rows.find((row) => row.stateCode === "NE" && row.status !== "roster_predates_contest");
    expect(other).toMatchObject({ status: "no_major_party_in_contest", score: null, route: null, drivers: [] });
  });

  it("takes the next election from the contest's own term where it is shorter than the chamber's", () => {
    const rows = buildStateLegislativeScoreV01Projection().rows, next = (stateCode: string, chamber: string, districts: readonly string[]) => rows.filter((row) => row.stateCode === stateCode && row.chamber === chamber && districts.includes(row.district) && row.baselineCycleYear === 2026).map((row) => [row.district, row.nextElectionYear, row.termYears]);
    const everyThird = Array.from({ length: 19 }, (_, index) => String(3 * (index + 1)));
    expect(next("IL", "upper", everyThird).sort((left, right) => Number(left[0]) - Number(right[0]))).toEqual(everyThird.map((district) => [district, 2028, 2]));
    // One of the two seats in each North Dakota district; the other keeps its 2024 contest and also ends in 2028, after four years.
    expect(next("ND", "lower", ["20", "26", "42"]).sort()).toEqual([["20", 2028, 2], ["26", 2028, 2], ["42", 2028, 2]]);
    expect(next("NE", "unicameral", ["41"])).toEqual([["41", 2028, 2]]);
    expect(rows.filter((row) => row.termYears === 2 && termYearsFor(row.stateCode, row.chamber) === 4)).toHaveLength(23);
    // The same ballots' full terms, and a special general, are unchanged.
    expect(next("IL", "upper", ["2", "36", "59"])).toEqual([["2", 2030, 4], ["36", 2028, 2], ["59", 2030, 4]]);
    expect(next("NE", "unicameral", ["2"])).toEqual([["2", 2030, 4]]);
    expect(rows.find((row) => row.stateCode === "CO" && row.chamber === "upper" && row.district === "17")).toMatchObject({ nextElectionYear: 2028, termYears: 4 });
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

  it("scores holders whose primary prints their name differently on that primary", () => {
    const rows = buildStateLegislativeScoreV01Projection().rows, seat = (label: string) => rows.find((row) => row.seatLabel === label);
    // All were unopposed. Without the match, the seat's blue baseline stood in for the primary and scored far higher.
    for (const [label, score] of [["IL House 5", 57.9], ["MA House 10th Suffolk", 55.8], ["PA House 49", 55.9], ["PA House 96", 54.9], ["PA House 127", 38], ["PA House 190", 59.2]] as const) {
      expect(seat(label), label).toMatchObject({ status: "scored", primaryEvidenceStatus: "matched", primaryFeasibility: 0, score });
    }
  });

  it("never reads a primary from before the seat's last general", () => {
    const { rows } = buildStateLegislativeScoreV01Projection();
    expect(rows.filter((row) => row.primaryEvidenceCycleYear !== null && row.baselineCycleYear !== null && row.primaryEvidenceCycleYear < row.baselineCycleYear)).toEqual([]);
    // Delaware's Senate 6 was last elected in 2024; the 2022 primary the catalog holds was for the term before, and nobody else filed in 2024.
    expect(rows.find((row) => row.seatLabel === "DE Senate 6")).toMatchObject({ status: "scored", baselineCycleYear: 2024, primaryEvidenceStatus: "nominated_without_primary", primaryEvidenceCycleYear: 2024, primaryEvidenceContestId: null, primaryFeasibility: null });
  });

  it("cites the holder's own position where a district holds several all-party primaries", () => {
    const contest = (position: string, name: string) => ({ system: "top_two", party: null, contestId: `wa:${position}`, position, candidates: [{ name, votes: 1, writeIn: false }] }) as unknown as StatePrimaryContest;
    const contests = [contest("1", "Ann Able"), contest("2", "Bea Baker")];
    expect(holderPrimaryShare(contests, { familyName: "Baker", givenName: "Bea" })).toEqual({ status: "all_party_primary", contestId: "wa:2", primaryFeasibility: null });
    expect(holderPrimaryShare(contests, { familyName: "Cole", givenName: "Cy" })).toEqual({ status: "all_party_primary", contestId: null, primaryFeasibility: null });
  });

  it("reads New Jersey's and Virginia's latest primaries, held before 2026", () => {
    const value = buildStateLegislativeScoreV01Projection();
    const seat = (label: string) => value.rows.find((row) => row.seatLabel === label);
    // One nominee per Senate district: Zwicker was unopposed in 2023, Creigh Deeds took 13,623 of 26,781.
    expect(seat("NJ Senate 16")).toMatchObject({ primaryEvidenceStatus: "matched", primaryEvidenceContestId: "nj:primary:2023:state_upper:16:democratic:primary", primaryEvidenceCycleYear: 2023, primaryFeasibility: 0 });
    expect(seat("VA Senate 11")).toMatchObject({ primaryEvidenceStatus: "matched", primaryEvidenceCycleYear: 2023, primaryFeasibility: 49.1 });
    expect(seat("VA House 81")).toMatchObject({ primaryEvidenceStatus: "matched", primaryEvidenceCycleYear: 2025 });
    // Senate District 35's holder ran in the 2025 primary for the rest of the term, not in 2023.
    expect(seat("NJ Senate 35")).toMatchObject({ primaryEvidenceStatus: "matched", primaryEvidenceContestId: "nj:primary:2025:state_upper:35:democratic:primary:special", primaryEvidenceCycleYear: 2025 });
    // Two Assembly nominees run together: the contest and its votes, never a holder's share.
    const assembly = value.rows.filter((row) => row.stateCode === "NJ" && row.chamber === "lower" && row.caucus === "Democratic");
    expect(assembly.length).toBeGreaterThan(50);
    expect(assembly.every((row) => row.primaryEvidenceStatus === "multi_seat_primary" && row.primaryFeasibility === null && row.primaryEvidenceContest?.seats === 2)).toBe(true);
    expect(seat("NJ House 15")?.primaryEvidenceContest).toEqual({ seats: 2, candidates: [{ name: "VERLINA REYNOLDS-JACKSON", votes: 20755 }, { name: "ANTHONY S. VERRELLI", votes: 17851 }] });
    expect(value.rows.filter((row) => row.primaryEvidenceContest).every((row) => row.primaryEvidenceStatus === "multi_seat_primary")).toBe(true);
    // A nomination made without a primary is not a 100% share.
    expect(seat("VA Senate 34")).toMatchObject({ primaryEvidenceStatus: "nominated_without_primary", primaryEvidenceContestId: null, primaryEvidenceCycleYear: 2023, primaryFeasibility: null });
    expect(value.rows.some((row) => ["NJ", "VA"].includes(row.stateCode) && row.caucus === "Democratic" && row.primaryEvidenceStatus === "no_catalog_for_state")).toBe(false);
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

  it("does not score a holder on a single-seat race the other major party won", async () => {
    const value = buildStateLegislativeScoreV01Projection(undefined, undefined, undefined, undefined, stateLegislativeRosterBeforeNewTerm());
    // Mississippi's three changed hands in November 2025 specials that are not retained; Nevada's five members were elected in 2026.
    expect(value.rows.filter((row) => row.status === "other_party_won_baseline").map((row) => row.seatLabel).sort()).toEqual(["MS House 22", "MS Senate 2", "MS Senate 45", "NV House 13", "NV House 2", "NV House 22", "NV House 35", "NV House 4"]);
    expect(value.rows.find((row) => row.seatLabel === "MS House 22")).toMatchObject({ holderName: "Justin Crosby", caucus: "Democratic", score: null, route: null, ownRaceDemocraticMargin: -100, baselineContestId: "ms:state-leg-general:2023:lower:22", nextElectionYear: 2027 });
    // Daniel Andrews is on the 2024 ballot, and lost it.
    expect(value.rows.find((row) => row.seatLabel === "NV House 13")).toMatchObject({ holderName: "Dan Andrews", score: null, route: null, baselineContestId: "nv:state-leg-general:2024:lower:13", nextElectionYear: 2026 });

    // The rule holds for either party, and leaves alone a holder who won the race under the other party's name.
    const { readStateLegislativeGeneralResults } = await import("./state-legislative-general-results");
    const { readSourceLock } = await import("./intake/source-lock");
    const general = readStateLegislativeGeneralResults(), held = value.rows.filter((row) => row.stateCode === "VA" && row.chamber === "lower" && row.caucus === "Republican" && row.status === "scored" && row.holderBaselineParty !== null).slice(0, 2);
    const changed = { ...general, contests: general.contests.map((contest) => {
      const index = held.findIndex((row) => row.baselineContestId === contest.contestId);
      if (index < 0) return contest;
      return { ...contest, candidates: contest.candidates.map((candidate, place) => place > 0 ? candidate : { ...candidate, party: "Democratic" as const, rawParty: "Democratic", ...(index === 0 ? { name: "Someone Else" } : {}) }) };
    }) };
    const after = buildStateLegislativeScoreV01Projection(process.cwd(), readSourceLock(), changed, undefined, stateLegislativeRosterBeforeNewTerm()).rows;
    expect(held.map((row) => after.find((other) => other.seatId === row.seatId)).map((row) => [row?.status, row?.partyMismatch])).toEqual([["other_party_won_baseline", false], ["scored", true]]);
  });

  it("reads a retained 2026 race for a holder who is in none of the district's contests", () => {
    const rows = buildStateLegislativeScoreV01Projection(undefined, undefined, undefined, undefined, stateLegislativeRosterBeforeNewTerm()).rows, of = (label: string) => rows.filter((row) => row.seatLabel === label).map((row) => [row.holderName, row.status, row.baselineContestId]).sort();
    // Both seats were on North Dakota House 23's 2026 ballot. Dennis Nehring won one of them against no Democrat; Nico Rios did not win.
    expect(of("ND House 23")).toEqual([["Dennis Nehring", "scored", "nd:state-leg-general:2026:lower:23"], ["Nico Rios", "roster_predates_contest", "nd:state-leg-general:2026:lower:23"]]);
    // Washington House 6 elected two positions and neither member ran for one, so which position each held is not known.
    expect(of("WA House 6")).toEqual([["Jenny Graham", "roster_predates_contest", null], ["Mike Volz", "roster_predates_contest", null]]);
    // Anita Bonds was elected at large in 2022 and is not in the 2026 race for the same seats.
    expect(of("DC Council At-Large").filter(([name]) => name === "Anita Bonds")).toEqual([["Anita Bonds", "roster_predates_contest", null]]);
  });

  it("keeps the own-race blue baseline rising past D+30 and equal to the shared curve up to D+27.5", () => {
    for (const margin of [-40, 0, 5, 10, 20, 27.5]) expect(ownRaceBlueBaselineScore(margin)).toBe(blueBaselineScore(margin));
    expect([30, 50, 75, 99, 100].map(ownRaceBlueBaselineScore)).toEqual([90.3, 93.1, 96.6, 99.9, 100]);
  });

  it("starts a seat from its own race where both parties ran, moved with its lines, and from the 2024 presidential vote where one did not", async () => {
    const { readStateDistrictPresidential2024 } = await import("./state-district-presidential-2024");
    const { readStateLegislativeGeneralResults } = await import("./state-legislative-general-results");
    const { readStateLegislativeRoster } = await import("./state-legislative-roster");
    const value = buildStateLegislativeScoreV01Projection(), scored = value.rows.filter((row) => row.status === "scored");
    const contests = new Map(readStateLegislativeGeneralResults().contests.map((contest) => [contest.contestId, contest])), districtKeys = new Map(readStateLegislativeRoster().rows.map((row) => [row.seatId, row.districtKey])), linesOf = (row: { readonly stateCode: string; readonly chamber: StateChamber; readonly seatId: string }) => newLinesFor(row.stateCode, row.chamber, districtKeys.get(row.seatId)!);
    const vote = new Map(readStateDistrictPresidential2024().rows.map((row) => [`${row.stateCode}|${row.chamber}|${row.districtKey}`, row]));
    const onBallot = (contestId: string, party: string): boolean => contests.get(contestId)!.candidates.some((candidate) => candidate.party === party && !candidate.writeIn);
    const faults = value.rows.filter((row) => {
      if (row.status !== "scored") return row.baselineMargin !== null || row.baselineMarginSource !== null;
      const placed = vote.get(`${row.stateCode}|${row.chamber}|${districtKeys.get(row.seatId)}`);
      const lines = linesOf(row), shift = lines?.changed ? placed!.democraticMarginPercentagePoints - lines.formerMargin : 0;
      return onBallot(row.baselineContestId!, "Democratic") && onBallot(row.baselineContestId!, "Republican")
        ? row.baselineMarginSource !== "own_race" || Math.abs(row.baselineMargin! - row.ownRaceDemocraticMargin! - shift) > 0.05
        : row.baselineMarginSource !== "presidential_2024" || row.baselineMargin !== placed?.democraticMarginPercentagePoints || row.baselinePresidentialQuality !== placed.quality;
    });
    expect(faults.map((row) => row.seatId)).toEqual([]);
    const presidential = scored.filter((row) => row.baselineMarginSource === "presidential_2024");
    expect(value.summary.presidentialBaselines).toEqual({ democratic: presidential.filter((row) => row.caucus === "Democratic").length, republican: presidential.filter((row) => row.caucus === "Republican").length });
    expect(value.summary.presidentialBaselines.republican).toBeGreaterThan(400);
    // Robyn Frier had no Republican opponent in a district Trump carried, so her D+100 race is not evidence of a safe Democratic seat.
    expect(value.rows.find((row) => row.seatLabel === "AK House 40")).toMatchObject({ holderName: "Robyn Frier", ownRaceDemocraticMargin: 100, baselineMargin: -9.4, baselineMarginSource: "presidential_2024", score: 0 });
    // Harris carried the district and no Democrat ran, which left the seat out of the ranking before v1.32.
    expect(value.rows.find((row) => row.seatLabel === "VT Senate Lamoille")).toMatchObject({ caucus: "Republican", ownRaceDemocraticMargin: expect.any(Number), baselineMarginSource: "presidential_2024", competitiveness: 100 });
    // Its new lines are 0.9 points more Republican, and House 24 kept its lines.
    expect(value.rows.find((row) => row.seatLabel === "MS House 7")).toMatchObject({ ownRaceDemocraticMargin: -20.2, baselineMarginSource: "own_race", baselineLinesShift: -0.9, baselineMargin: -21.1 });
    expect(value.rows.find((row) => row.seatLabel === "MS House 24")!.baselineLinesShift).toBeUndefined();
  });

  it("applies the shared routes, with no tie at the ceiling among safe Democratic seats", () => {
    const value = buildStateLegislativeScoreV01Projection();
    const safe = value.rows.filter((row) => row.status === "scored" && row.caucus === "Democratic" && row.primaryFeasibility === null && row.baselineMargin! >= 30);
    expect(new Set(safe.map((row) => row.score)).size).toBeGreaterThan(50);
    expect(safe.every((row) => row.score! < 86 && row.availableWeight === 0.65 && row.route === "democratic_incumbent_primary" && row.blueBaseline === ownRaceBlueBaselineScore(row.baselineMargin!))).toBe(true);
    const republican = value.rows.find((row) => row.status === "scored" && row.caucus === "Republican" && row.baselineMarginSource === "own_race");
    expect(republican?.route).toBe("republican_fringe_general");
    expect(republican?.competitiveness).toBeGreaterThanOrEqual(0);
    expect(republican?.drivers.map((driver) => driver.key)).toEqual(["general_election_competitiveness", "cash_vulnerability", "local_context", "state_primary_contestation"]);
  });

  it("holds back seats with neither a two-party race nor a presidential vote, flags seats with no 2026 Democratic filer, and rescores under a swing", () => {
    const value = buildStateLegislativeScoreV01Projection();
    const noDemocrat = value.rows.filter((row) => row.status === "no_democrat_in_baseline");
    expect(noDemocrat.length).toBe(value.summary.noDemocratInBaseline);
    expect(noDemocrat.every((row) => row.caucus === "Republican" && row.baselineContestId !== null && row.score === null && row.route === null)).toBe(true);
    const noRepublican = value.rows.filter((row) => row.status === "no_republican_in_baseline");
    expect(noRepublican.length).toBe(value.summary.noRepublicanInBaseline);
    expect(noRepublican.every((row) => row.caucus === "Democratic" && row.baselineContestId !== null && row.score === null && row.route === null)).toBe(true);
    const flagged = value.rows.filter((row) => row.noDemocratFiled);
    expect(flagged.length).toBe(value.summary.noDemocratFiled);
    expect(flagged.length).toBeGreaterThan(0);
    expect(flagged.every((row) => row.status === "scored" && row.caucus === "Republican" && row.nextElectionYear === 2026)).toBe(true);
    // Kentucky printed only a Republican for House 88 in its 2026 primary. Its certified 2026 general had no Democrat
    // either, so the score starts from the presidential vote, and the seat is next up in 2028 and not flagged.
    const ky88 = value.rows.find((row) => row.stateCode === "KY" && row.chamber === "lower" && row.district === "88");
    expect(ky88).toMatchObject({ status: "scored", baselineCycleYear: 2026, baselineMarginSource: "presidential_2024", nextElectionYear: 2028 });
    expect(ky88?.noDemocratFiled).toBeUndefined();
    const republicans = value.rows.filter((row) => row.status === "scored" && row.caucus === "Republican");
    expect(value.summary.swingScenarios.map((row) => row.shift)).toEqual([...SWING_SCENARIOS]);
    expect(value.summary.swingScenarios.find((row) => row.shift === 0)).toEqual({ shift: 0, atLeast50: republicans.filter((row) => row.score! >= 50).length, atLeast70: republicans.filter((row) => row.score! >= 70).length });
    const counts = value.summary.swingScenarios.map((row) => row.atLeast50);
    expect(counts.every((count, index) => index === 0 || count >= counts[index - 1]!)).toBe(true);
    expect(Object.values(value.summary.republicanBaselineCycles).reduce((sum, count) => sum + count, 0)).toBe(republicans.length - value.summary.presidentialBaselines.republican);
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
