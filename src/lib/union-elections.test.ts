import { describe, expect, it } from "vitest";

import { seatFacts, type SeatFacts } from "./seat-facts";
import { electionKind, findUnionElections, NO_FAMILY, parseUnionQuery, placeFor, tally, unionElections, unionElectionsCsv, unionFamily, unionQuerySearch, unionsFor } from "./union-elections";

const seat = (label: string): SeatFacts => seatFacts().find((row) => row.label === label)!;

describe("a union election's place", () => {
  it("finds the city a report means", () => {
    expect([placeFor("St. Louis", "MO"), placeFor("Saint Louis", "MO"), placeFor("Indianapolis", "IN"), placeFor("Amherst", "MA"), placeFor("Boise", "ID"), placeFor("Hamburg (Town)", "NY")].map((area) => area?.fullName)).toEqual(["St. Louis city", "St. Louis city", "Indianapolis city (balance)", "Amherst Town city", "Boise City city", "Hamburg town"]);
  });
  it("puts a mailing address in New York City in its borough", () => {
    expect([placeFor("New York", "NY"), placeFor("Astoria", "NY"), placeFor("Brooklyn", "NY"), placeFor("Van Nuys", "CA")].map((area) => area?.code)).toEqual(["C36061", "C36081", "C36047", "P0644000"]);
  });
  it("gives none where a name fits several towns or no place at all", () => {
    expect([placeFor("Hopewell Township", "NJ"), placeFor("Fort Bliss", "TX"), placeFor("", "IL"), placeFor("San Juan", "PR")]).toEqual([null, null, null, null]);
  });
  it("places at least nineteen in twenty", () => {
    const rows = unionElections();
    expect(rows.filter(({ place }) => place).length / rows.length).toBeGreaterThan(0.95);
    expect(rows.every(({ place, stateCode }) => !place || place.stateCode === stateCode)).toBe(true);
  });
});

describe("the union behind a local", () => {
  it.each([
    ["Teamsters Local Union No. 776 a/w International Brotherhood of Teamsters", "Teamsters"], ["Chicago & Midwest Regional Joint Board - Workers United/SEIU", "Workers United (SEIU)"], ["1199SEIU United Healthcare Workers East", "SEIU"],
    ["District 1199C, National Union of Hospital and Health Care Employees, AFSCME, AFL-CIO", "AFSCME"], ["Union of American Physicians & Dentists (UAPD)", "AFSCME"], ["California Nurses Association", "Nurses’ unions"],
    ["International Union, United Automobile, Aerospace and Agricultural Implement Workers of America (UAW)", "UAW"], ["United Electrical, Radio and Machine Workers of America (UE)", "UE"], ["International Brotherhood of Electrical Workers Local 3", "IBEW"],
    ["United Steel, Paper and Forestry, Rubber, Manufacturing, Energy, Allied Industrial & Service Workers International Union", "Steelworkers"], ["Media Guild of the West, TNG-CWA Local 39213", "CWA"], ["Trader Joe's United", NO_FAMILY],
  ])("reads %s", (union, family) => expect(unionFamily(union)).toBe(family));
});

describe("a seat's union elections", () => {
  it("counts the ones in places wholly inside the district and keeps shared cities apart", () => {
    const { inside, shared, statewide } = unionsFor(seat("PA-10"))!;
    expect(statewide).toBe(false);
    expect(inside.elections).toBeGreaterThanOrEqual(27);
    expect(inside.largest.every(({ place, won, kind }) => place && won && kind !== "RD")).toBe(true);
    expect(inside.unions.reduce((sum, { won }) => sum + won, 0)).toBe(inside.won);
    expect(shared.every(({ ofArea }) => ofArea < 95)).toBe(true);
  });
  it("gives a district inside a big city only the city's own count", () => {
    const { inside, shared } = unionsFor(seat("IL House 26"))!;
    expect(inside.elections).toBe(0);
    expect(shared[0]!.area.name).toBe("Chicago");
    expect(shared[0]!.tally.elections).toBeGreaterThan(150);
  });
  it("counts the whole state for a statewide seat", () => {
    const senator = seatFacts().find(({ chamber, stateCode }) => chamber === "senate" && stateCode === "PA")!;
    expect(unionsFor(senator)).toMatchObject({ statewide: true, shared: [], inside: { elections: unionElections().filter(({ stateCode }) => stateCode === "PA").length } });
  });
  it("names other unions last however many they won", () => {
    const [row] = unionElections(), rows = [NO_FAMILY, NO_FAMILY, "UAW"].map((family) => ({ ...row!, family, won: true }));
    expect(tally(rows).unions.map(({ family }) => family)).toEqual(["UAW", NO_FAMILY]);
  });
});

describe("the union election list", () => {
  it("ignores choices it does not know and keeps the rest in the address", () => {
    expect(parseUnionQuery({ state: "pa", union: "Teamsters", outcome: "tied", sort: "oldest", q: ["a"] })).toEqual({ q: "", state: "PA", union: "Teamsters", outcome: "", sort: "newest" });
    expect(unionQuerySearch(parseUnionQuery({ state: "PA", outcome: "won", sort: "largest" }), 2)).toBe("?state=PA&outcome=won&sort=largest&page=2");
  });
  it("filters, sorts and searches", () => {
    const rows = findUnionElections(parseUnionQuery({ state: "PA", outcome: "won", q: "university pennsylvania", sort: "largest" }));
    expect(rows[0]).toMatchObject({ city: "Philadelphia", won: true });
    expect(rows.every(({ stateCode, won }) => stateCode === "PA" && won)).toBe(true);
    expect(rows[0]!.eligible).toBeGreaterThanOrEqual(rows.at(-1)!.eligible);
  });
  it("writes a spreadsheet that cannot run a formula", () => {
    const row = { ...unionElections()[0]!, employer: '=HYPERLINK("x"), Inc.' };
    expect(unionElectionsCsv([row]).split("\r\n")[1]).toContain(`"'=HYPERLINK(""x""), Inc."`);
    expect(electionKind({ ...row, kind: "RD" })).toBe("Vote on ending the union");
  });
});
