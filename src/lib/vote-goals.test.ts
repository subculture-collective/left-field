import { describe, expect, it } from "vitest";

import { seatFacts, seatFactsFor, type SeatFacts } from "./seat-facts";
import { goalBases, goalPage, goalsCsv, spreadCentral, voteGoals } from "./vote-goals";

const place = (name: string, cast: number, votes: number, within = "A", central = false) => ({ name, area: within, within, cast, votes, central });
const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);
const seat = (test: (one: SeatFacts) => boolean): SeatFacts => { const found = seatFacts().find(test); if (!found) throw new Error("no such seat"); return found; };

describe("vote goals by precinct", () => {
  it("adds up to the votes needed and keeps the precincts in order of strength", () => {
    const { rows, past } = voteGoals([place("1", 100, 80), place("2", 100, 50), place("3", 400, 80), place("4", 0, 0)], 1200, 601), by = new Map(rows.map((row) => [row.name, row]));
    expect(total(rows.map(({ goal }) => goal))).toBe(601); expect(past).toBeCloseTo(35);
    expect(by.get("1")!.goalShare).toBeGreaterThan(by.get("2")!.goalShare); expect(by.get("2")!.goalShare).toBeGreaterThan(by.get("3")!.goalShare);
    expect(by.get("4")!.goal).toBe(0); for (const { goal, expected } of rows) expect(goal).toBeLessThanOrEqual(Math.ceil(expected));
    expect(rows.at(-1)!.running).toBeCloseTo(100); expect(rows.map(({ goal }) => goal)).toEqual([...rows.map(({ goal }) => goal)].sort((left, right) => right - left));
  });
  it("asks every precinct for the same share where nobody's votes set them apart", () => {
    const { rows } = voteGoals([place("1", 300, 150), place("2", 100, 50)], 800, 200);
    expect(rows.map(({ goal, goalShare }) => [goal, Math.round(goalShare)])).toEqual([[150, 25], [50, 25]]);
  });
  it("shares a county's early votes over that county's precincts", () => {
    const { places, spread } = spreadCentral([place("1", 60, 30), place("2", 40, 30), place("Early", 100, 80, "A", true), place("3", 100, 10, "B"), place("Mail", 30, 15, "C", true)]);
    expect(total(places.map(({ cast }) => cast))).toBeCloseTo(330); expect(total(places.map(({ votes }) => votes))).toBeCloseTo(165); expect(spread).toBeCloseTo(130 / 3.3);
    expect(places[0]!.cast).toBeCloseTo(60 + 60 + 9); expect(places[2]!.cast).toBeCloseTo(100 + 15);
  });
  it("starts from the candidate of the left, then from the seat's own runner-up", () => {
    expect(goalBases(seatFactsFor("seat_state_ny_lower_53_1")!, "primary").bases[0]!.who).toBe("Zohran Mamdani");
    const own = seat(({ stateCode, chamber, primary }) => stateCode === "MD" && chamber === "house" && primary?.contested === true), { bases } = goalBases(own, "primary");
    expect(bases[0]!.who).not.toBeNull(); expect(bases.at(-1)!.id).toBe("level");
  });
  it("reads what a reader puts in and says what is wrong with it", () => {
    const one = seatFactsFor("seat_state_ny_lower_53_1")!, page = goalPage(one, { race: "primary", turnout: "12,000", votes: "6001", from: "level" });
    expect([page.turnout, page.needed, page.base?.id, page.turnoutFrom]).toEqual([12000, 6001, "level", null]); expect(total(page.goals!.rows.map(({ goal }) => goal))).toBe(6001);
    expect(goalPage(one, { turnout: "500", votes: "500" })).toMatchObject({ goals: null, problem: expect.stringContaining("fewer") });
    const ignored = goalPage(one, { turnout: "-5", votes: "many", from: "nobody" }), plain = goalPage(one, {}); expect([ignored.turnout, ignored.needed, ignored.base?.id]).toEqual([plain.turnout, plain.needed, plain.base?.id]);
    const lines = goalsCsv(page).trim().split(/\r?\n/); expect(lines).toHaveLength(page.goals!.rows.length + 1);
  });
  it("splits every seat's goal exactly, or says why it cannot", () => {
    let split = 0;
    for (const one of seatFacts().filter((_, index) => index % 9 === 0)) for (const race of ["primary", "general"]) {
      const page = goalPage(one, { race });
      if (!page.goals) { expect(page.base ? page.problem : page.reason, one.id).toBeTruthy(); continue; }
      split += 1; expect(total(page.goals.rows.map(({ goal }) => goal)), `${one.id} ${race}`).toBe(page.needed);
      expect(page.goals.rows.every(({ goal, goalShare, pastShare }) => goal >= 0 && Number.isFinite(goalShare) && Number.isFinite(pastShare)), one.id).toBe(true); expect(page.goals.half, one.id).toBeGreaterThan(0);
    }
    expect(split).toBeGreaterThan(300);
  });
});
