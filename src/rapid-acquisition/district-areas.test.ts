import { describe, expect, it } from "vitest";

import { NAMES_HEADER, parseDistrictAreas, PARTS_HEADER, readDistrictAreas, TOWN_STATES } from "./district-areas";

const NAMES = [NAMES_HEADER, "C36001|NY|Albany County|Albany County|100", "P3601000|NY|Albany|Albany city|60", "T3600110001|NY|Bethlehem|Bethlehem town|30"];
const PARTS = [PARTS_HEADER, "NY|C36001|P3601000|20|046|109|60", "NY|C36001|T3600110001|20|046|109|20", "NY|C36001|T3600110001|21|046|102|10", "NY|C36001||21|046|102|10"];
const parse = (names = NAMES, parts = PARTS) => parseDistrictAreas(`${names.join("\n")}\n`, `${parts.join("\n")}\n`);

describe("district areas", () => {
  it("reads counties, places and towns, and rows with no community", () => {
    const { areas, parts } = parse();
    expect([...areas.values()].map(({ kind }) => kind)).toEqual(["county", "place", "town"]);
    expect(areas.get("P3601000")).toEqual({ code: "P3601000", stateCode: "NY", name: "Albany", fullName: "Albany city", people: 60, kind: "place" });
    expect(parts[3]).toEqual({ stateCode: "NY", county: "C36001", community: "", congressional: "21", upper: "046", lower: "102", people: 10 });
  });

  it("refuses files whose people do not add up, or that name an area twice or not at all", () => {
    expect(() => parse(NAMES, PARTS.slice(0, -1))).toThrow("DISTRICT_AREAS_PEOPLE:C36001:90:100");
    expect(() => parse([...NAMES, NAMES[1]!])).toThrow("DISTRICT_AREAS_AREA_DUPLICATE:C36001");
    expect(() => parse(NAMES.slice(0, -1))).toThrow("DISTRICT_AREAS_AREA_UNNAMED");
    expect(() => parse([...NAMES, "X1|NY|A|A|1"])).toThrow("DISTRICT_AREAS_KIND:X1");
    expect(() => parse(NAMES, [...PARTS, "NY|C36001|20|046|109|60"])).toThrow("DISTRICT_AREAS_ROW");
    expect(() => parse(NAMES.slice(1))).toThrow("DISTRICT_AREAS_HEADER");
  });

  it("retains every state and DC with their 2020 census counts, and towns only where they govern", () => {
    const { areas, parts } = readDistrictAreas(), states = new Map<string, number>();
    for (const { stateCode, people } of parts) states.set(stateCode, (states.get(stateCode) ?? 0) + people);
    expect(states.size).toBe(51);
    expect([...states.values()].reduce((sum, people) => sum + people, 0)).toBe(331_449_281);
    expect([states.get("WY"), states.get("CA"), states.get("DC")]).toEqual([576_851, 39_538_223, 689_545]);
    expect(new Set([...areas.values()].filter(({ kind }) => kind === "town").map(({ stateCode }) => stateCode))).toEqual(TOWN_STATES);
  });

  it("has every congressional district, and at least the legislative districts that elect somebody", () => {
    const { parts } = readDistrictAreas();
    expect(new Set(parts.map(({ stateCode, congressional }) => `${stateCode}${congressional}`)).size).toBe(436);
    expect(new Set(parts.filter(({ stateCode }) => stateCode === "NY").map(({ upper }) => upper)).size).toBe(63);
    expect(new Set(parts.filter(({ stateCode }) => stateCode === "NE").map(({ lower }) => lower))).toEqual(new Set([""]));
  });
});
