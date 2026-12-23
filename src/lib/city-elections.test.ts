import { describe, expect, it } from "vitest";

import { CITY_ELECTIONS_2027, LATER_CITIES, type CityElection } from "@/rapid-acquisition/city-elections";

import { citiesCsv, citiesInState, cityCalendarFile, cityHref, cityMargin, cityOfArea, cityQuerySearch, deadlineText, deadlineTime, electsMayor, filingClosed, findCities, nextToClose, parseCityQuery, seatsUp } from "./city-elections";

const city = (id: string): CityElection => CITY_ELECTIONS_2027.find((row) => row.id === id)!;
const DECEMBER = new Date("2026-12-23T18:00:00Z"), OCTOBER = new Date("2027-10-20T18:00:00Z");

describe("the city elections page", () => {
  it("reads the address and drops what it does not know", () => {
    expect(parseCityQuery({ state: "pa", office: "mayor", when: "all", sort: "harris" })).toEqual({ state: "PA", office: "mayor", when: "all", sort: "harris" });
    expect(parseCityQuery({ state: "ZZ", office: "dogcatcher", when: ["all"], sort: "constructor" })).toEqual({ state: "", office: "", when: "open", sort: "filing" });
    expect(cityQuerySearch(parseCityQuery({}))).toBe("");
    expect(cityQuerySearch(parseCityQuery({ state: "PA", when: "all" }))).toBe("?state=PA&when=all");
    expect(cityQuerySearch({}, 2)).toBe("?page=2");
  });

  it("lists the open cities in the order they close, with undated ones after", () => {
    const open = findCities(parseCityQuery({}), DECEMBER), dates = open.map(({ deadline }) => deadline.date);
    expect(dates.every((date) => date === null || date >= "2026-12-23")).toBe(true);
    expect(dates.slice(dates.indexOf(null)).every((date) => date === null)).toBe(true);
    expect(dates.filter(Boolean)).toEqual([...dates.filter(Boolean)].sort());
    expect(open.length).toBeLessThan(CITY_ELECTIONS_2027.length);
    expect(findCities(parseCityQuery({ when: "all" }), DECEMBER)).toHaveLength(CITY_ELECTIONS_2027.length);
  });

  it("keeps a city with no confirmed day until its election", () => {
    const boston = city("ma-boston");
    expect(boston.deadline.date).toBeNull();
    expect(filingClosed(boston, OCTOBER)).toBe(false);
    expect(filingClosed(boston, new Date("2027-11-10T18:00:00Z"))).toBe(true);
    expect(filingClosed(city("il-chicago"), DECEMBER)).toBe(true);
  });

  it("tells a mayor from a council that picks one", () => {
    expect(electsMayor(city("pa-philadelphia"))).toBe(true);
    expect(electsMayor(city("ks-lawrence"))).toBe(false);
    for (const row of findCities(parseCityQuery({ office: "mayor", when: "all" }), DECEMBER)) expect(electsMayor(row), row.id).toBe(true);
  });

  it("groups the next days to close by state", () => {
    const [first, second] = nextToClose(DECEMBER);
    expect(first).toMatchObject({ date: "2027-01-04", stateCode: "MO" });
    expect(second).toMatchObject({ date: "2027-01-05", stateCode: "WI" });
    expect(second!.cities.length).toBeGreaterThan(3);
    expect(nextToClose(new Date("2028-01-01T18:00:00Z"))).toEqual([]);
  });

  it("says how many seats are up without inventing a number", () => {
    const office = { name: "City council", how: null };
    expect([{ up: 3, total: 7 }, { up: 9, total: 9 }, { up: 1, total: 1 }, { up: null, total: 7 }, { up: 2, total: null }, { up: null, total: null }].map((seats) => seatsUp({ ...office, ...seats }))).toEqual(["3 of 7 seats", "all 9 seats", "", "some of 7 seats", "2 seats", ""]);
  });

  it("marks an estimated margin and leaves a missing one out", () => {
    expect(cityMargin({ ...city("pa-philadelphia"), president: { margin: 58.7, from: "precincts" } })).toBe("Harris +58.7");
    expect(cityMargin({ ...city("pa-philadelphia"), president: { margin: -12, from: "districts" } })).toBe("About Trump +12");
    expect(cityMargin({ ...city("pa-philadelphia"), president: null })).toBeNull();
  });

  it("links a row that the filters on the page will show", () => {
    expect(cityHref(city("pa-philadelphia"), DECEMBER)).toBe("/cities?state=PA#pa-philadelphia");
    expect(cityHref(city("il-chicago"), DECEMBER)).toBe("/cities?state=IL&when=all#il-chicago");
    expect(cityOfArea(city("pa-philadelphia").area)?.id).toBe("pa-philadelphia");
    expect(cityOfArea("P0000000")).toBeUndefined();
    expect(citiesInState("PA").every(({ stateCode }) => stateCode === "PA")).toBe(true);
    expect(citiesInState("CA")).toEqual([]);
    expect(LATER_CITIES.some(({ stateCode }) => stateCode === "CA")).toBe(true);
  });

  it("puts the filing day, the primary and the election in the calendar", () => {
    const file = cityCalendarFile([city("pa-philadelphia")], "https://example.org/cities").replace(/\r\n /g, "");
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(file).toContain("SUMMARY:Philadelphia\\, PA: last day to file for city office");
    expect(file).toContain("URL:https://example.org/cities?state=PA&when=all#pa-philadelphia");
    expect(cityCalendarFile([city("ma-boston")], "https://example.org/cities")).not.toContain("last day to file");
  });

  it("writes a row for each city with its sources", () => {
    const rows = citiesCsv([city("pa-philadelphia"), city("ma-boston")]).trimEnd().split("\r\n");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/^city,state,offices_up,/);
    expect(rows[2]).toContain("open");
    expect(deadlineTime(city("ma-boston"))).toBeNull();
    expect(deadlineText(city("ma-boston"))).toContain("2025");
  });
});
