import { describe, expect, it } from "vitest";

import { countingArea, byCountingArea, coverageOf, CROWDED, crowdedCounties, type DistrictCounties } from "./district-counties";
import { linesChangedAfter2024, movedShare } from "./district-line-changes";
import { extractOffice, extractRows, PRECINCT_EXTRACTS } from "./precinct-extracts";
import { michiganPrecinct, pairNames, precinctMatcher } from "./precinct-matching";
import { countOnce, dropWrongRaces, placeByHouseDistrictName, placeJointTowns, placeTownRaces } from "./precinct-town-races";
import type { PrecinctOffice, PrecinctUnit, SideVotes } from "./precinct-vote-allocation";

const sides = (democratic: number, republican: number, other = 0): SideVotes => ({ democratic, republican, other });
type Races = Partial<Record<PrecinctOffice, Record<string, SideVotes>>>;
const offices = (races: Races): Map<PrecinctOffice, Map<string, SideVotes>> => new Map(Object.entries(races).map(([office, districts]) => [office as PrecinctOffice, new Map(Object.entries(districts))]));
const unit = (precinct: string, votes: number, races: Races = {}, patch: Partial<PrecinctUnit> = {}): PrecinctUnit => ({ county: "36007", jurisdiction: "A", precinct, president: sides(votes, 0), offices: offices(races), races: offices(structuredClone(races)), questions: new Map(), ...patch });
const byKey = (units: readonly PrecinctUnit[]): Map<string, PrecinctUnit> => new Map(units.map((item, index) => [String(index), item]));
const lower = (item: PrecinctUnit): string[] => [...(item.offices.get("lower")?.keys() ?? [])];

describe("an extract's rows", () => {
  it("know the legislature under every name the sources use", () => {
    expect(extractOffice("NC HOUSE OF REPRESENTATIVES DISTRICT 049")).toEqual({ office: "lower", district: "49" });
    expect(extractOffice("State Assembly")).toEqual({ office: "lower", district: "" });
    expect(extractOffice("State Senator (Unexpired Term) District 2")).toEqual({ office: "upper", district: "2" });
    expect(extractOffice("U.S. House")).toEqual({ office: "us_house", district: "" });
    expect(extractOffice("US House of Representatives District 04")).toEqual({ office: "us_house", district: "4" });
    expect(extractOffice("Governor")).toEqual({ office: "us_house", district: "statewide" });
    expect(extractOffice("Secretary of State")).toBeNull();
  });

  const row = { county: "St. Clair", precinct: "1", office: "State House", district: "017", party: "DEM", candidate: "Lee", votes: "1,204" };
  it("take a county's code from its name, and a masked count as a vote", () => {
    const counties = new Map([["STCLAIR", "01115"]]);
    expect([...extractRows([row, { ...row, votes: "*" }, { ...row, office: "President", district: "", candidate: "Kamala D. Harris", votes: "9" }], counties)].map(({ county, office, district, side, votes }) => [county, office, district, side, votes]))
      .toEqual([["01115", "lower", "17", "democratic", 1204], ["01115", "lower", "17", "democratic", 1], ["01115", "president", "", "democratic", 9]]);
    expect(() => [...extractRows([{ ...row, county: "Nowhere" }], counties)]).toThrow("PRECINCT_EXTRACT_COUNTY:Nowhere");
  });

  it("come from one file for each state, election and kind", () => {
    expect(new Set(PRECINCT_EXTRACTS.map((extract) => extract.id)).size).toBe(PRECINCT_EXTRACTS.length);
    expect(new Set(PRECINCT_EXTRACTS.map((extract) => extract.path)).size).toBe(PRECINCT_EXTRACTS.length);
  });
});

describe("a precinct in another file", () => {
  it("is found by place, ward and number in Michigan", () => {
    expect(new Set(["ROYAL OAK CITY 9 Ward 0", "Royal Oak, Precinct 9", "City of Royal Oak, Precinct 9"].map(michiganPrecinct)).size).toBe(1);
    expect(michiganPrecinct("Royal Oak Charter Township, Precinct 9")).not.toBe(michiganPrecinct("Royal Oak, Precinct 9"));
    expect(michiganPrecinct("DE WITT CITY 1 Ward 0")).toBe(michiganPrecinct("DeWitt, Precinct 1"));
  });

  it("votes as its whole place did where Michigan's numbers changed", () => {
    const others = byKey([unit("Ada Township, Precinct 1", 0, { lower: { "80": sides(10, 5) } }), unit("Ada Township, Precinct 2", 0, { lower: { "80": sides(1, 2), "81": sides(4, 0) } })]);
    const find = precinctMatcher("MI", [], others, true)(unit("ADA TOWNSHIP 1 Ward 0", 9))!;
    expect([...find.offices.get("lower")!]).toEqual([["80", sides(11, 7)], ["81", sides(4, 0)]]);
  });

  it("is found in New York with or without Town of, unless two could be meant", () => {
    const union = unit("Town of Union 20", 0), city = unit("City of Binghamton 1", 0), town = unit("Town of Binghamton 1", 0);
    const others = new Map([union, city, town].map((item) => [`36007|${item.precinct.toUpperCase()}`, item])), ours = [unit("Union 20", 9), unit("Binghamton 1", 9)];
    const find = precinctMatcher("NY", ours, others, false);
    expect(ours.map(find)).toEqual([union, undefined]);
  });

  it("is paired in Alabama by its code, then by its nearest name, and otherwise left alone", () => {
    expect([...pairNames(["1010 ST JOHN AME", "MT ZION BAPT CH", "VFD"], ["1010 SAINT JOHNS CHURCH", "Mount Zion Baptist Church", "City Hall"])]).toEqual([["1010 ST JOHN AME", "1010 SAINT JOHNS CHURCH"], ["MT ZION BAPT CH", "Mount Zion Baptist Church"]]);
  });
});

describe("races listed away from their voters", () => {
  it("move from a Vermont town to the precincts named for the district", () => {
    const town = unit("Burlington", 0, { lower: { "chittenden 13": sides(30, 3) } }, { jurisdiction: "Burlington" }), mine = unit("Chittenden 13", 40, {}, { jurisdiction: "Burlington" }), other = unit("Chittenden 14", 50, {}, { jurisdiction: "Burlington" });
    placeTownRaces(byKey([town, mine, other]));
    expect([town, mine, other].map(lower)).toEqual([[], ["chittenden 13"], []]);
  });

  it("reach a joint Maine precinct from each of its towns", () => {
    const joint = unit("Caribou/Connor Twp", 90), caribou = unit("Caribou", 0, { lower: { "5": sides(40, 45) } }), connor = unit("Connor Twp", 0, { lower: { "4": sides(2, 1) } });
    placeJointTowns(byKey([joint, caribou, connor]));
    expect(lower(joint)).toEqual(["5", "4"]);
  });

  it("follow a Hawaii precinct's own number where its House seat had no race", () => {
    const open = unit("02-01", 90), raced = unit("03-01", 90, { lower: { "3": sides(1, 1) } }), mail = unit("Statewide mail", 5);
    placeByHouseDistrictName(byKey([open, raced, mail]));
    expect([open, raced, mail].map(lower)).toEqual([["2"], ["3"], []]);
  });

  it("are taken from a county's leftover count and from a county the district does not reach", () => {
    const totals = unit("COUNTY TOTALS", 12_250, { lower: { "29": sides(2, 0) } }), misprint = unit("Fairfield 1", 300, { lower: { "2": sides(100, 90), "26": sides(5, 5) } }), right = unit("Wea 1", 400, { lower: { "26": sides(100, 90) } });
    expect(dropWrongRaces(byKey([totals, misprint, right]), (_, district) => district === "26")).toBe(12_550);
    expect([totals, misprint, right].map(lower)).toEqual([[], ["26"], ["26"]]);
  });
});

describe("a district's vote against its counties' people", () => {
  const district = (counties: Record<string, number>): DistrictCounties => ({ counties: new Map(Object.entries(counties)) }), votes = (counties: Record<string, number>) => new Map(Object.entries(counties)), cast = votes({ a: 1000, b: 1000 });

  it("shows a county whose votes are missing", () => {
    expect(coverageOf(district({ a: 0.5, b: 0.5 }), votes({ a: 480 }), cast)).toMatchObject({ share: 0.48, missing: ["b"], absent: 0.5, outside: 0 });
    expect(coverageOf(district({ a: 0.5, b: 0.5 }), votes({ a: 520, b: 460 }), cast)).toMatchObject({ share: 0.98, missing: [], outside: 0 });
  });

  it("does not ask for the votes of a sliver of a county", () => {
    expect(coverageOf(district({ a: 0.5, b: 0.02 }), votes({ a: 510 }), cast).missing).toEqual([]);
  });

  it("shows votes from a county the district does not reach", () => {
    expect(coverageOf(district({ a: 0.5 }), votes({ a: 300, b: 200 }), cast)).toMatchObject({ share: 1, outside: 0.4 });
  });

  it("finds the county whose file gives one district another's voters", () => {
    const right = { district: district({ a: 0.5, b: 0.1 }), found: votes({ a: 520, b: 110 }) }, wrong = { district: district({ a: 0.5, b: 0.4 }), found: votes({ a: 480, b: 890 }) };
    expect([...crowdedCounties([right, wrong], cast)]).toEqual([["b", 0.5]]);
    expect(crowdedCounties([right, wrong], cast, 0.6).size).toBe(0);
    expect(CROWDED).toBeGreaterThan(0.21);
  });

  it("counts Kansas City with the counties it lies in", () => {
    expect([...byCountingArea(votes({ "36000": 5, "29047": 3, "29095": 2, "29099": 1 }))]).toEqual([["29095", 10], ["29099", 1]]);
    expect(countingArea("46113")).toBe("46102");
  });
});

describe("Indiana's county files", () => {
  const indiana = (county: string, precinct: string, votes: number): PrecinctUnit => unit(precinct, votes, { lower: { "8": sides(votes, 0) } }, { county });
  const left = (units: Map<string, PrecinctUnit>): [string, number, number][] => [...units.values()].map((item) => [item.precinct, item.president.democratic, item.offices.get("lower")!.get("8")!.democratic]);
  it("list each St. Joseph County precinct twice, and one counts", () => {
    const units = byKey([indiana("18141", "Clay 01", 500), indiana("18141", "01", 500), indiana("18141", "02", 300)]);
    countOnce(units);
    expect(left(units)).toEqual([["Clay 01", 500, 500], ["02", 300, 300]]);
  });

  it("add Hendricks County's total to its last precinct", () => {
    const own = 200, others = 700, units = byKey([indiana("18063", "Avon 1", 400), indiana("18063", "Avon 2", 300), indiana("18063", "Washington 9", others + 2 * own)]);
    countOnce(units);
    expect(left(units)).toEqual([["Avon 1", 400, 400], ["Avon 2", 300, 300], ["Washington 9", own, own]]);
  });
});

describe("districts whose lines changed", () => {
  it("are told by the people who moved, not by land", () => {
    // West Virginia's House 70 and Wyoming's House 29 gained or lost empty blocks only.
    expect([movedShare("2024-2026", "WV", "lower", "70"), movedShare("2024-2026", "WY", "lower", "29")]).toEqual([0, 0]);
    expect(linesChangedAfter2024("MI", "upper", "3")).toBe(true);
    expect(linesChangedAfter2024("MI", "upper", "20")).toBe(false);
    expect(linesChangedAfter2024("MS", "lower", "22")).toBe(true);
    expect(movedShare("2022-2024", "ND", "lower", "9")).toBeGreaterThan(0.015);
  });
});
