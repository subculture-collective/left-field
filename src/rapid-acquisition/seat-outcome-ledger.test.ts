import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { provisionalRoster120 } from "./house-120-provisional-roster";
import { buildHouseIncumbentCandidacy, HOUSE_INCUMBENT_CANDIDACY } from "./house-incumbent-candidacy";
import { derivedArtifactEntry, readRetainedSource, readSourceLock, upsertSourceLockEntry, type SourceLock } from "./intake/source-lock";
import { readRefreshInputs, REFRESH_INPUTS, serializeRefreshInputs } from "./refresh-inputs";
import { CONGRESS_BEFORE_NEW_TERM_ID, congressBeforeNewTerm } from "./roster-before-new-term";
import { buildSeatOutcomeLedger, PRIMARY_STAGES, primaryStageOf, readSeatOutcomeLedger, scoreBandOf } from "./seat-outcome-ledger";
import type { Legislator } from "./seat-outcome-evidence";
import { OUTCOMES } from "./seat-outcome-resolver";
import { readStatePrimaryResults2026 } from "./state-primary-results-2026";

const total = (counts: Readonly<Record<string, number>>): number => Object.values(counts).reduce((sum, value) => sum + value, 0);

/** The lock with one more file retained, or one replaced. The bytes go in `dir`. */
function retainIn(dir: string, into: SourceLock, id: string, bytes: Buffer): SourceLock {
  const path = join(dir, id);
  writeFileSync(path, bytes);
  return upsertSourceLockEntry(into, derivedArtifactEntry({ id, url: `urn:test:${id}`, retainedPath: relative(process.cwd(), path), bytes, kind: "source", parentIds: [] }));
}

describe("seat outcome ledger", () => {
  it("reads the seated 120th House: returned members won, in any district, and the rest lost", () => {
    const root = process.cwd(), lock = readSourceLock(root), roster = provisionalRoster120(root, lock);
    const house = buildSeatOutcomeLedger(root, lock, { congress: roster as readonly Legislator[] }).rows.filter((row) => row.chamber === "house");
    const seat = (label: string) => house.find((row) => row.seatLabel === label);
    // The ten members a redrawn map returned under another number.
    const moved = [
      ["CA-06", "Ami Bera", "CA-03"], ["CA-38", "Linda Sánchez", "CA-41"], ["CA-41", "Ken Calvert", "CA-40"], ["FL-22", "Lois Frankel", "FL-23"], ["FL-23", "Jared Moskowitz", "FL-25"],
      ["FL-25", "Debbie Wasserman Schultz", "FL-20"], ["TX-35", "Greg Casar", "TX-37"], ["UT-01", "Blake D. Moore", "UT-02"], ["UT-02", "Celeste Maloy", "UT-03"], ["UT-03", "Mike Kennedy", "UT-04"],
    ] as const;
    for (const [label, holderName, newSeatLabel] of moved) expect(seat(label), label).toMatchObject({ holderName, newSeatLabel, outcome: "incumbent_won", evidence: "roster_change", general: { status: "won" } });
    expect(house.filter((row) => row.newSeatLabel !== undefined)).toHaveLength(moved.length);
    // Returned in place, and a real loss.
    expect(seat("IN-01")).toMatchObject({ holderName: "Frank Mrvan", outcome: "incumbent_won" });
    expect(seat("IN-01")).not.toHaveProperty("newSeatLabel");
    expect(seat("CO-08")).toMatchObject({ holderName: "Gabe Evans", outcome: "incumbent_lost_general", evidence: "roster_change", successorParty: "Democratic" });
    // Nobody the new roster seats reads as anything but re-elected.
    const seated = new Set(roster.map((person) => person.id?.bioguide));
    expect(house.filter((row) => seated.has(row.holderId) && row.outcome !== "incumbent_won").map((row) => row.seatLabel)).toEqual([]);
  }, 60_000);

  it("keeps a returned member's win after they leave the House", () => {
    const root = process.cwd(), current = readSourceLock(root), seated = provisionalRoster120(root, current), dir = mkdtempSync(join(tmpdir(), "left-field-departures-"));
    // Without the rosters retained since, so only the two below name the new House.
    const lock = { ...current, entries: current.entries.filter((entry) => !entry.id.startsWith("congress-legislators-current-") || entry.id <= CONGRESS_BEFORE_NEW_TERM_ID) };
    try {
      // Returned under another number, and returned in place. Each seat then goes to somebody who was not elected in 2026.
      const gone = [["CA-06", "CA-03"], ["TX-35", "TX-37"], ["IN-01", undefined]] as const;
      const ids = new Set(readSeatOutcomeLedger().rows.filter((row) => gone.some(([label]) => label === row.seatLabel)).map((row) => row.holderId));
      const later = seated.map((person) => !ids.has(person.id!.bioguide!) ? person : { id: { bioguide: `LATER-${person.id!.bioguide}` }, name: { first: "Later", last: "Member" }, terms: [{ ...person.terms!.at(-1)!, start: "2027-06-15" }] });
      let moved = retainIn(dir, lock, "congress-legislators-current-20270108", Buffer.from(JSON.stringify(seated)));
      moved = retainIn(dir, moved, "congress-legislators-current-20270618", Buffer.from(JSON.stringify(later)));
      moved = retainIn(dir, moved, REFRESH_INPUTS.id, Buffer.from(serializeRefreshInputs({ ...readRefreshInputs(root, lock), congressLegislatorsId: "congress-legislators-current-20270618" })));
      const rows = buildSeatOutcomeLedger(root, moved).rows;
      for (const [label, newSeatLabel] of gone) expect(rows.find((row) => row.seatLabel === label), label).toMatchObject({ outcome: "incumbent_won", evidence: "roster_change", ...(newSeatLabel ? { newSeatLabel } : {}), evidenceSourceIds: expect.arrayContaining(["congress-legislators-current-20270108"]) });
      expect(rows.find((row) => row.seatLabel === "CO-08")).toMatchObject({ outcome: "incumbent_lost_general" });
    } finally { rmSync(dir, { recursive: true }); }
  }, 60_000);

  it("keeps every 2026 outcome when the refresh moves the FEC files to the 2028 cycle", () => {
    const root = process.cwd(), lock = readSourceLock(root), inputs = readRefreshInputs(root, lock), dir = mkdtempSync(join(tmpdir(), "left-field-cycle-2028-"));
    try {
      // The FEC has not published a 2028 file yet, so this one holds the 2028 candidates its 2026 file already lists.
      const [name, file] = Object.entries(unzipSync(new Uint8Array(readRetainedSource(lock, inputs.fecCandidateMasterId!, root).bytes)))[0]!;
      const master2028 = Buffer.from(file).toString("utf8").split("\n").filter((line) => line.split("|")[3] === "2028").join("\n");
      // What `rapid:refresh -- --cycle 2028` writes, then the publish step that rebuilds the candidacy evidence.
      let moved = retainIn(dir, lock, "fec-candidate-master-2028-20270420", Buffer.from(zipSync({ [name.replace("26", "28")]: strToU8(master2028) })));
      moved = retainIn(dir, moved, REFRESH_INPUTS.id, Buffer.from(serializeRefreshInputs({ ...inputs, snapshotDate: "2027-04-20", fecCandidateSummaryCycle: 2028, fecCandidateMasterId: "fec-candidate-master-2028-20270420" })));
      moved = retainIn(dir, moved, HOUSE_INCUMBENT_CANDIDACY.id, Buffer.from(`${JSON.stringify(buildHouseIncumbentCandidacy(root, moved), null, 2)}\n`));
      const outcomes = (from: SourceLock) => buildSeatOutcomeLedger(root, from).rows.map((row) => [row.seatLabel, row.candidacy, row.outcome, row.evidence]);
      const before = outcomes(lock), after = outcomes(moved);
      expect(after.filter((row, index) => row.join() !== before[index]!.join())).toEqual([]);
      expect(after.filter(([, , outcome]) => outcome === "incumbent_ran_for_other_office")).toHaveLength(15);
    } finally { rmSync(dir, { recursive: true }); }
  }, 60_000);

  it("finds holders whose ballots spell or space their names differently from the roster", () => {
    const rows = buildSeatOutcomeLedger().rows, seat = (label: string) => rows.find((row) => row.seatLabel === label);
    expect(seat("IL House 5")).toMatchObject({ holderName: "Kimberly Du Buclet", primary: { status: "won" }, outcome: "incumbent_won" });
    expect(seat("TX House 87")).toMatchObject({ holderName: "Caroline Dunmoyer", primary: { status: "won" }, outcome: "incumbent_won" });
    expect(seat("NY House 3")).toMatchObject({ holderName: "Joe DeStefano", primary: { status: "won" }, outcome: "incumbent_lost_general" });
    expect(seat("PA House 50")).toMatchObject({ holderName: "Bud Cook", primary: { status: "lost" }, outcome: "incumbent_lost_primary" });
    for (const label of ["PA House 49", "PA House 96", "PA House 127", "PA House 190", "MA House 10th Suffolk", "AR-02", "CA-46", "FL-17", "FL-18", "NY-01"]) expect(seat(label), label).toMatchObject({ primary: { status: "won" } });
  }, 60_000);

  it("reads the four seats an earlier rule used to settle against better evidence", () => {
    const rows = buildSeatOutcomeLedger(undefined, undefined, { congress: congressBeforeNewTerm() }).rows, seat = (label: string) => rows.find((row) => row.seatLabel === label);
    expect(seat("NC House 119")).toMatchObject({
      holderName: "Anna Ferguson", primary: { status: "lost" }, general: { status: "lost", contestId: "nc:state-leg-general:2026:lower:119" }, outcome: "incumbent_lost_general", evidence: "general_vote_order_certified",
      evidenceSourceIds: expect.arrayContaining(["nc-2026-primary-results-pct-zip", "state-legislative-general-results-v1"]),
    });
    expect(seat("HI House 43")).toMatchObject({ holderName: "Kanani Souza", primary: { status: "won", contestId: "hi:primary:2026:state_lower:43:republican:runoff", evidence: "primary_vote_order_certified" }, evidenceSourceIds: ["state-primary-results-2026-v1", "hi-2026-general-summary-txt", "state-legislative-general-results-v1"] });
    expect(seat("HI Senate 20")).toMatchObject({ holderName: "Kurt Fevella", outcome: "incumbent_lost_primary", evidence: "primary_source_marked_winner", evidenceSourceIds: ["state-primary-results-2026-v1", "hi-2026-primary-certified-summary-txt", "hi-2026-primary-senate-20-drawing-pdf"] });
    expect(seat("SC-07")).toMatchObject({ holderName: "Russell Fry", candidacy: "filed_for_seat", primary: { status: "won", evidence: "primary_source_marked_winner" }, outcome: "unknown" });
  }, 60_000);

  it("bands scores at 70 and 50", () => {
    expect([80, 70, 69.9, 50, 49.9, 0].map(scoreBandOf)).toEqual(["70+", "70+", "50-69.9", "50-69.9", "<50", "<50"]);
  });

  it("joins every frozen seat to its evidence", () => {
    // The House and Senate as they were before the new term; the first test covers the seated House.
    const value = buildSeatOutcomeLedger(undefined, undefined, { congress: congressBeforeNewTerm() });
    expect(value.schema).toBe("seat-outcome-ledger-v1");
    expect(value.snapshotId).toBe("priority-index-pre-election-2026-v1");
    expect(value.observedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(value.methodology).toMatchObject({ winnerInference: false, resolutionOrder: ["stage", "candidacy", "primary", "general", "roster_change"] });
    expect(value.rows).toHaveLength(7916);
    expect(Object.keys(value.summary.byOutcome).sort()).toEqual([...OUTCOMES].sort());
    expect(total(value.summary.byOutcome)).toBe(7916);
    expect(value.summary.byOutcome.not_up_in_2026).toBe(7916 - value.summary.upIn2026);
    expect(value.summary.upIn2026).toBe(value.rows.filter((row) => row.stage === "up_in_2026").length);
    // Retained 2026 evidence puts a state seat on the ballot when the frozen year is wrong: a November general for a
    // missing year (the Michigan House), a regular primary where no general is retained (an unopposed seat left off
    // the November ballot), a November special, and a full-district general for a seat whose year a special pushed out.
    const recovered = value.rows.filter((row) => row.stage === "up_in_2026" && row.nextElectionYear !== 2026);
    expect(value.summary.upIn2026).toBe(430 + 35 + 36 + value.rows.filter((row) => row.chamber.startsWith("state_") && row.nextElectionYear === 2026).length + recovered.length);
    expect(recovered.length).toBeGreaterThan(300);
    expect(recovered.every((row) => row.chamber.startsWith("state_"))).toBe(true);
    expect(value.rows.find((row) => row.seatLabel === "MI House 100")).toMatchObject({ holderName: "Tom Kunse", nextElectionYear: null, stage: "up_in_2026", outcome: "incumbent_won", evidence: "general_vote_order_certified" });
    expect(value.rows.find((row) => row.seatLabel === "HI Senate 10")).toMatchObject({ holderName: "Les Ihara", nextElectionYear: null, outcome: "incumbent_lost_primary", evidence: "primary_vote_order_certified" });
    expect(value.rows.find((row) => row.seatLabel === "HI Senate 19")).toMatchObject({ nextElectionYear: null, outcome: "incumbent_won", evidence: "general_vote_order_certified" });
    expect(value.rows.find((row) => row.seatLabel === "CO Senate 17")).toMatchObject({ nextElectionYear: 2028, outcome: "incumbent_won" });
    expect(value.rows.find((row) => row.seatLabel === "IL Senate 20")).toMatchObject({ nextElectionYear: 2028, stage: "up_in_2026" });
    // A regular primary puts a seat whose frozen year is wrong on the ballot (OH Senate 33, OK Senate 46).
    expect(value.rows.find((row) => row.seatLabel === "OH Senate 33")).toMatchObject({ nextElectionYear: 2028, stage: "up_in_2026" });
    expect(value.rows.find((row) => row.seatLabel === "OK Senate 46")).toMatchObject({ nextElectionYear: 2028, stage: "up_in_2026" });
    // A district that elects one member at a time is not fully covered by one member's contest. Every West Virginia
    // Senate district held a regular 2026 primary for its other seat; only holders a 2026 contest names are up.
    const westVirginia = new Set(readStatePrimaryResults2026().contests.filter((contest) => contest.stateCode === "WV" && contest.office === "state_upper" && !contest.special).map((contest) => contest.district));
    const laterWestVirginia = value.rows.filter((row) => row.seatLabel.startsWith("WV Senate") && row.nextElectionYear !== 2026);
    expect(laterWestVirginia).toHaveLength(17);
    expect(laterWestVirginia.every((row) => westVirginia.has(row.seatLabel.split(" ").at(-1)!))).toBe(true);
    expect(laterWestVirginia.filter((row) => row.stage === "up_in_2026").map((row) => row.seatLabel).sort()).toEqual(["WV Senate 17", "WV Senate 3"]);
    expect(value.rows.filter((row) => row.seatLabel.startsWith("DC ") && row.nextElectionYear !== 2026).every((row) => row.stage === "not_up_in_2026")).toBe(true);
    // North Dakota's one-seat race in a two-member district settles the holder it names and leaves the other alone.
    expect(value.rows.find((row) => row.holderName === "Dustin McNally")).toMatchObject({ seatLabel: "ND House 42", outcome: "incumbent_lost_primary" });
    expect(value.rows.find((row) => row.holderName === "Doug Osowski")).toMatchObject({ seatLabel: "ND House 42", stage: "not_up_in_2026" });
    // The retained Congress roster still shows the old House term, so it settles no House seat; Florida's November
    // special seated its senator the next day.
    expect(value.rows.filter((row) => row.chamber === "house" && row.evidence === "roster_change")).toHaveLength(0);
    expect(value.rows.find((row) => row.seatLabel === "FL-S3")).toMatchObject({ holderName: "Ashley Moody", outcome: "incumbent_won", evidence: "roster_change" });
    // Nevada retains no 2026 general. Shea Backus won the Assembly primary and moved to the Senate, and another
    // Democrat holds the old seat, so nothing says Backus lost.
    const byRoster = value.rows.filter((row) => row.outcome === "incumbent_lost_general" && row.evidence === "roster_change");
    expect(byRoster.length).toBeGreaterThan(0);
    expect(byRoster.filter((row) => row.successorParty === row.holderParty)).toEqual([]);
    expect(value.rows.find((row) => row.seatLabel === "NV House 37")).toMatchObject({ holderName: "Shea Backus", outcome: "seat_changed_hands", general: { status: "unknown" } });
    // Nebraska's nonpartisan ballot keeps a nonpartisan seat as held.
    expect(value.rows.filter((row) => row.stateCode === "NE" && row.outcome === "open_seat_flipped")).toHaveLength(0);
    expect(value.rows.find((row) => row.seatLabel === "NE Legislature 41")).toMatchObject({ outcome: "open_seat_held" });
    // Indiana's statewide primary file marks its nominees; a won primary alone settles no outcome.
    expect(value.rows.find((row) => row.seatLabel === "IN-01")).toMatchObject({ holderName: "Frank Mrvan", candidacy: "filed_for_seat", primary: { status: "won", evidence: "primary_source_marked_winner" }, outcome: "unknown", evidence: "none" });
    expect(value.rows.find((row) => row.seatLabel === "SC-06")).toMatchObject({ primary: { status: "won" } });
    expect(value.rows.find((row) => row.seatLabel === "TN-09")).toMatchObject({ candidacy: "not_on_primary_ballot", primary: { status: "not_applicable" }, outcome: "unknown" });
    // Hawaii's certified statewide summary replaces the partial House file.
    expect(value.rows.find((row) => row.seatLabel === "HI-01")).toMatchObject({ primary: { status: "won", countStatus: "certified" } });
    expect(value.rows.filter((row) => row.outcome === "incumbent_ran_for_other_office")).toHaveLength(15);
    expect(value.rows.filter((row) => row.outcome === "incumbent_ran_for_other_office").every((row) => row.evidence === "fec_filing" && row.evidenceSourceIds.includes("house-incumbent-candidacy-v1"))).toBe(true);
    // The statewide primary layer: losses across chambers and parties, including holders who ran in a redrawn
    // district (TX-09 in TX-18), runoff losses (GA House 117 and 177), and losses a nickname used to hide (TN-05).
    const lost = new Set(value.rows.filter((row) => row.outcome === "incumbent_lost_primary").map((row) => row.seatLabel));
    for (const seat of ["CO-01", "TX-09", "TX-32", "TN-05", "KY-04", "GA House 117", "GA House 157", "GA House 177", "KY House 30", "KY House 44", "KY House 63", "DE House 28", "CT-01", "NY-10", "RI-Gov"]) expect(lost.has(seat), seat).toBe(true);
    expect(lost.size).toBeGreaterThan(150);
    expect(value.rows.every((row) => row.outcome !== "incumbent_lost_primary" || row.primary.status === "lost")).toBe(true);
    // Ballot names that differ from the roster (nickname, apostrophe, incumbent marker) still match; absence is claimed only when no candidate shares the family name.
    expect(value.rows.find((row) => row.seatLabel === "GA House 95")).toMatchObject({ holderName: "Dar'shun Kendrick", primary: { status: "won" } });
    expect(value.rows.find((row) => row.seatLabel === "GA House 143")).toMatchObject({ holderName: "Nissa Jones", primary: { status: "won" } });
    // Ed Harbison retired; the "Edward D Harbison" on Georgia's ballot is his son, a known namesake, not the holder.
    expect(value.rows.find((row) => row.seatLabel === "GA Senate 15")).toMatchObject({ holderName: "Ed Harbison", candidacy: "not_on_primary_ballot", primary: { status: "not_applicable" }, outcome: "open_seat_held" });
    // The June runoff file settles what the May first round left open.
    expect(value.rows.find((row) => row.seatLabel === "GA House 177")).toMatchObject({ outcome: "incumbent_lost_primary", primary: { status: "lost", countStatus: "certified" } });
    const georgia = value.rows.filter((row) => row.stateCode === "GA" && row.chamber === "state_house" && row.primary.contestId !== null);
    expect(georgia.length).toBeGreaterThan(100);
    expect(georgia.every((row) => row.evidenceSourceIds.includes("state-primary-results-2026-v1") && row.evidenceSourceIds.some((id) => id.startsWith("ga-2026-primary-")))).toBe(true);
    expect(value.rows.every((row) => row.stage === "up_in_2026" ? row.nextElectionYear === 2026 || row.chamber.startsWith("state_") : row.outcome === "not_up_in_2026")).toBe(true);
    expect(value.rows.every((row) => row.outcome !== "unknown" || row.evidence === "none")).toBe(true);
    expect(value.rows.map((row) => `${row.chamber}|${row.seatId}`)).toEqual([...value.rows.map((row) => `${row.chamber}|${row.seatId}`)].sort());
  });

  it("writes comparison blocks that sum to the scored rows", () => {
    const value = buildSeatOutcomeLedger();
    const scored = value.rows.filter((row) => row.score !== null);
    expect(value.comparison.bands).toEqual(["70+", "50-69.9", "<50"]);
    expect(value.comparison.byChamberRoute.reduce((sum, cell) => sum + total(cell.counts), 0)).toBe(scored.length);
    expect(value.comparison.byRankQuartile.map((cell) => cell.quartile)).toEqual([1, 2, 3, 4]);
    expect(value.comparison.byRankQuartile.reduce((sum, cell) => sum + total(cell.counts), 0)).toBe(scored.length);
    expect(value.comparison.byChamberRoute.every((cell) => Object.keys(cell.counts).length === OUTCOMES.length)).toBe(true);
    const houseDemocratic = value.comparison.byChamberRoute.filter((cell) => cell.chamber === "house" && cell.route === "democratic_incumbent_primary");
    expect(houseDemocratic.reduce((sum, cell) => sum + total(cell.counts), 0)).toBe(scored.filter((row) => row.chamber === "house" && row.route === "democratic_incumbent_primary").length);
  });

  it("writes a primary record that sums to the scored seats on the 2026 ballot", () => {
    const value = buildSeatOutcomeLedger();
    const up = value.rows.filter((row) => row.score !== null && row.stage === "up_in_2026");
    const cells = value.primaryComparison.byChamberRoute;
    expect(cells.reduce((sum, cell) => sum + total(cell.counts), 0)).toBe(up.length);
    expect(cells.every((cell) => Object.keys(cell.counts).length === PRIMARY_STAGES.length)).toBe(true);
    // Every primary loss is counted, including the one a later nomination overtook, and is never also another stage.
    expect(cells.reduce((sum, cell) => sum + cell.counts.lost, 0)).toBe(up.filter((row) => row.primary.status === "lost").length);
    expect(up.filter((row) => row.primary.status === "lost" && row.outcome !== "incumbent_lost_primary").map((row) => row.seatLabel)).toEqual(["NC House 119"]);
    expect(cells.reduce((sum, cell) => sum + cell.counts.other_office, 0)).toBe(up.filter((row) => row.outcome === "incumbent_ran_for_other_office").length);
    expect(up.filter((row) => primaryStageOf(row) === "won").every((row) => row.primary.status === "won")).toBe(true);
    expect(primaryStageOf(value.rows.find((row) => row.seatLabel === "TN-09")!)).toBe("not_on_ballot");
    expect(primaryStageOf(value.rows.find((row) => row.seatLabel === "CO-01")!)).toBe("lost");
  });

  it("matches the pinned artifact", () => {
    expect(readSeatOutcomeLedger().packageSha256).toBe(buildSeatOutcomeLedger().packageSha256);
  });
});
