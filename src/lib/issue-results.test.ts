import { describe, expect, it } from "vitest";

import { BALLOT_QUESTIONS, ballotQuestion } from "@/rapid-acquisition/ballot-questions";

import { harrisShare, issueResults, summariseIssues } from "./issue-results";
import type { SeatAnswer, SeatFacts } from "./seat-facts";

const seat = (id: string, margin: number | null, patch: Partial<SeatFacts> = {}): SeatFacts => ({
  id, label: id, stateCode: "MO", chamber: "state_house", holder: id, party: "Democratic", nextElection: 2028, score: null, rank: null, unscoredReason: null, general: null, generalReason: null, primary: null, primaryReason: null,
  president: margin === null ? null : { margin, quality: "published", harrisVotes: null, trumpVotes: null }, presidentReason: null, people: null, peopleReason: null, ...patch,
});
const answer = (id: string, share: number): SeatAnswer => ({ question: ballotQuestion(id), share, statewideShare: 50, votes: 1_000, quality: "measured" });
const resultFor = (rows: ReturnType<typeof summariseIssues>, id: string) => rows.find((row) => row.question.id === id)!;

describe("harrisShare", () => {
  it("is Harris's share of the votes for her or Trump when both are known", () => {
    expect(harrisShare({ margin: 99, quality: "published", harrisVotes: 600, trumpVotes: 400 })).toBe(60);
    expect(harrisShare({ margin: 0, quality: "measured", harrisVotes: 1, trumpVotes: 3 })).toBe(25);
  });

  it("falls back to half the margin above 50 when a count is missing", () => {
    expect(harrisShare({ margin: 10, quality: "published", harrisVotes: null, trumpVotes: null })).toBe(55);
    expect(harrisShare({ margin: -20, quality: "published", harrisVotes: 500, trumpVotes: null })).toBe(40);
    expect(harrisShare({ margin: 0, quality: "published", harrisVotes: 0, trumpVotes: 0 })).toBe(50);
  });
});

describe("summariseIssues on hand-made seats", () => {
  // Harris's share is 55, 45, 52 and 40 in the four seats; the answers are the share for the left's side of Amendment 3.
  const seats = [
    seat("S1", 10), seat("S2", -10, { party: "Republican" }), seat("S3", 4), seat("S4", -20, { party: "Republican" }), seat("S5", null), seat("S6", 30, { chamber: "state_senate" }), seat("S7", 30, { stateCode: "AZ" }),
  ];
  const shares: Record<string, readonly SeatAnswer[]> = { S1: [answer("MO-2024-3", 60)], S2: [answer("MO-2024-3", 52)], S3: [answer("MO-2024-3", 40), answer("MO-2024-a", 70)], S4: [answer("MO-2024-3", 45)], S5: [answer("MO-2024-3", 90)], S6: [answer("MO-2024-3", 90)], S7: [answer("AZ-2024-139", 80)] };
  const rows = summariseIssues(seats, (row) => shares[row.id] ?? []);

  it("returns every question once, in the order of the list, found or not", () => {
    expect(rows).toHaveLength(55);
    expect(rows.map((row) => row.question.id)).toEqual(BALLOT_QUESTIONS.map((question) => question.id));
    expect(rows.filter((row) => row.placed !== null).map((row) => row.question.id).sort()).toEqual(["AZ-2024-139", "MO-2024-3", "MO-2024-a"]);
  });

  it("counts the seats where the question and the presidential vote are both known", () => {
    // S5 has no presidential figure; S6 is a state senate seat outside Nebraska.
    expect(resultFor(rows, "MO-2024-3").placed).toEqual({ chamber: "state_house", seats: 4, wonBy: 2, harris: 2, crossover: 1, republicanHeld: 1, aheadOfHarris: 5 });
  });

  it("counts a seat as won where the left's side got more than half, a crossover where Trump carried it", () => {
    const placed = resultFor(rows, "MO-2024-3").placed!;
    expect(placed.wonBy).toBe(2);
    // S2: Trump carried it and the question won there, in a Republican's seat.
    expect(placed.crossover).toBe(1);
    expect(placed.republicanHeld).toBe(1);
  });

  it("sets the middle seat's result against Harris's share", () => {
    // 60 − 55, 52 − 45, 40 − 52 and 45 − 40: −12, 5, 5, 7 has the middle at 5.
    expect(resultFor(rows, "MO-2024-3").placed!.aheadOfHarris).toBe(5);
    expect(resultFor(rows, "MO-2024-a").placed).toMatchObject({ seats: 1, wonBy: 1, harris: 1, crossover: 0, republicanHeld: 0, aheadOfHarris: 70 - 52 });
  });

  it("gives the statewide share of the side that is counted", () => {
    expect(resultFor(rows, "MO-2024-3").statewideShare).toBe(51.6);
    // Arizona's Proposition 138 is counted by its no vote: 25.2% voted yes.
    expect(resultFor(rows, "AZ-2024-138").statewideShare).toBeCloseTo(74.8, 10);
  });

  it("leaves a question with no placed seats as null, not zero", () => {
    expect(resultFor(rows, "CA-2024-32").placed).toBeNull();
    expect(resultFor(rows, "MO-2024-3").question).toBe(ballotQuestion("MO-2024-3"));
  });

  it("takes the median of an even number of seats as the mean of the two in the middle", () => {
    const even = summariseIssues([seat("S1", 0), seat("S2", 0)], (row) => [answer("MO-2024-3", row.id === "S1" ? 60 : 53)]);
    expect(resultFor(even, "MO-2024-3").placed!.aheadOfHarris).toBe(((60 - 50) + (53 - 50)) / 2);
  });

  it("counts Nebraska's single chamber, which sits in its state senate", () => {
    const nebraska = summariseIssues([seat("N1", 10, { stateCode: "NE", chamber: "state_senate" }), seat("N2", 10, { stateCode: "NE", chamber: "state_house" }), seat("N3", 10, { stateCode: "TX", chamber: "state_senate" })], () => [answer("NE-2022-433", 60)]);
    expect(resultFor(nebraska, "NE-2022-433").placed).toMatchObject({ chamber: "state_senate", seats: 2 });
    expect(resultFor(nebraska, "MO-2024-3").placed).toBeNull();
  });

  it("uses a seat's Harris and Trump counts where it has them", () => {
    const counted = { ...seat("S1", 99), president: { margin: 99, quality: "published" as const, harrisVotes: 300, trumpVotes: 700 } };
    expect(resultFor(summariseIssues([counted], () => [answer("MO-2024-3", 40)]), "MO-2024-3").placed!.aheadOfHarris).toBe(10);
  });

  it("gives nothing for no seats", () => {
    expect(summariseIssues([], () => []).every((row) => row.placed === null)).toBe(true);
  });
});

describe("issueResults on the retained seats", () => {
  const rows = issueResults();

  it("returns all 55 questions once", () => {
    expect(rows).toHaveLength(55);
    expect(new Set(rows.map((row) => row.question.id)).size).toBe(55);
    expect(issueResults()).toBe(rows);
  });

  it("has no placed seats for Washington's three questions, whose precincts cannot be placed in its districts", () => {
    const washington = rows.filter((row) => row.question.stateCode === "WA");
    expect(washington.map((row) => row.question.id).sort()).toEqual(["WA-2024-2109", "WA-2024-2117", "WA-2024-2124"]);
    for (const row of washington) expect(row.placed, row.question.id).toBeNull();
  });

  it("places every other question, with counts that fit inside each other", () => {
    for (const row of rows.filter((entry) => entry.question.stateCode !== "WA")) {
      const placed = row.placed!;
      expect(placed, row.question.id).not.toBeNull();
      expect(placed.chamber, row.question.id).toBe(row.question.stateCode === "NE" ? "state_senate" : "state_house");
      expect(placed.seats, row.question.id).toBeGreaterThan(0);
      for (const count of [placed.wonBy, placed.harris]) expect(count, row.question.id).toBeLessThanOrEqual(placed.seats);
      for (const count of [placed.crossover, placed.republicanHeld]) expect(count, row.question.id).toBeLessThanOrEqual(placed.wonBy);
      expect(placed.aheadOfHarris, row.question.id).not.toBeNull();
    }
  });

  it("gives each question the side's statewide share", () => {
    for (const row of rows) expect(row.statewideShare, row.question.id).toBeCloseTo(row.question.counted === "yes" ? row.question.statewideYes : 100 - row.question.statewideYes, 10);
  });
});
