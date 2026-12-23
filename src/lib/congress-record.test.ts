import { describe, expect, it } from "vitest";

import { BALLOT_QUESTIONS } from "@/rapid-acquisition/ballot-questions";
import { MEMBER_RECORD_ISSUES } from "@/rapid-acquisition/member-records";

import { billCounts, leavingCongress, leftCongress, recordForSeat, signedOn, signedShare, signedSince, standingAmongPeers, standingWords, WAGE_QUESTIONS, wageGaps } from "./congress-record";
import { seatFacts, seatFactsFor } from "./seat-facts";

const seats = seatFacts(), federal = seats.filter(({ chamber }) => chamber === "house" || chamber === "senate");
const seat = (id: string) => seatFactsFor(id)!;

describe("what members of Congress signed", () => {
  it("counts only bills that were open to the member", () => {
    for (const row of federal) {
      const found = recordForSeat(row);
      if (!found) continue;
      const marks = MEMBER_RECORD_ISSUES.map(({ id }) => signedOn(found.record, id));
      expect(found.signed, row.label).toBe(marks.filter((mark) => mark === "yes").length);
      expect(found.open, row.label).toBe(marks.filter((mark) => mark !== null).length);
      expect(found.signed, row.label).toBeLessThanOrEqual(found.open);
      for (const { id } of MEMBER_RECORD_ISSUES) expect(signedSince(found.record, id) !== null, `${row.label} ${id}`).toBe(signedOn(found.record, id) === "yes");
    }
  });

  it("has no record for state offices", () => {
    const state = seats.find(({ chamber }) => chamber === "state_house")!, governor = seats.find(({ chamber }) => chamber === "governor")!;
    expect([recordForSeat(state), signedShare(state), leftCongress(state), leavingCongress(state), recordForSeat(governor)]).toEqual([null, null, null, false, null]);
  });

  it("says a seat is vacant when Congress no longer lists its holder", () => {
    for (const row of federal) expect(leftCongress(row) === null, row.label).toBe(recordForSeat(row) !== null);
  });

  it("adds each bill up to the members it was open to", () => {
    const rows = federal.flatMap((row) => recordForSeat(row) ?? []);
    for (const { issue, democrats, republicans, safeUnsigned } of billCounts(seats)) {
      expect(democrats.signed + democrats.unsigned + republicans.signed + republicans.unsigned, issue.id).toBe(rows.filter(({ record }) => signedOn(record, issue.id) !== null).length);
      expect(safeUnsigned, issue.id).toBeLessThanOrEqual(democrats.unsigned);
    }
  });

  it("compares a House Democrat with others in seats as safe, out of the same number of bills", () => {
    const latimer = standingAmongPeers(seat("seat_house_ny_16_current"), seats)!;
    expect(latimer.safe).toBe(true);
    expect(latimer.middle).toBeGreaterThan(latimer.signed);
    expect(latimer.middle).toBeLessThanOrEqual(latimer.open);
    expect(standingWords({ signed: 3, open: 18, middle: 11, peers: 70, safe: true }, "A. Member")).toBe("A. Member has signed 3 of the 18 bills Left Field follows. The middle House Democrat in a district Harris carried by 30 or more has signed 11.");
    expect(standingAmongPeers(federal.find(({ chamber, party }) => chamber === "house" && party === "Republican")!, seats)).toBeNull();
    expect(standingAmongPeers(federal.find(({ chamber }) => chamber === "senate")!, seats)).toBeNull();
  });

  it("pairs the wage bill only with minimum-wage questions the higher side won", () => {
    const known = new Set(BALLOT_QUESTIONS.map(({ id }) => id));
    for (const id of WAGE_QUESTIONS) expect(known.has(id), id).toBe(true);
    const gaps = wageGaps(seats);
    expect(gaps.length).toBeGreaterThan(0);
    for (const { seat: row, answer } of gaps) {
      expect(answer.share, row.label).toBeGreaterThan(50);
      expect(answer.question.stand, row.label).toMatch(/wage/);
      expect(signedOn(recordForSeat(row)!.record, "raise-the-wage"), row.label).toBe("no");
      expect(leavingCongress(row), row.label).toBe(false);
    }
  });
});
