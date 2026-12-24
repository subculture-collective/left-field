import { describe, expect, it } from "vitest";

import { MASSACHUSETTS_QUESTIONS } from "@/rapid-acquisition/ballot-questions";

import { ADVISORY_VOTES, advisoryDemands, advisoryFor, advisoryShare, massachusettsCounts, massachusettsStatewide } from "./massachusetts-questions";
import { answersForSeat, seatFacts, seatFactsFor } from "./seat-facts";

const seats = seatFacts().filter(({ stateCode }) => stateCode === "MA");

describe("how Massachusetts districts voted on ballot questions", () => {
  it("adds up to the state in the senate and in the U.S. House, whose seats are all filled", () => {
    for (const { question, yes, no } of massachusettsStatewide()) for (const chamber of ["state_senate", "house"]) {
      const own = seats.filter((seat) => seat.chamber === chamber).map((seat) => massachusettsCounts(seat.id).find((count) => count.question.id === question.id)!);
      expect([own.reduce((sum, row) => sum + row.yes, 0), own.reduce((sum, row) => sum + row.no, 0)], `${question.id} ${chamber}`).toEqual([yes, no]);
    }
  });

  it("matches the statewide share in the question list", () => {
    for (const { question, yes, no } of massachusettsStatewide()) expect(Math.round((1000 * yes) / (yes + no)) / 10, question.id).toBe(question.statewideYes);
  });

  it("gives every seat all thirteen answers, newest first", () => {
    for (const seat of seats) {
      const answers = answersForSeat(seat);
      expect(answers.map(({ question }) => question.id).sort(), seat.label).toEqual(MASSACHUSETTS_QUESTIONS.map(({ id }) => id).sort());
      expect(answers.map(({ question }) => question.year), seat.label).toEqual([...answers.map(({ question }) => question.year)].sort((left, right) => right - left));
    }
  });

  it("counts the no votes where no is the left's side", () => {
    const cambridge = answersForSeat(seatFactsFor("seat_state_ma_lower_25th-middlesex_1")!), of = (id: string): number => cambridge.find(({ question }) => question.id === id)!.share;
    expect(of("MA-2026-1")).toBe(90.8);
    expect(of("MA-2026-5")).toBeGreaterThan(70);
  });

  it("keeps what a district told its representative beside that district only", () => {
    expect(advisoryFor("seat_state_ma_lower_25th-middlesex_1").map((vote) => [vote.year, advisoryShare(vote)])).toEqual([[2026, 86.4], [2022, 85.1], [2022, 94.2]]);
    expect(advisoryFor("seat_state_ma_lower_26th-middlesex_1")).toEqual([]);
    for (const { seat, district } of ADVISORY_VOTES) if (seat) expect(seatFactsFor(seat)!.label).toContain(district.split(",")[0]);
  });

  it("groups the same demand across years", () => {
    const [first] = advisoryDemands();
    expect(first).toMatchObject({ stand: "for single-payer health care", years: [2022, 2024, 2026], won: 31 });
    expect(first!.votes).toHaveLength(31);
    expect(first!.low).toBeGreaterThan(50);
  });
});
