import { describe, expect, it } from "vitest";

import { byDistrict, countiesWithoutParties, isCentralName, parsePrecincts, precinctsText, readDistrictPrecincts, type PrecinctRecord } from "./district-precincts";
import type { SideVotes } from "./precinct-vote-allocation";

const votes = (democratic: number, republican: number, other = 0): SideVotes => ({ democratic, republican, other });
const record = (patch: Partial<PrecinctRecord>): PrecinctRecord => ({ county: "42001", place: "ADAMS", precinct: "10", central: false, president: votes(100, 50, 2), shares: { lower: [], upper: [], house: [] }, ...patch });

describe("the precinct files", () => {
  const rows = [
    record({ precinct: "10", shares: { lower: [{ district: "91", president: null, race: votes(90, 55) }], upper: [], house: [{ district: "PA-13", president: null, race: null }] } }),
    record({ precinct: "2", central: true, shares: { lower: [{ district: "91", president: votes(60, 20, 1), race: null }, { district: "92", president: votes(40, 30, 1), race: votes(0, 31) }], upper: [], house: [] } }),
  ];
  it("come back as they were written, in the order a person would list them", () => {
    const read = parsePrecincts(precinctsText(rows));
    expect(read.map(({ precinct }) => precinct)).toEqual(["2", "10"]);
    expect(read).toEqual([rows[1], rows[0]]);
  });
  it("give a district only its own part of a shared precinct", () => {
    const lists = byDistrict(rows);
    expect([...lists.keys()].sort()).toEqual(["house|PA-13", "lower|91", "lower|92"]);
    expect(lists.get("lower|91")!.map(({ president, split, race }) => ({ president, split, race }))).toEqual([{ president: votes(100, 50, 2), split: false, race: votes(90, 55) }, { president: votes(60, 20, 1), split: true, race: null }]);
  });
  it("refuse a file with another shape", () => {
    expect(() => parsePrecincts("COUNTY|PRECINCT\n")).toThrow("HEADER");
    expect(() => parsePrecincts(precinctsText([rows[0]!]).replace("42001", "4201"))).toThrow("ROW");
  });
});

describe("votes counted for a wider area", () => {
  it.each([["ABSENTEE", "SC"], ["District 25 - Early Voting", "AK"], ["Provisionals", "VA"], ["COUNTY TOTALS", "IL"], ["PE01 FED ONLY", "IL"], ["DETROIT CITY 12 Ward 0CB", "MI"], ["EV-NGA", "NC"], ["Absentee By Mail", "NC"]])("%s in %s", (name, state) => expect(isCentralName(name, state)).toBe(true));
  it.each([["EARLY BRANCH", "SC"], ["52_NW EARLY CHILDHOOD CTR", "MO"], ["ADVANCE", "MS"], ["EVANS 2", "CO"], ["Central", "MS"]])("but not %s in %s", (name, state) => expect(isCentralName(name, state)).toBe(false));
});

describe("a county whose rows leave out a race's parties", () => {
  it("is not read as a county where nobody voted for them", () => {
    const counties = ["A", "A", "B", "C"], races = [votes(300, 200), votes(100, 90), votes(0, 0, 400), votes(0, 350)];
    expect([...countiesWithoutParties(counties, races)].sort()).toEqual(["B", "C"]);
  });
  it("is told apart from a seat one party never contested, and from a handful of votes", () => {
    expect([...countiesWithoutParties(["A", "B"], [votes(0, 300, 20), votes(0, 90)])]).toEqual([]);
    expect([...countiesWithoutParties(["A", "B"], [votes(400, 300), votes(0, 60)])]).toEqual([]);
  });
});

describe("the retained lists", () => {
  it("add up to the district's own figure", () => {
    const rows = readDistrictPrecincts("NY").get("lower|57")!;
    expect(rows.length).toBeGreaterThan(60);
    expect(rows.reduce((sum, { president }) => sum + president.democratic, 0)).toBe(50_042);
  });
  it("count a candidate named by two parties once", () => {
    // The Working Families Party names most New York Democrats too, so without its lines they would seem to trail Harris badly.
    const rows = readDistrictPrecincts("NY").get("lower|57")!.filter(({ race }) => race), harris = rows.reduce((sum, { president }) => sum + president.democratic, 0), own = rows.reduce((sum, { race }) => sum + race!.democratic, 0);
    expect(own / harris).toBeGreaterThan(0.9);
  });
});
