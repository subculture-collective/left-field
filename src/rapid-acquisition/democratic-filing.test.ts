import { describe, expect, it } from "vitest";

import { democraticFiling, democraticFilingIndex } from "./democratic-filing";
import type { PrimarySystem, StatePrimaryContest, StatePrimaryResults2026 } from "./state-primary-results-2026";

type Line = Readonly<{ name: string; writeIn?: boolean }>;
const contest = (stateCode: string, district: string, party: "Democratic" | "Republican" | null, candidates: readonly Line[], extra: Partial<StatePrimaryContest> = {}): StatePrimaryContest =>
  ({ stateCode, office: "state_lower", district, party, system: "partisan", special: false, candidates: candidates.map((line) => ({ votes: 1, writeIn: false, ...line })), ...extra }) as unknown as StatePrimaryContest;
const results = (states: Readonly<Record<string, PrimarySystem>>, contests: readonly StatePrimaryContest[]): Pick<StatePrimaryResults2026, "states" | "contests"> =>
  ({ states: Object.entries(states).map(([stateCode, system]) => ({ stateCode, system })), contests }) as unknown as Pick<StatePrimaryResults2026, "states" | "contests">;
const seat = (stateCode: string, district: string) => ({ stateCode, office: "state_lower" as const, district });

describe("democraticFiling", () => {
  it("reads a named Democratic line as a filer and its absence as none, where both parties' primaries are retained", () => {
    const index = democraticFilingIndex(results({ AA: "partisan" }, [
      contest("AA", "1", "Democratic", [{ name: "Ann Lee" }]),
      contest("AA", "1", "Republican", [{ name: "Bo Cruz" }]),
      contest("AA", "2", "Republican", [{ name: "Cy Moss" }]),
      contest("AA", "3", "Democratic", [{ name: "Other write-ins", writeIn: true }]),
      contest("AA", "3", "Republican", [{ name: "Di Park" }]),
    ]));
    expect(democraticFiling(index, seat("AA", "1"))).toBe("democrat_filed");
    expect(democraticFiling(index, seat("AA", "2"))).toBe("no_democrat_filed");
    // An unnamed write-in line is not a filer.
    expect(democraticFiling(index, seat("AA", "3"))).toBe("no_democrat_filed");
    // A district with no contest at all is a gap in the file, not evidence.
    expect(democraticFiling(index, seat("AA", "4"))).toBe("unknown");
  });

  it("drops a Democratic line held by the Republican candidate, as with cross-party write-ins", () => {
    const index = democraticFilingIndex(results({ VT: "partisan" }, [
      contest("VT", "1", "Democratic", [{ name: "Robert J. Smith Jr." }]),
      contest("VT", "1", "Republican", [{ name: "Robert Smith" }]),
      contest("VT", "2", "Democratic", [{ name: "Robert Smith" }, { name: "Eve Hart" }]),
      contest("VT", "2", "Republican", [{ name: "Robert Smith" }]),
    ]));
    expect(democraticFiling(index, seat("VT", "1"))).toBe("no_democrat_filed");
    expect(democraticFiling(index, seat("VT", "2"))).toBe("democrat_filed");
  });

  it("reads an absent district as no filer when only Democratic primaries are retained for the office", () => {
    const index = democraticFilingIndex(results({ OH: "partisan" }, [contest("OH", "1", "Democratic", [{ name: "Ann Lee" }])]));
    expect(democraticFiling(index, seat("OH", "2"))).toBe("no_democrat_filed");
  });

  it("never guesses for missing, partial or all-party primaries, offices without Democratic primaries, or specials", () => {
    const index = democraticFilingIndex(results({ NH: "partisan", WA: "top_two", RR: "partisan", SS: "partisan", NE: "partisan" }, [
      contest("NH", "1", "Republican", [{ name: "Bo Cruz" }]),
      contest("WA", "1", null, [{ name: "Bo Cruz" }], { system: "top_two" }),
      contest("RR", "1", "Republican", [{ name: "Bo Cruz" }]),
      contest("SS", "1", "Democratic", [{ name: "Ann Lee" }], { special: true }),
      contest("SS", "1", "Republican", [{ name: "Bo Cruz" }]),
      contest("NE", "1", null, [{ name: "Bo Cruz" }], { system: "top_two" }),
      contest("NE", "2", "Democratic", [{ name: "Ann Lee" }]),
    ]));
    expect(democraticFiling(index, seat("ZZ", "1"))).toBe("unknown");
    expect(democraticFiling(index, seat("NH", "1"))).toBe("unknown");
    expect(democraticFiling(index, seat("WA", "1"))).toBe("unknown");
    expect(democraticFiling(index, seat("RR", "1"))).toBe("unknown");
    // A special primary is not the seat's regular contest, so it neither counts as a filer nor as an office retained.
    expect(democraticFiling(index, seat("SS", "1"))).toBe("unknown");
    // An all-party contest inside a partisan state stays unknown.
    expect(democraticFiling(index, seat("NE", "1"))).toBe("unknown");
  });
});
