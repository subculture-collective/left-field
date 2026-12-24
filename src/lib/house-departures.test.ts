import { describe, expect, it } from "vitest";

import { departed, DEPARTURE_YEARS, findMayOpen, groupOf, groupRates, houseDemocratFor, houseDemocrats, LATELY, leaveRate, MAY_OPEN_LEANS, mayOpenCsv, mayOpenQuerySearch, mayOpenWords, outlook, parseMayOpenQuery, rateOf, SERVICE_GROUPS, toldCounts, type ServiceGroup } from "./house-departures";
import { nextHolder } from "./next-holder";
import { openSeatFor } from "./open-seats";
import { specialFor } from "./special-elections";

const everyone = parseMayOpenQuery({}), on = (label: string) => houseDemocrats().find(({ seat }) => seat.label === label);

describe("House Democrats who did not run again", () => {
  it("counts everybody in one group and one way of leaving", () => {
    for (const years of [LATELY, DEPARTURE_YEARS, [2008]]) {
      const all = leaveRate(years), groups = Object.values(groupRates(years));
      expect(groups.reduce((sum, { members }) => sum + members, 0)).toBe(all.members); expect(groups.reduce((sum, { left }) => sum + left, 0)).toBe(all.left);
      expect(all.retired + all.office + all.early).toBe(all.left); expect(all.left).toBe(departed.filter(({ year }) => years.includes(year)).length);
    }
    expect(DEPARTURE_YEARS).toEqual([2008, 2010, 2012, 2014, 2016, 2018, 2020, 2022, 2024, 2026]); expect(LATELY).toEqual([2022, 2024, 2026]);
    // The House had 233 Democrats in January 2007 and 256 in January 2009.
    expect(leaveRate([2008]).members).toBe(233); expect(leaveRate([2010]).members).toBe(256);
  });
  it("matches what is known of a few of them", () => {
    const who = (name: string) => departed.filter((one) => one.name.endsWith(name)).map(({ year, how }) => `${year} ${how}`);
    expect(who("Emanuel")).toEqual([]); expect(who("Kilmer")).toEqual(["2024 retired"]); expect(who("Schakowsky")).toEqual(["2026 retired"]); expect(who("O’Rourke")).toEqual(["2018 office"]);
    // Donald McEachin won again in 2022 and died before the new term, and Joe Crowley ran in 2018 and lost.
    expect(who("McEachin")).toEqual([]); expect(who("Crowley")).toEqual([]);
  });
  it("shows what the page says: the oldest leave most, the newest least, and between them age makes little difference", () => {
    const rates = groupRates(LATELY), past = groupRates(DEPARTURE_YEARS.slice(0, -3)), share = (group: ServiceGroup, of = rates) => rateOf(of[group]);
    expect(share("eighty")).toBeGreaterThan(2 * share("longer")); expect(share("new")).toBeLessThan(share("longer") / 2); expect(Math.abs(share("longer") - share("younger"))).toBeLessThan(3);
    expect(share("eighty", past)).toBeGreaterThan(share("younger", past)); expect(share("new", past)).toBeLessThan(share("longer", past));
    expect(rateOf(leaveRate(LATELY))).toBeGreaterThan(rateOf(leaveRate(DEPARTURE_YEARS.slice(0, -3))));
  });
  it("counts each announcement once, in the two years before the election", () => {
    const told = departed.filter((one) => one.told !== null);
    expect(told.every(({ year }) => LATELY.includes(year))).toBe(true); expect(toldCounts().reduce((sum, { members }) => sum + members, 0)).toBe(told.length);
    for (const { year, told: day } of told) { expect(day! >= `${year - 2}-11-01`).toBe(true); expect(day! <= `${year}-11-08`).toBe(true); }
    expect(toldCounts().map(({ until }) => until)).toEqual(["2027-06-30", "2027-09-30", "2027-12-31", "2028-03-31", "2028-12-31"]);
  });
});

describe("the members they are compared with", () => {
  it("lists only Democrats who come back and have not said they are leaving, once each", () => {
    const all = houseDemocrats();
    expect(all.length).toBeGreaterThan(150); expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
    for (const one of all) {
      expect(nextHolder(one.seat)).toMatchObject({ name: one.name, party: "Democratic" }); expect(openSeatFor(one.seat.id)).toBeNull(); expect(specialFor(one.seat.id)).toBeNull();
      expect(one.age).toBeGreaterThan(24); expect(one.group).toBe(groupOf(2028, one.since, one.age));
    }
    expect(on("NY-14")).toBeUndefined(); expect(on("MN-03")).toBeUndefined();
  });
  it("follows a member to a new seat", () => {
    expect(on("FL-22")).toBeUndefined(); expect(on("FL-23")).toMatchObject({ name: "Lois Frankel", age: 80, since: 2013 }); expect(on("TX-37")).toMatchObject({ name: "Greg Casar", group: "new" === groupOf(2028, 2023, 39) ? "new" : "younger" });
  });
  it("gives a sentence only for the group that leaves most", () => {
    for (const one of houseDemocrats()) expect(mayOpenWords(one) !== null).toBe(one.age >= 80);
    const { left, members } = leaveRate(LATELY, "eighty"); expect(mayOpenWords(houseDemocratFor(on("CA-43")!.seat.id)!)).toBe(`Maxine Waters will be 90 on Election Day 2028. In the last three elections, House Democrats aged 80 or over did not run again ${left} times out of ${members}.`);
  });
  it("adds up what to expect", () => {
    const { members, said, expected } = outlook();
    expect(said.map(({ label }) => label)).toContain("NY-14"); expect(expected).toBeGreaterThan(said.length); expect(expected / members).toBeGreaterThan(0.08); expect(expected / members).toBeLessThan(0.2);
  });
});

describe("the list", () => {
  it("filters and sorts", () => {
    const all = findMayOpen(everyone); expect(all).toHaveLength(houseDemocrats().length); expect(all[0]!.group).toBe("eighty"); expect(all.at(-1)!.group).toBe("new");
    expect(Object.keys(SERVICE_GROUPS).reduce((sum, group) => sum + findMayOpen(parseMayOpenQuery({ group })).length, 0)).toBe(all.length);
    for (const lean of Object.keys(MAY_OPEN_LEANS)) expect(findMayOpen(parseMayOpenQuery({ lean })).length).toBeLessThan(all.length);
    expect(findMayOpen(parseMayOpenQuery({ lean: "harris30" })).every(({ seat }) => seat.president!.margin >= 30)).toBe(true);
    const days = findMayOpen(parseMayOpenQuery({ sort: "filing" })).map(({ filing }) => filing ?? "9999"); expect(days).toEqual([...days].sort());
    const since = findMayOpen(parseMayOpenQuery({ sort: "since" })).map((one) => one.since); expect(since).toEqual([...since].sort((left, right) => left - right));
    expect(findMayOpen(parseMayOpenQuery({ state: "ma" })).every(({ seat }) => seat.stateCode === "MA")).toBe(true);
  });
  it("ignores what it does not know and writes addresses back", () => {
    expect(parseMayOpenQuery({ state: "ZZ", group: "old", lean: "x", sort: "toString" })).toEqual(everyone); expect(mayOpenQuerySearch(everyone)).toBe("");
    expect(mayOpenQuerySearch(parseMayOpenQuery({ state: "ca", group: "eighty", sort: "harris" }), 2)).toBe("?state=CA&group=eighty&sort=harris&page=2");
  });
  it("writes one row for each seat", () => {
    const found = findMayOpen(parseMayOpenQuery({ group: "eighty" })), rows = mayOpenCsv(found).trim().split(/\r?\n/);
    expect(rows).toHaveLength(found.length + 1); expect(rows[0]!.split(",")).toHaveLength(13); expect(rows[1]).toMatch(/^seat_house_/);
  });
});
