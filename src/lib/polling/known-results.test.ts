import { describe, expect, it } from "vitest";

import { seatFacts, seatFactsFor, type SeatAnswer, type SeatContest, type SeatFacts, type SeatGeneral } from "@/lib/seat-facts";
import { BALLOT_QUESTIONS, QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";

import { knownResults } from "./known-results";

const seat = (patch: Partial<SeatFacts> = {}): SeatFacts => ({
  id: "seat_test", label: "NY-14", stateCode: "NY", chamber: "house", holder: "Holder", party: "Democratic", nextElection: 2028, score: null, rank: null, unscoredReason: null, general: null, generalReason: null, primary: null, primaryReason: null,
  president: null, presidentReason: null, people: null, peopleReason: null, ...patch,
});
const general = (patch: Partial<SeatGeneral> = {}): SeatGeneral => ({
  kind: "general", year: 2024, date: "2024-11-05", contested: true, share: 60, lead: 1_000, holderVotes: 6_000, totalVotes: 10_000, won: true, places: 1, holderReason: null, democraticMargin: 20, democrats: 1, republicans: 1, democraticVotes: 6_000, note: null, winner: null, page: null, ...patch,
} satisfies SeatContest & Partial<SeatGeneral>);
const answer = (question: SeatAnswer["question"], share = 60, quality: SeatAnswer["quality"] = "measured"): SeatAnswer => ({ question, share, statewideShare: 50, votes: 1_000, quality });
const question = (id: string) => BALLOT_QUESTIONS.find((entry) => entry.id === id)!;
const rowsOf = (facts: SeatFacts) => knownResults(facts, []);

describe("knownResults on the retained seats", () => {
  it("has no last-general row for CA-12, where two Democrats ran", () => {
    const ids = knownResults(seatFactsFor("seat_house_ca_12_current")!).map((row) => row.id);
    expect(ids[0]).toBe("president-2024");
    expect(ids).not.toContain("last-general");
    expect(ids).toEqual(expect.arrayContaining(["CA-2024-3", "CA-2024-32", "CA-2022-1"]));
  });

  it("has a last-general row for NY-14, with the Democrat's share of the votes", () => {
    const rows = knownResults(seatFactsFor("seat_house_ny_14_current")!);
    expect(rows.map((row) => row.id)).toEqual(["president-2024", "last-general", "NY-2024-1"]);
    expect(rows[0]).toMatchObject({ result: "Harris 65.9%, Trump 34.1%", from: "Of the votes for the two of them" });
    expect(rows[1]).toEqual({ id: "last-general", ask: "In the 2026 election for this seat, did you vote for the Democrat, the Republican, someone else, or did you not vote?", result: "Democrat 78.4%", from: "Of 143,212 votes for the seat" });
  });

  it("has no doubled full stop in any seat's question, result or source", () => {
    for (const row of seatFacts()) for (const known of knownResults(row)) for (const [field, text] of Object.entries(known)) expect(text, `${row.id} ${known.id} ${field}`).not.toContain("..");
  });

  it("has no empty text and a unique id in every row", () => {
    for (const row of seatFacts().filter((_, index) => index % 7 === 0)) {
      const rows = knownResults(row);
      expect(new Set(rows.map((known) => known.id)).size, row.id).toBe(rows.length);
      for (const known of rows) for (const text of Object.values(known)) expect(text.trim().length, `${row.id} ${known.id}`).toBeGreaterThan(0);
    }
  });
});

describe("knownResults on hand-made seats", () => {
  it("gives nothing for a seat with no figure at all", () => {
    expect(rowsOf(seat())).toEqual([]);
  });

  it("gives Harris's share of the two-party vote from the counts, or from the margin when a count is missing", () => {
    expect(rowsOf(seat({ president: { margin: 5, quality: "published", harrisVotes: 600, trumpVotes: 400 } }))[0]!.result).toBe("Harris 60.0%, Trump 40.0%");
    expect(rowsOf(seat({ president: { margin: 20, quality: "published", harrisVotes: null, trumpVotes: null } }))[0]!.result).toBe("Harris 60.0%, Trump 40.0%");
  });

  it("says when the presidential vote is an estimate", () => {
    expect(rowsOf(seat({ president: { margin: 20, quality: "estimate", harrisVotes: null, trumpVotes: null } }))[0]!.from).toBe("Of the votes for the two of them. An estimate from precinct returns");
    expect(rowsOf(seat({ president: { margin: 20, quality: "measured", harrisVotes: null, trumpVotes: null } }))[0]!.from).toBe("Of the votes for the two of them");
  });

  it("gives the last general only for one place with a Democrat's votes and a margin", () => {
    expect(rowsOf(seat({ general: general() }))[0]).toMatchObject({ id: "last-general", result: "Democrat 60.0%", from: "Of 10,000 votes for the seat" });
    expect(rowsOf(seat({ general: general({ democraticVotes: null }) }))).toEqual([]);
    expect(rowsOf(seat({ general: general({ democraticMargin: null }) }))).toEqual([]);
    expect(rowsOf(seat({ general: general({ places: 2 }) }))).toEqual([]);
    expect(rowsOf(seat({ general: general({ totalVotes: null }) }))).toEqual([]);
  });

  it("asks about the year of the election and carries its note without a doubled stop", () => {
    const row = rowsOf(seat({ general: general({ year: 2022, note: "California has redrawn its districts." }) }))[0]!;
    expect(row.ask).toContain("In the 2022 election for this seat");
    expect(row.from).toBe("Of 10,000 votes for the seat. California has redrawn its districts");
    expect(rowsOf(seat({ general: general({ note: "No stop at the end" }) }))[0]!.from).toBe("Of 10,000 votes for the seat. No stop at the end");
  });

  it("gives a yes or no result for the side that is counted, with the topic and what the voters stood for", () => {
    const yes = question("MO-2024-3"), no = question("AZ-2024-138");
    expect(knownResults(seat(), [answer(yes, 61.25)])[0]).toEqual({ id: "MO-2024-3", ask: expect.any(String), result: "61.3% yes", from: `Abortion. 61.3% voted ${yes.stand}` });
    expect(knownResults(seat(), [answer(no, 74)])[0]).toMatchObject({ result: "74.0% no", from: `${QUESTION_TOPICS.wages}. 74.0% voted ${no.stand}` });
    expect(knownResults(seat(), [answer(yes, 60, "estimate")])[0]!.from).toBe(`Abortion. 60.0% voted ${yes.stand}. An estimate from precinct returns`);
  });

  it("lists the president, then the general, then each answer in the order given", () => {
    const rows = knownResults(seat({ president: { margin: 10, quality: "published", harrisVotes: null, trumpVotes: null }, general: general() }), [answer(question("MO-2024-a")), answer(question("MO-2024-3"))]);
    expect(rows.map((row) => row.id)).toEqual(["president-2024", "last-general", "MO-2024-a", "MO-2024-3"]);
  });
});

describe("the question each ballot measure asks", () => {
  const rows = knownResults(seat(), BALLOT_QUESTIONS.map((entry) => answer(entry, 61.3)));

  it("asks about all 55 measures", () => {
    expect(rows).toHaveLength(55);
  });

  it("asks yes, no or did not vote, in the same words for every measure", () => {
    for (const row of rows) expect(row.ask, row.id).toMatch(/ Did you vote yes, vote no, or not vote on it\?$/);
  });

  it("says what a yes vote did, in the measure's own terms, with the year and name", () => {
    for (const [index, entry] of BALLOT_QUESTIONS.entries()) {
      const effect = `${entry.yesMeant.charAt(0).toLowerCase()}${entry.yesMeant.slice(1)}`;
      expect(rows[index]!.ask, entry.id).toBe(`In ${entry.year}, ${entry.name} asked voters to ${effect}. Did you vote yes, vote no, or not vote on it?`);
    }
  });

  it("does not lean: nothing in the question says what the left wanted or how the district voted", () => {
    for (const [index, entry] of BALLOT_QUESTIONS.entries()) {
      expect(rows[index]!.ask, entry.id).not.toContain(entry.stand);
      expect(rows[index]!.ask, entry.id).not.toContain("61.3");
      expect(rows[index]!.ask, entry.id).not.toMatch(/\b(supported|opposed|progressive|conservative)\b/i);
    }
  });
});
