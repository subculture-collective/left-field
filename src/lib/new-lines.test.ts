import { describe, expect, it } from "vitest";

import { cameFrom, flippedByLines, linesFor, newLinesCsv, newLinesRows, oldParts, voteBefore } from "./new-lines";
import { parseDelimited } from "./polling/csv";
import { seatFacts } from "./seat-facts";

const rows = newLinesRows(), row = (label: string) => rows.find((one) => one.label === label)!;

describe("seats on new district lines", () => {
  it("has every district, with or without a member, the largest change first", () => {
    expect(rows).toHaveLength(174);
    expect(rows.map(({ shift }) => Math.abs(shift))).toEqual(rows.map(({ shift }) => Math.abs(shift)).sort((left, right) => right - left));
    expect(rows.filter(({ seat }) => seat !== null).length).toBeGreaterThan(165);
    for (const { seat, president } of rows) if (seat) expect(seat.president).toEqual(president);
  });
  it("finds the districts that change sides", () => {
    expect(flippedByLines().map(({ label }) => label).sort()).toEqual(["MS House 22", "MS House 45", "MS House 68", "MS House 91", "MS Senate 2", "MS Senate 22", "MS Senate 34", "MS Senate 38", "MS Senate 45"]);
  });
  it("says where the people come from and how the vote changed", () => {
    const { lines, president } = row("MS House 68");
    expect(cameFrom(lines)).toBe("56% of its people lived in the old District 68, 23% in 67, 19% in 61 and 2% in 59.");
    expect(oldParts(lines)).toBe("56% in 68, 23% in 67, 19% in 61, 2% in 59");
    expect(voteBefore(lines, { president })).toBe("The old district voted for Harris by 33.1 points in 2024, the new one for Trump by 2.3 points.");
    expect(voteBefore({ ...lines, formerMargin: -2.2 }, { president })).toBe("Like the old district, it voted for Trump by 2.3 points in 2024.");
    expect(voteBefore({ ...lines, formerMargin: 0.1 }, { president: { ...president, margin: -0.1 } })).toBe("The old district voted for Harris by 0.1 points in 2024, the new one for Trump by 0.1 points.");
  });
  it("has no lines for a seat elsewhere", () => {
    expect(linesFor(seatFacts().find(({ label }) => label === "LA House 99")!)).toBeNull();
  });
  it("lists where the people come from in the download", () => {
    const [head, ...lines] = parseDelimited(newLinesCsv(rows), ","), at = (name: string): number => head!.indexOf(name), found = lines.find((line) => line[at("seat")] === "MS House 68")!;
    expect(found[at("harris_margin_2024_new_lines")]).toBe("-2.3");
    expect(found[at("from_districts")]).toMatch(/^68:\d+ 67:\d+ 61:\d+ 59:\d+$/);
    expect(lines.find((line) => line[at("seat")] === "MS Senate 34")).toBeDefined();
  });
});
