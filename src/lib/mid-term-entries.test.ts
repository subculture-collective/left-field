import { describe, expect, it } from "vitest";

import { seatCase } from "./area-shortlist";
import { contestWords, entryFor, entryTest, MID_TERM_ENTRIES } from "./mid-term-entries";
import { briefFindings } from "./seat-brief";
import { seatFactsFor } from "./seat-facts";

const NOW = new Date("2026-12-24T18:00:00Z"), seat = (id: string) => seatFactsFor(id)!, test = (id: string) => entryTest(seat(id));

describe("members who took their seat mid-term", () => {
  it("belongs to the holder it was written for, who missed the last primary on file", () => {
    for (const { seat: id, holder } of MID_TERM_ENTRIES) {
      expect(seat(id)?.holder, id).toBe(holder);
      expect(seat(id).primary?.share ?? null, id).toBeNull();
    }
    expect(entryFor({ id: "seat_state_va_lower_17_1", holder: "Somebody Else" })).toBeNull();
  });
  it("keeps every count within the votes cast, and the contests in order", () => {
    for (const { contests, holder } of MID_TERM_ENTRIES) {
      expect(contests.map(({ date }) => date), holder).toEqual(contests.map(({ date }) => date).sort());
      for (const { votes, total, next, source } of contests) { expect(source.url).toMatch(/^https:\/\//); if (votes !== null && total !== null) expect(votes + (next?.votes ?? 0), holder).toBeLessThanOrEqual(total); }
    }
  });
  it("puts a contest into words", () => {
    const [first, second] = entryFor(seat("seat_state_la_lower_100_1"))!.contests;
    expect(contestWords(first!)).toBe("reached the runoff of the special election, open to every party, on February 7, 2026 with 1,229 of 4,088 votes, second to Kenya Rounds’s 1,355 in a field of five");
    expect(contestWords(second!)).toBe("won the runoff on March 14, 2026 with 2,068 of 3,866 votes, 270 ahead of Kenya Rounds");
    expect(contestWords(entryFor(seat("seat_state_va_lower_11_1"))!.contests[0]!)).toBe("won the Democratic firehouse primary on December 16, 2025 in a field of five, 1,188 votes cast");
  });
  it("calls a narrow win an opening, and a party-run or lone one no test at all", () => {
    expect(test("seat_state_va_lower_17_1")).toEqual({ test: "close", text: "Garrett McGuire won the Democratic firehouse primary on December 28, 2025 with 801 of 2,356 votes, 54 ahead of Joy McManus in a field of four." });
    expect(test("seat_state_va_lower_23_1")!.test).toBe("alone");
    expect(test("seat_state_la_lower_92_1")!.test).toBe("alone");
    expect(test("seat_state_nj_upper_27_1")!.text).toBe("John McKeon was picked by a party meeting on August 24, 2023. No other Democrat has run against them on a ballot.");
    expect(test("seat_state_la_upper_3_1")!.test).toBe("won");
    expect(test("seat_house_ny_16_current")).toBeNull();
  });
  it("sorts those seats by it", () => {
    const group = (id: string) => seatCase(seat(id), NOW).group;
    expect([group("seat_state_va_lower_17_1"), group("seat_state_la_lower_97_1"), group("seat_state_va_lower_23_1"), group("seat_state_la_upper_3_1")]).toEqual(["look", "look", "untested", "leave"]);
    expect(briefFindings(seat("seat_state_va_lower_17_1")).join(" ")).toContain("54 ahead of Joy McManus in a field of four. They were not on the 2025 ballot.");
  });
});
