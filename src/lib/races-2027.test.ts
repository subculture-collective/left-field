import { describe, expect, it } from "vitest";

import { parseDelimited } from "./polling/csv";
import { filingDates, openCityRaces, openSpecials, racesCsv, stateRaces } from "./races-2027";

const NOW = new Date("2026-12-24T18:00:00Z"), states = stateRaces(NOW), one = (id: string) => states.find(({ entry }) => entry.id.startsWith(id))!;
const labels = (rows: readonly { readonly seat: { readonly label: string } }[]): string[] => rows.map(({ seat }) => seat.label);

describe("the 2027 ballot", () => {
  it("has the five states that vote in 2027, the soonest filing day first", () => {
    expect(states.map(({ entry }) => entry.stateCode)).toEqual(["KY", "MS", "NJ", "VA", "LA"]);
    expect(states.map(({ entry }) => entry.deadline.date)).toEqual(["2027-01-08", "2027-02-01", "2027-03-29", "2027-04-01", "2027-08-05"]);
    for (const { groups, seats, entry } of states) {
      expect(Object.values(groups).flat(), entry.id).toHaveLength(seats);
      for (const { seat } of Object.values(groups).flat()) expect([seat.stateCode, seat.nextElection]).toEqual([entry.stateCode, 2027]);
    }
  });
  it("sorts each state by the shortlist's rules", () => {
    expect(labels(one("ms").groups.look)).toContain("MS House 66");
    // On its new lines, the member has not represented 41% of the people.
    expect(one("ms").groups.look.find(({ seat }) => seat.label === "MS House 27")!.helps.map(({ text }) => text)).toContain("41% of its people were in another district until December 2026, so Kenji Holloway has not represented them.");
    expect(labels(one("la").groups.look).slice(0, 1)).toEqual(["LA House 99"]);
    expect(labels(one("va").groups.untested)).toContain("VA House 10");
    const { untested, general } = one("va").groups;
    expect(untested.map(({ seat }) => seat.president!.margin)).toEqual(untested.map(({ seat }) => seat.president!.margin).sort((left, right) => right - left));
    expect(Math.abs(general[0]!.seat.president!.margin)).toBeLessThan(2);
  });
  it("puts a state whose filing has closed after the open ones, and drops its day", () => {
    const later = new Date("2027-02-02T18:00:00Z"), rows = stateRaces(later);
    expect(rows.map(({ entry, closed }) => [entry.stateCode, closed])).toEqual([["NJ", false], ["VA", false], ["LA", false], ["KY", true], ["MS", true]]);
    expect(filingDates(later).every(({ date }) => date >= "2027-02-02")).toBe(true);
    expect(filingDates(later).filter(({ kind }) => kind === "state")).toHaveLength(3);
  });
  it("lists every filing day in order, with each race once", () => {
    const dates = filingDates(NOW);
    expect(dates.map(({ date }) => date)).toEqual(dates.map(({ date }) => date).sort());
    expect(new Set(dates.map(({ label, date }) => `${date} ${label}`)).size).toBe(dates.length);
    expect(dates.filter(({ kind }) => kind === "special")).toHaveLength(openSpecials(NOW).filter(({ filingDeadline }) => filingDeadline).length);
    expect(dates.find(({ label }) => label === "Special election: Louisiana House 99")).toMatchObject({ date: "2027-01-07", href: expect.stringMatching(/^\/special-elections#la-lower-99$/) });
    expect(openCityRaces(NOW).length).toBeGreaterThan(100);
  });
  it("writes every seat to the file, with what won a place where two are filled at once", () => {
    const [header, ...rows] = parseDelimited(racesCsv(states)), at = (name: string): number => header!.indexOf(name);
    expect(rows).toHaveLength(states.reduce((sum, { seats }) => sum + seats, 0));
    expect(new Set(rows.map((row) => row.length))).toEqual(new Set([header!.length]));
    const jersey = rows.find((row) => row[at("holder")] === "Mike Venezia")!;
    expect(jersey[at("votes_to_win_basis")]).toBe("Won the last of 2 places in 2025"); expect(Number(jersey[at("votes_to_win")])).toBeGreaterThan(1000);
  });
});
