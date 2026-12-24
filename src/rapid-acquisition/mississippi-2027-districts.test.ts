import { describe, expect, it } from "vitest";

import { sumByDistrict } from "./divided-precincts";
import { readSourceLock } from "./intake/source-lock";
import { NEW_DISTRICTS, newLinesFor, parseMississippiPrecincts, readMississippiPrecincts } from "./mississippi-2027-districts";
import { marginOf, sideTotal } from "./precinct-vote-allocation";
import { readStateDistrictPresidential2024 } from "./state-district-presidential-2024";

describe("Mississippi's precincts", () => {
  it("divides a shared precinct by the adults who live in each district", () => {
    const [read] = parseMississippiPrecincts("COUNTY\tPRECINCT\tPLACED\tHARRIS\tTRUMP\tOTHER\tLOWER\tUPPER\nHinds\t42\t2023\t300\t100\t0\t67:300,68:100\t27:400\n");
    expect(read!.placedBy).toBe("2023");
    expect(sumByDistrict([read!], "lower").get("67")).toEqual({ votes: { democratic: 225, republican: 75, other: 0 }, mixedVotes: 75 });
    expect(sideTotal(sumByDistrict([read!], "upper").get("27")!.votes)).toBe(400);
  });

  it("adds up to the state's own count in both chambers, in every district of the new maps", () => {
    const precincts = readMississippiPrecincts(readSourceLock()), rows = readStateDistrictPresidential2024().rows.filter(({ stateCode }) => stateCode === "MS");
    expect(precincts.filter(({ placedBy }) => placedBy === "county").length).toBeLessThan(20);
    for (const [chamber, districts] of [["lower", 122], ["upper", 52]] as const) {
      const sums = [...sumByDistrict(precincts, chamber)], of = (side: "democratic" | "republican" | "other"): number => Math.round(sums.reduce((sum, [, { votes }]) => sum + votes[side], 0));
      expect(sums, chamber).toHaveLength(districts);
      expect([of("democratic"), of("republican"), of("other")], chamber).toEqual([466_667, 747_744, 13_596]);
      for (const [district, { votes }] of sums) expect(rows.find((row) => row.chamber === chamber && row.districtKey === district)?.democraticMarginPercentagePoints, `${chamber} ${district}`).toBeCloseTo(marginOf(votes), 1);
    }
  });
});

describe("the districts drawn in December 2026", () => {
  it("says where each district's people lived before", () => {
    expect(NEW_DISTRICTS).toHaveLength(174);
    const all = NEW_DISTRICTS.map(({ chamber, district }) => ({ chamber, ...newLinesFor("MS", chamber, district)! }));
    // Mississippi had 2,961,279 people in 2020.
    for (const chamber of ["lower", "upper"] as const) expect(all.filter((lines) => lines.chamber === chamber).reduce((sum, { people }) => sum + people, 0)).toBe(2_961_279);
    expect(newLinesFor("MS", "lower", "68")).toMatchObject({ adopted: "2026-12-11", changed: true, from: [{ district: "68" }, { district: "67" }, { district: "61" }, { district: "59" }] });
    expect(newLinesFor("MS", "lower", "24")).toMatchObject({ changed: false, moved: 0 });
  });
  it("knows of no other state", () => {
    expect(newLinesFor("LA", "lower", "68")).toBeNull();
    expect(newLinesFor("MS", "lower", "123")).toBeNull();
  });
});
