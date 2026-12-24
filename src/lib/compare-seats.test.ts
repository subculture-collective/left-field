import { describe, expect, it } from "vitest";

import { comparedSeat, compareHref, parseSeatChoice, standouts } from "./compare-seats";
import { seatFactsFor } from "./seat-facts";

const row = (id: string) => comparedSeat(seatFactsFor(id)!), day = (date: string): string => date;

describe("parseSeatChoice", () => {
  const known = (id: string): boolean => /^s\d$/.test(id);
  it("reads repeated and comma-separated seats once each", () => { expect(parseSeatChoice(["s1", "s2,s1"], known)).toEqual({ ids: ["s1", "s2"], dropped: 0, unknown: 0 }); expect(parseSeatChoice(undefined, known).ids).toEqual([]); });
  it("counts what does not fit and what does not exist", () => { expect(parseSeatChoice("s1,s2,s3,s4,s5,s6,nope", known)).toEqual({ ids: ["s1", "s2", "s3", "s4"], dropped: 2, unknown: 1 }); });
  it("writes an address it can read back", () => { const params = new URL(compareHref(["s1", "s2"]), "https://x.test").searchParams; expect(parseSeatChoice(params.getAll("seats"), known).ids).toEqual(["s1", "s2"]); expect(compareHref([])).toBe("/compare"); });
});

describe("standouts", () => {
  it("names the seat with the fewest votes to win and the race that takes them", () => {
    const seats = [row("seat_house_ny_13_current"), row("seat_state_ny_lower_57_1")], needed = seats[1]!.races[0]!.rows[0]!.votesToWin;
    expect(standouts(seats, day)[0]).toBe(`NY House 57 takes the fewest votes to win: ${needed.toLocaleString("en-US")}, in the primary.`);
  });
  it("says nothing for one seat, and nothing about a fact only one seat has", () => {
    expect(standouts([row("seat_house_ny_13_current")], day)).toEqual([]);
    const maryland = row("seat_state_md_lower_26_1");
    expect(maryland.shared).toBe(true);
    expect(standouts([row("seat_house_ny_13_current"), maryland], day).join(" ")).not.toContain("fewest votes");
  });
  it("compares the vote for the left's candidate only within one primary", () => {
    const all = (...ids: string[]) => standouts(ids.map(row), day).join(" ");
    expect(all("seat_state_ny_lower_53_1", "seat_state_ny_lower_57_1")).toContain("NY House 53 voted most for Zohran Mamdani, whom Bernie Sanders endorsed, in the 2025 primary: 75%.");
    expect(all("seat_state_ny_lower_53_1", "seat_house_ma_07_current")).not.toContain("voted most for");
  });
  it("leaves out a fact on which every seat is level", () => { const one = row("seat_house_ny_13_current"); expect(standouts([one, { ...one }], day)).toEqual([]); });
});
