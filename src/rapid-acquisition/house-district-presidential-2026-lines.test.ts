import { describe, expect, it } from "vitest";

import { buildHouseDistrictPresidential2026Lines, parseCountySheet, parseDistrictSheet, readHouseDistrictPresidential2026Lines, REDRAWN_2026 } from "./house-district-presidential-2026-lines";

describe("2024 presidential vote by House district on the 2026 lines", () => {
  const value = buildHouseDistrictPresidential2026Lines();
  const row = (label: string) => value.rows.find((entry) => entry.districtLabel === label)!;

  it("closes over 435 districts and matches the pinned package", () => {
    expect(value.summary).toEqual({ districts: 435, redrawnStates: 9, changedDistricts: 145, harrisDistricts: 201, trumpDistricts: 234, medianMarginPercentagePoints: -4.51 });
    expect(readHouseDistrictPresidential2026Lines().packageSha256).toBe(value.packageSha256);
  });

  it("moves districts only in the nine states that voted on new lines", () => {
    expect([...new Set(value.rows.filter((entry) => entry.linesChanged).map((entry) => entry.stateCode))]).toEqual([...REDRAWN_2026]);
    expect(value.redrawnStates.map((state) => [state.stateCode, state.changedDistricts])).toEqual([["AL", 4], ["CA", 49], ["FL", 21], ["LA", 6], ["NC", 2], ["OH", 14], ["TN", 8], ["TX", 37], ["UT", 4]]);
    expect([row("UT-01").previousMarginPercentagePoints, row("UT-01").democraticMarginPercentagePoints]).toEqual([-20.04, 23.63]);
    expect([row("TN-09").previousMarginPercentagePoints, row("TN-09").democraticMarginPercentagePoints]).toEqual([43.4, -21.14]);
  });

  it("keeps Missouri on the 2022 map its general election used", () => {
    expect(value.rows.filter((entry) => entry.stateCode === "MO").map((entry) => entry.linesChanged)).toEqual(Array(8).fill(false));
  });

  it("covers every county of each redrawn state and stays within 103 votes of the Clerk's statewide count", () => {
    expect(value.redrawnStates.map((state) => state.counties)).toEqual([67, 58, 67, 64, 100, 88, 95, 254, 29]);
    expect(Math.max(...value.redrawnStates.flatMap((state) => [Math.abs(state.harrisMinusClerk), Math.abs(state.trumpMinusClerk)]))).toBe(103);
  });

  it("reads columns by header and rejects a printed margin the votes do not give", () => {
    const sheet = (margin: string) => ["Calculated by,,,,,,,,,", "District,Incumbent,Party,,2024,,,,,", ",,,,Harris,Trump,Total,Harris %,Trump %,Margin", `AK-AL,A,(R),,"40","50","100",40%,50%,${margin}`].join("\n");
    expect(() => parseDistrictSheet(sheet("-10.00%"))).toThrow("DISTRICT_COUNT:1");
    expect(() => parseDistrictSheet(sheet("-12.00%"))).toThrow("MARGIN_MISMATCH:AK-AL");
    expect(() => parseDistrictSheet(sheet("-10.00%").replace("Trump,Total", "Total,Trump"))).toThrow("COLUMN_MISSING:Trump");
  });

  it("groups county parts under their district total", () => {
    const parsed = parseCountySheet("UT", ["Calculated by,,,,,,", "CD,County,Harris,Trump,Total,Harris%,Trump%", '1,Salt Lake (pt.),"1,000",500,"1,600",,', '1 Total,,"1,000",500,"1,600",,', "2,Rich, 10 ,20,30,,", ",Cache,5,5,10,,", "2 Total,,15,25,40,,", "Grand Total,,1015,525,1640,,"].join("\n"));
    expect(parsed.get("UT-01")!.total).toEqual({ harris: 1000, trump: 500, total: 1600 });
    expect(parsed.get("UT-02")!.parts.map((part) => part.county)).toEqual(["Rich", "Cache"]);
  });
});
