import { describe, expect, it } from "vitest";

import { readGovernorScoreV01Projection } from "./governor-score-v01";
import { readRetainedSource, readSourceLock } from "./intake/source-lock";
import { readPreElectionSnapshot2026, type PreElectionSeatRow } from "./pre-election-snapshot-2026";
import { buildPrimaryEvidenceIndex, countStatusOf, primaryEvidenceForSeat, readHouseCandidacyEvidence, readHousePrimaryEvidence2026, readStateLegislativePrimaryEvidence2026, readSuccessors, stateLegislativeGeneralEntries } from "./seat-outcome-evidence";
import { congressLegislatorsIdFor, readRefreshInputs } from "./refresh-inputs";
import type { StateGeneralContest } from "./state-legislative-general-results";
import { readStateLegislativeRoster } from "./state-legislative-roster";

const seat = (overrides: Partial<PreElectionSeatRow>): PreElectionSeatRow => ({
  chamber: "state_house", seatId: "seat", seatLabel: "VT House Chittenden-18", stateCode: "VT", holderName: "", holderId: "", holderParty: "Democratic", scoreStatus: "scored",
  route: null, score: null, rank: null, chamberRank: null, nextElectionYear: 2026, openSeatSignal: null, rowSha256: "", ...overrides,
});

describe("House candidacy evidence", () => {
  it("reads the FEC-filing signal for every House seat", () => {
    const value = readHouseCandidacyEvidence();
    expect(value.size).toBe(430);
    const statuses = [...value.values()].map((row) => row.status);
    expect(statuses.filter((status) => status === "filed_for_other_office")).toHaveLength(16);
    expect(statuses.filter((status) => status === "not_observed")).toHaveLength(3);
    expect(statuses.filter((status) => status === "filed_for_seat")).toHaveLength(411);
    expect([...value.values()].every((row) => row.sourceIds.includes("house-incumbent-candidacy-v1"))).toBe(true);
  });
});

describe("roster successors", () => {
  it("names only people the current rosters list, for every frozen seat", () => {
    const lock = readSourceLock(), snapshot = readPreElectionSnapshot2026();
    const value = readSuccessors(process.cwd(), lock, snapshot);
    expect(value.size).toBe(snapshot.rows.length);
    // How many seats have a successor depends on which states have seated their winners, so the count is not pinned.
    const congress = JSON.parse(readRetainedSource(lock, congressLegislatorsIdFor(readRefreshInputs())).bytes.toString("utf8")) as { id: { bioguide: string } }[];
    const listed = new Set([...congress.map((person) => person.id.bioguide), ...readGovernorScoreV01Projection().rows.map((row) => row.openStatesId), ...readStateLegislativeRoster().rows.map((row) => row.openStatesId)]);
    const successors = [...value.values()].filter((successor) => successor !== null);
    expect(successors.length).toBeGreaterThan(0);
    expect(successors.filter((successor) => !listed.has(successor.holderId))).toEqual([]);
    // Hawaii's governor won re-election: the certified holder is their own successor.
    expect(value.get("seat_governor_hi_current")?.holderId).toBe(snapshot.rows.find((row) => row.seatId === "seat_governor_hi_current")?.holderId);
  });

  it("pairs a departed holder in a multi-member district with the arriving one", () => {
    const snapshot = { ...readPreElectionSnapshot2026(), rows: [
      seat({ seatId: "seat_state_vt_lower_chittenden-18_1", holderId: "ocd-person/a", holderName: "Ann Kept" }),
      seat({ seatId: "seat_state_vt_lower_chittenden-18_2", holderId: "ocd-person/b", holderName: "Bob Gone" }),
      seat({ chamber: "state_senate", seatId: "seat_state_vt_upper_orleans_1", holderId: "ocd-person/d", holderName: "Dee Vacant" }),
    ] };
    const roster = [
      { stateCode: "VT", chamber: "lower" as const, districtKey: "chittenden 18", openStatesId: "ocd-person/a", name: "Ann Kept", party: "Democratic" as const },
      { stateCode: "VT", chamber: "lower" as const, districtKey: "chittenden 18", openStatesId: "ocd-person/c", name: "Carol New", party: "Republican" as const },
    ];
    const value = readSuccessors(process.cwd(), readSourceLock(), snapshot, { congress: [], governors: [], stateLegislative: roster });
    expect(value.get("seat_state_vt_lower_chittenden-18_1")).toBeNull();
    expect(value.get("seat_state_vt_lower_chittenden-18_2")).toEqual({ holderId: "ocd-person/c", holderName: "Carol New", party: "Republican", sourceId: "state-legislative-roster-v1" });
    expect(value.get("seat_state_vt_upper_orleans_1")).toBeNull();
  });

  it("pairs departures with arrivals of the same party before the rest", () => {
    const snapshot = { ...readPreElectionSnapshot2026(), rows: [
      seat({ seatId: "seat_state_vt_lower_chittenden-18_1", holderId: "ocd-person/a", holderName: "Ann Dem", holderParty: "Democratic" }),
      seat({ seatId: "seat_state_vt_lower_chittenden-18_2", holderId: "ocd-person/b", holderName: "Bob Rep", holderParty: "Republican" }),
    ] };
    // Ids sort c before d, which would pair the Democrat with the Republican arrival and invent two party flips.
    const roster = [
      { stateCode: "VT", chamber: "lower" as const, districtKey: "chittenden 18", openStatesId: "ocd-person/c", name: "Carl Rep", party: "Republican" as const },
      { stateCode: "VT", chamber: "lower" as const, districtKey: "chittenden 18", openStatesId: "ocd-person/d", name: "Dana Dem", party: "Democratic" as const },
    ];
    const value = readSuccessors(process.cwd(), readSourceLock(), snapshot, { congress: [], governors: [], stateLegislative: roster });
    expect(value.get("seat_state_vt_lower_chittenden-18_1")).toMatchObject({ holderId: "ocd-person/d", party: "Democratic" });
    expect(value.get("seat_state_vt_lower_chittenden-18_2")).toMatchObject({ holderId: "ocd-person/c", party: "Republican" });
  });

  const congressSeats = () => ({ ...readPreElectionSnapshot2026(), rows: [
    seat({ chamber: "house", seatId: "seat_house_ak_al_current", seatLabel: "AK-AL", stateCode: "AK", holderId: "A000001" }),
    seat({ chamber: "house", seatId: "seat_house_ca_06_current", seatLabel: "CA-06", stateCode: "CA", holderId: "M000001" }),
    seat({ chamber: "senate", seatId: "seat_senate_ak_2_current", seatLabel: "AK Senate class 2", stateCode: "AK", holderId: "S000001" }),
    seat({ chamber: "senate", seatId: "seat_senate_fl_3_current", seatLabel: "FL Senate class 3", stateCode: "FL", holderId: "S000002" }),
  ] });
  const congress = (house: string, senate: string, how?: string) => [
    { id: { bioguide: "N000001" }, name: { first: "New", last: "Rep", official_full: "New Rep" }, terms: [{ type: "rep", state: "AK", district: 0, party: "Democrat", start: house }] },
    { id: { bioguide: "M000001" }, name: { first: "Moved", last: "Member" }, terms: [{ type: "rep", state: "CA", district: 6, party: "Democrat", start: "2025-01-03" }, { type: "rep", state: "CA", district: 3, party: "Democrat", start: house }] },
    { id: { bioguide: "N000002" }, name: { first: "Other", last: "Member" }, terms: [{ type: "rep", state: "CA", district: 6, party: "Democrat", start: house }] },
    { id: { bioguide: "S000001" }, name: { first: "Same", last: "Senator" }, terms: [{ type: "sen", state: "AK", class: 2, party: "Republican", start: "2021-01-03" }, { type: "sen", state: "AK", class: 2, party: "Republican", start: senate }] },
    { id: { bioguide: "N000003" }, name: { first: "New", last: "Senator" }, terms: [{ type: "sen", state: "FL", class: 3, party: "Democrat", start: "2026-12-01", ...(how ? { how } : {}) }] },
  ];
  const congressSuccessors = (roster: ReturnType<typeof congress>) => readSuccessors(process.cwd(), readSourceLock(), congressSeats(), { congress: roster, governors: [], stateLegislative: [] });

  it("reads the terms the 2026 election filled: a new holder, a returned senator, and a member returned in another district", () => {
    const value = congressSuccessors(congress("2027-01-03", "2027-01-03", "special-election"));
    expect(value.get("seat_house_ak_al_current")).toEqual({ holderId: "N000001", holderName: "New Rep", party: "Democratic", sourceId: expect.stringMatching(/^congress-legislators-current-\d{8}$/) });
    expect(value.get("seat_house_ca_06_current")).toMatchObject({ holderId: "M000001", newSeatLabel: "CA-03" });
    expect(value.get("seat_senate_ak_2_current")).toMatchObject({ holderId: "S000001", party: "Republican" });
    expect(value.get("seat_senate_ak_2_current")).not.toHaveProperty("newSeatLabel");
    expect(value.get("seat_senate_fl_3_current")).toMatchObject({ holderId: "N000003", party: "Democratic" });
  });

  it("settles nothing from an old roster, a later special election or an appointment", () => {
    expect([...congressSuccessors(congress("2025-01-03", "2021-01-03", "appointment")).values()]).toEqual([null, null, null, null]);
    expect(congressSuccessors(congress("2027-04-20", "2027-06-01")).get("seat_house_ak_al_current")).toBeNull();
    expect(congressSuccessors(congress("2027-04-20", "2027-06-01")).get("seat_senate_ak_2_current")).toBeNull();
  });

  it("reads a governor only once the roster's term runs past the one 2026 filled", () => {
    const snapshot = { ...readPreElectionSnapshot2026(), rows: [seat({ chamber: "governor", seatId: "seat_governor_tn_current", seatLabel: "TN-Gov", stateCode: "TN", holderId: "ocd-person/a" })] };
    const read = (openStatesId: string, nextElectionYear: number) => readSuccessors(process.cwd(), readSourceLock(), snapshot, { congress: [], stateLegislative: [], governors: [{ stateCode: "TN", openStatesId, governorName: "Pat Governor", incumbentParty: "Republican", nextElectionYear }] }).get("seat_governor_tn_current");
    expect(read("ocd-person/a", 2026)).toBeNull();
    expect(read("ocd-person/b", 2026)).toBeNull();
    expect(read("ocd-person/a", 2030)).toMatchObject({ holderId: "ocd-person/a", party: "Republican" });
    expect(read("ocd-person/b", 2030)).toMatchObject({ holderId: "ocd-person/b" });
  });
});

describe("count status", () => {
  it("grades counts fail-closed", () => {
    expect(countStatusOf("settings_certified_true_no_separate_certificate")).toBe("certified");
    expect(countStatusOf("official_statewide_vote_totals_certification_pdf_retained")).toBe("certified");
    expect(countStatusOf("final_unofficial_no_separate_certification_instrument_retained")).toBe("unofficial");
    // Mississippi's recap carries no certification status at all: an official recap is not a certified count.
    expect(countStatusOf(undefined)).toBe("unofficial");
    expect(countStatusOf(null)).toBe("unofficial");
  });
});

describe("2026 House primary evidence", () => {
  it("reads the retained Democratic primaries with their winner marks", () => {
    const value = readHousePrimaryEvidence2026();
    expect([...value.keys()].sort()).toEqual(["HI-01", "HI-02", "IN-01", "IN-07", "MS-02", "SC-06", "TN-09"]);
    const indiana = value.get("IN-01")![0]!;
    expect(indiana).toMatchObject({ contestId: "in:primary:2026:01:democratic", party: "Democratic", electionDate: "2026-05-05", seats: 1, sourceMarkedWinners: ["Frank J. Mrvan"], countStatus: "certified" });
    expect(indiana.candidates).toEqual([{ name: "Frank J. Mrvan", votes: 42519 }, { name: "LaVetta Sparks-Wade", votes: 10467 }]);
    expect(indiana.sourceIds).toEqual(["in-2026-primary-settings", "in-2026-primary-us-house-results"]);
    expect(value.get("SC-06")![0]!.sourceMarkedWinners).toEqual(["James E Jim Clyburn"]);
    expect(value.get("TN-09")![0]).toMatchObject({ sourceMarkedWinners: null, countStatus: "unofficial" });
    expect(value.get("HI-01")![0]).toMatchObject({ sourceMarkedWinners: null, countStatus: "unofficial" });
    expect(value.get("MS-02")![0]).toMatchObject({ party: "Democratic", countStatus: "unofficial" });
  });
});

describe("2026 state-legislative primary evidence", () => {
  it("reads the four state catalogs by district", () => {
    const value = readStateLegislativePrimaryEvidence2026();
    const georgia = value.get("GA|lower|1")!;
    expect(georgia.map((contest) => contest.party).sort()).toEqual(["Democratic", "Republican"]);
    const republican = georgia.find((contest) => contest.party === "Republican")!;
    expect(republican).toMatchObject({ contestId: "ga:state-leg-primary:2026:lower:001:R", countStatus: "certified", seats: 1, sourceMarkedWinners: null });
    expect(republican.candidates.map((candidate) => candidate.name)).toContain("Mike Cameron (I)");
    expect(value.get("OH|lower|1")![0]).toMatchObject({ party: "Democratic", countStatus: "certified" });
    expect(value.get("KY|lower|2")![0]).toMatchObject({ party: "Republican", countStatus: "certified" });
    expect(value.get("NC|lower|1")![0]).toMatchObject({ party: "Republican", countStatus: "unofficial" });
    expect([...value.keys()].every((key) => /^(GA|KY|NC|OH)\|(lower|upper)\|/.test(key))).toBe(true);
    expect([...value.values()].flat().every((contest) => contest.electionDate.startsWith("2026-"))).toBe(true);
  });
});

describe("2026 state-legislative general evidence", () => {
  const contest = (overrides: Partial<StateGeneralContest>): StateGeneralContest => ({
    contestId: "vt:state-leg-general:2026:lower:chittenden-18", stateCode: "VT", chamber: "lower", district: "Chittenden-18", districtKey: "chittenden 18", position: null, cycleYear: 2026,
    electionDate: "2026-11-03", electionKind: "general", seats: 2,
    candidates: [
      { name: "Ann Smith", rawParty: "D", party: "Democratic", votes: 900, writeIn: false }, { name: "Bea Jones", rawParty: "D", party: "Democratic", votes: 800, writeIn: false },
      { name: "Cal Lee", rawParty: "R", party: "Republican", votes: 500, writeIn: false }, { name: "Write-ins", rawParty: "", party: "Independent", votes: 12, writeIn: true },
    ],
    totalVotes: 2212, democraticVotes: 1700, republicanVotes: 500, democraticMarginPercentagePoints: 54.3, contested: true, sourceId: "vt-2026-general", contestSha256: "", ...overrides,
  });

  it("keeps the November 2026 ballot only, specials included, grades its count and leaves write-in lines out", () => {
    const entries = stateLegislativeGeneralEntries({ contests: [
      contest({}), contest({ contestId: "old", cycleYear: 2024, electionDate: "2024-11-05" }), contest({ contestId: "special", electionKind: "special_general", electionDate: "2026-04-07" }),
      contest({ contestId: "night", resultStatus: "unofficial" }), contest({ contestId: "november-special", electionKind: "special_general" }),
    ] });
    expect(entries.map((entry) => entry.evidence.contestId)).toEqual(["vt:state-leg-general:2026:lower:chittenden-18", "night", "november-special"]);
    expect(entries[0]).toMatchObject({ stateCode: "VT", office: "state_lower", district: "chittenden 18", evidence: { party: null, seats: 2, advance: 2, countStatus: "certified", sourceMarkedWinners: null, sourceIds: ["state-legislative-general-results-v1", "vt-2026-general"] } });
    expect(entries[0]!.evidence.candidates.map((candidate) => candidate.name)).toEqual(["Ann Smith", "Bea Jones", "Cal Lee"]);
    expect(entries[0]!.evidence.candidates[2]).toEqual({ name: "Cal Lee", votes: 500, party: "Republican" });
    expect(entries[1]!.evidence.countStatus).toBe("unofficial");
  });

  it("leaves out a contest whose write-in line reaches the winning places", () => {
    const candidates = [{ name: "Ann Smith", rawParty: "D", party: "Democratic" as const, votes: 40, writeIn: false }, { name: "Write-ins", rawParty: "", party: "Independent" as const, votes: 60, writeIn: true }];
    expect(stateLegislativeGeneralEntries({ contests: [contest({ seats: 1, candidates })] })).toHaveLength(0);
  });

  it("carries the winner a later official count names", () => {
    expect(stateLegislativeGeneralEntries({ contests: [contest({ seats: 1, winners: ["Bea Jones"] })] })[0]!.evidence.sourceMarkedWinners).toEqual(["Bea Jones"]);
  });

  it("reads a same-named candidate of another party elsewhere as a namesake", () => {
    const elsewhere = (party: "Republican" | "Other") => buildPrimaryEvidenceIndex(stateLegislativeGeneralEntries({ contests: [
      contest({ seats: 1 }), contest({ contestId: "away", districtKey: "orleans", seats: 1, candidates: [{ name: "Jeff Coleman", rawParty: party, party, votes: 300, writeIn: false }] }),
    ] }));
    const find = (party: "Republican" | "Other") => primaryEvidenceForSeat(elsewhere(party), seat({ seatId: "seat_state_vt_lower_chittenden-18_1", holderParty: "Republican" }), { familyName: "Coleman", givenName: "Jeff" }).map((evidence) => evidence.contestId);
    expect(find("Republican")).toEqual(["away"]);
    expect(find("Other")).toEqual(["vt:state-leg-general:2026:lower:chittenden-18"]);
  });

  it("finds the holder's district contest through the seat id", () => {
    const index = buildPrimaryEvidenceIndex(stateLegislativeGeneralEntries({ contests: [contest({})] }));
    const found = primaryEvidenceForSeat(index, seat({ seatId: "seat_state_vt_lower_chittenden-18_1", holderParty: "Republican" }), { familyName: "Lee", givenName: "Cal" });
    expect(found.map((evidence) => evidence.contestId)).toEqual(["vt:state-leg-general:2026:lower:chittenden-18"]);
  });
});
