import { describe, expect, it } from "vitest";

import { findOutside, groupRecords, helpedMost, kindRecords, leanForSeat, OUTSIDE_YEARS, outsideCsv, outsideLeans, outsideQuerySearch, outsideRace, outsideRaces, outsideWeeks, outsideYears, parseOutsideQuery, raceForSeat, SPENDING_GROUPS } from "./outside-money";
import { seatFacts, type SeatFacts } from "./seat-facts";

const seat = (label: string): SeatFacts => seatFacts().find((row) => row.label === label)!, sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

describe("outside money in House Democratic primaries", () => {
  it("counts every contested primary, with or without money", () => {
    const years = outsideYears();
    expect(years.map(({ year }) => year)).toEqual([2018, 2020, 2022, 2024, 2026]);
    expect(sum(years.map(({ contested }) => contested))).toBe(outsideRaces().length);
    expect(years.every(({ contested, any, million }) => contested > any && any > million)).toBe(true);
    expect(years.at(-1)!.dollars).toBeGreaterThan(2 * years.at(-2)!.dollars);
  });
  it("adds each candidate's money up to the primary's total", () => {
    for (const race of outsideRaces()) {
      expect(sum(race.candidates.map(({ forThem, against }) => forThem + against))).toBe(race.total);
      expect(race.running).toBeGreaterThan(1);
      expect(race.candidates.filter(({ won }) => won).length).toBe(race.candidates.length > 0 ? 1 : 0);
    }
  });
  it("knows who won and who gained from the money", () => {
    const race = outsideRace(2024, "NY", "NY-16")!;
    expect(race.held).toBe(true);
    expect(race.candidates[0]).toMatchObject({ name: "George Latimer", won: true });
    expect(race.spent.find(({ group, side }) => group.name === "United Democracy Project" && side === "against")).toMatchObject({ candidate: "Jamaal Bowman", gotIt: true });
  });
  it("puts all of 2026's money in some week", () => {
    const weeks = outsideWeeks();
    expect(sum(weeks.map(({ share }) => share))).toBeCloseTo(100, 6);
    expect(weeks.map(({ week }) => week)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it("leaves out states without a party primary", () => expect(outsideRaces().filter(({ stateCode }) => ["CA", "WA", "LA"].includes(stateCode))).toEqual([]));
});

describe("what a seat like this drew", () => {
  it("groups 2026 primaries by the vote for president and by whether a member ran", () => {
    const rows = outsideLeans();
    expect(rows.map(({ held }) => held)).toEqual([false, false, false, false, true, true, true]);
    expect(rows.every(({ primaries, any, million }) => primaries >= any && any >= million)).toBe(true);
    expect(leanForSeat(seat("CO-01"), false)).toMatchObject({ lean: "Harris by 20 or more", held: false });
    expect(leanForSeat(seat("PA-10"), false)).toMatchObject({ lean: "Trump by 5 or more" });
  });
  it("gives nothing for redrawn states and other offices", () => {
    expect(leanForSeat(seat("TX-18"), true)).toBeUndefined();
    expect(leanForSeat(seatFacts().find(({ chamber }) => chamber === "state_house")!, false)).toBeUndefined();
    expect(raceForSeat(seatFacts().find(({ chamber }) => chamber === "senate")!)).toBeUndefined();
  });
  it("finds a district's own primary, at-large ones too", () => {
    expect(raceForSeat(seat("CO-01"))).toMatchObject({ seat: "CO-1", year: 2026, held: true });
    expect(outsideRace(2018, "AK", "AK-AL")).toBeDefined();
  });
});

describe("the groups", () => {
  it("has a source for everything it says about one", () => {
    const described = [...SPENDING_GROUPS.values()].filter(({ about }) => about !== null);
    expect(described.length).toBeGreaterThanOrEqual(60);
    for (const group of described) { expect(group.kind, group.name).toBeTruthy(); expect(group.sources.length, group.name).toBeGreaterThan(0); expect(group.sources.every(({ url }) => url.startsWith("https://")), group.name).toBe(true); }
  });
  it("names no person as a donor and never more than the group took in", () => {
    for (const { name, donors } of SPENDING_GROUPS.values()) if (donors) expect(donors.people + sum(donors.top.map(({ dollars }) => dollars)), name).toBeLessThanOrEqual(donors.total * 1.001);
  });
  it("adds up the same by group, by kind and by year", () => {
    const total = sum(outsideRaces().map(({ total: dollars }) => dollars));
    expect(sum(groupRecords().map(({ dollars }) => dollars))).toBe(total);
    expect(sum(kindRecords().map(({ dollars }) => dollars))).toBe(total);
    expect(kindRecords().at(-1)!.kind).toBe("Not looked up");
    expect(groupRecords().every(({ right, races }) => right <= races)).toBe(true);
  });
  it("counts open primaries where one candidate had most of the help", () => { const { primaries, won } = helpedMost(); expect(won).toBeGreaterThan(primaries / 2); expect(won).toBeLessThan(primaries); });
});

describe("the list", () => {
  it("ignores choices it does not know and keeps the rest in the address", () => {
    expect(parseOutsideQuery({ state: "zz", year: "1999", group: "nope", sort: "?" })).toEqual({ state: "", year: "", group: "", sort: "total" });
    const query = parseOutsideQuery({ state: "ny", year: "2026", sort: "year" });
    expect(outsideQuerySearch(query, 2)).toBe("?state=NY&year=2026&sort=year&page=2");
    expect(outsideQuerySearch(parseOutsideQuery({}))).toBe("");
  });
  it("filters and orders", () => {
    const [most] = groupRecords(), rows = findOutside(parseOutsideQuery({ group: most!.group.id })), spent = rows.map((race) => sum(race.spent.filter(({ group }) => group.id === most!.group.id).map(({ dollars }) => dollars)));
    expect(rows).toHaveLength(most!.races);
    expect(spent).toEqual([...spent].sort((left, right) => right - left));
    expect(findOutside(parseOutsideQuery({ year: String(OUTSIDE_YEARS[0]) })).every(({ year }) => year === OUTSIDE_YEARS[0])).toBe(true);
  });
  it("downloads one row a payment", () => {
    const rows = findOutside(parseOutsideQuery({ state: "NY", year: "2024" })), lines = outsideCsv(rows).trim().split("\r\n");
    expect(lines).toHaveLength(1 + sum(rows.map(({ spent }) => spent.length)));
    expect(new Set(lines.map((line) => line.replace(/"[^"]*"/g, "x").split(",").length)).size).toBe(1);
  });
});
