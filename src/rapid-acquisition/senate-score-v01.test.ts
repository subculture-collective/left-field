import { describe, expect, it } from "vitest";

import { readRetainedSource, readSourceLock } from "./intake/source-lock";
import { congressLegislatorsIdFor, FEDERAL_CASH_HOLD, readRefreshInputs } from "./refresh-inputs";
import { buildSenateScoreV01Projection, readSenateScoreV01Projection } from "./senate-score-v01";
import { STATE_LEGISLATIVE_PRIMARY_CONTEXT, type StateLegislativePrimaryContext } from "./state-legislative-primary-context";

type RosterTerm = { type: string; state: string; class: number; party: string; start: string; end: string; how?: string };

/** The day the alignment trackers were captured. A senator seated later is not in them. */
const ALIGNMENT_TRACKERS_AS_OF = "2026-08-04";

/**
 * The sitting senators in the retained Congress roster, read without the score
 * builder. The weekly refresh replaces that roster, so every count below comes
 * from it. A count typed into a test stops the refresh when a senator is sworn in.
 */
const lock = readSourceLock();
const senators = (JSON.parse(readRetainedSource(lock, congressLegislatorsIdFor(readRefreshInputs())).bytes.toString("utf8")) as { terms: RosterTerm[] }[])
  .map((person) => ({ ...person.terms.at(-1)!, terms: person.terms }))
  .filter((term) => term.type === "sen")
  .map((term) => ({ ...term, seatId: `seat_senate_${term.state.toLowerCase()}_${term.class}_current`, caucus: term.party === "Republican" ? "Republican" : "Democratic", electionYear: Number(term.end.slice(0, 4)) - (term.end.slice(5, 7) === "01" ? 1 : 0) }));
const caucusSize = (caucus: string): number => senators.filter((row) => row.caucus === caucus).length;

/** Seats whose holder sat in the Senate on a day. A re-elected senator counts; one who left and came back later does not. */
const seatsHeldBySenatorsOf = (day: string): Set<string> =>
  new Set(senators.filter((row) => row.terms.some((term) => term.type === "sen" && term.start <= day && term.end >= day)).map((row) => row.seatId));

describe("Senate score v0.1", () => {
  const value = buildSenateScoreV01Projection();
  const bySeat = new Map(value.rows.map((row) => [row.seatId, row]));

  it("closes over 100 seats with every input joined where retained", () => {
    const contested = new Set((JSON.parse(readRetainedSource(lock, STATE_LEGISLATIVE_PRIMARY_CONTEXT.id).bytes.toString("utf8")) as StateLegislativePrimaryContext).stateContext.map((row) => row.state));
    expect(senators).toHaveLength(100);
    expect(value.summary).toMatchObject({
      seats: 100,
      democraticCaucus: caucusSize("Democratic"),
      republicanCaucus: caucusSize("Republican"),
      upIn2026: senators.filter((row) => row.electionYear === 2026).length,
      stateContestationValues: senators.filter((row) => row.caucus === "Republican" && contested.has(row.state)).length,
    });
    expect(value.rows.map((row) => [row.seatId, row.caucus]).sort()).toEqual(senators.map((row) => [row.seatId, row.caucus]).sort());
    // King and Sanders both caucus with Democrats and are the only Independents a roster may hold without a ruling here.
    expect(value.rows.filter((row) => row.incumbentParty === "Independent").every((row) => ["ME", "VT"].includes(row.stateCode) && row.caucus === "Democratic")).toBe(true);
    expect(value.rows.every((row) => row.route === (row.caucus === "Democratic" ? "democratic_incumbent_primary" : "republican_fringe_general"))).toBe(true);
  });

  it("measures alignment for every Democratic-caucus senator the trackers could cover", () => {
    expect(value.rows.filter((row) => row.caucus === "Republican" && row.alignmentGap !== null)).toEqual([]);
    const unmeasured = value.rows.filter((row) => row.caucus === "Democratic" && row.alignmentGap === null);
    const covered = seatsHeldBySenatorsOf(ALIGNMENT_TRACKERS_AS_OF);
    expect(unmeasured.filter((row) => covered.has(row.seatId)).map((row) => row.officialName)).toEqual([]);
  });

  it("leaves cash empty only where the held FEC snapshot has no Senate committee for the senator", () => {
    for (const row of value.rows) expect(row.cashOnHand === null, `${row.seatLabel} ${row.officialName}`).toBe(row.fecCandidateId === null);
    // A senator elected before the hold filed with the FEC, so only an appointee or a senator seated after it may be missing.
    const seated = seatsHeldBySenatorsOf(FEDERAL_CASH_HOLD.asOf);
    expect(value.rows.filter((row) => row.cashOnHand === null && !row.appointed && seated.has(row.seatId)).map((row) => row.seatLabel)).toEqual([]);
  });

  it("holds cash at the last FEC snapshot before the 2026 general", () => {
    expect(value.parents).toContainEqual({ id: FEDERAL_CASH_HOLD.fecCandidateSummaryId, packageSha256: null });
    expect(value.rows.every((row) => row.financeCoverageThrough === null || row.financeCoverageThrough < FEDERAL_CASH_HOLD.asOf)).toBe(true);
  });

  it("derives the next election from the term end and the appointment flag", () => {
    for (const row of senators) expect(bySeat.get(row.seatId), row.seatId).toMatchObject({ appointed: row.how === "appointment", nextElectionYear: row.electionYear, termEnd: row.end });
    // A term that ends in January was decided the November before.
    expect(value.rows.filter((row) => row.termEnd === "2029-01-03").every((row) => row.nextElectionYear === 2028)).toBe(true);
  });

  it("matches the pinned projection and reads back through the lock", () => {
    expect(readSenateScoreV01Projection().packageSha256).toBe(value.packageSha256);
  });
});
