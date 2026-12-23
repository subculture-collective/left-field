import { describe, expect, it } from "vitest";

import { seatFacts } from "./seat-facts";
import { findSeats, parseSeatQuery } from "./seat-finder";
import { searchSeats, searchWords } from "./seat-search";

const labels = (text: string, limit = 5): string[] => searchSeats(text, limit).map((seat) => seat.label);

describe("searchSeats", () => {
  it.each(["NY-14", "ny14", "ny 14", "New York 14"])("finds NY-14 from “%s”", (text) => { expect(labels(text)[0]).toBe("NY-14"); });
  it("reads a district number whole and ignores a leading zero", () => {
    expect(labels("OH-9")[0]).toBe("OH-09");
    expect(labels("NY House 5", 50).every((label) => Number(/\d+/.exec(label)?.[0]) === 5)).toBe(true);
  });
  it("finds a holder without accents or capitals, and an office in a state", () => {
    expect(labels("ocasio cortez")).toEqual(["NY-14"]);
    expect(searchSeats("texas state senate", 5).every((seat) => seat.stateCode === "TX" && seat.chamber === "state_senate")).toBe(true);
  });
  it("returns nothing for an empty or unknown search", () => { expect(searchSeats("  ", 5)).toEqual([]); expect(searchSeats("zzzzqq", 5)).toEqual([]); });
  it("breaks letters from digits", () => { expect(searchWords("TX House049B")).toEqual(["tx", "house", "049b"]); expect(searchWords("Peña")).toEqual(["pena"]); });
  it("gives the finder the same reach", () => { expect(findSeats(seatFacts(), parseSeatQuery({ q: "ny 14" })).map(({ seat }) => seat.label)).toContain("NY-14"); });
});
