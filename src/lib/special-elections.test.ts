import { describe, expect, it } from "vitest";

import checked from "@/rapid-acquisition/special-elections-checked.json";
import listed from "@/rapid-acquisition/special-elections.json";

import { parseDelimited } from "./polling/csv";
import { candidateText, electionWords, filingShut, nextDay, raceId, readRace, runoffName, specialElections, specialFor, specialsCalendar, specialsCsv, type ListedRace } from "./special-elections";

const NOW = new Date("2026-12-23T18:00:00Z");
const row = (patch: Partial<ListedRace> = {}): ListedRace => ({ state: "TX", chamber: "upper", district: "14", holder: "Sarah Eckhardt", party: "Democratic", why: "Incumbent resigned December 7, 2026, to take another office.", source: { publisher: "A paper", title: "A report", url: "https://example.org/a" }, date: null, candidates: [{ name: "Ana One", party: "Democratic" }, { name: "Bo Two" }], ...patch });

describe("reading one race", () => {
  it("lays the dates checked by hand over the list", () => {
    const race = readRace(row({ date: "2027-03-02" }), { on: "2026-12-23", confidence: "official", date: "2027-03-02", filingDeadline: "2027-01-10", sources: [] });
    expect(race).toMatchObject({ id: "tx-upper-14", office: "Texas Senate 14", date: "2027-03-02", dateNote: null, filingDeadline: "2027-01-10", confidence: "official", why: "Resigned December 7, 2026, to take another office." });
    expect(race.seat?.label).toBe("TX Senate 14");
  });
  it("says so when the list later gives another date", () => {
    expect(readRace(row({ date: "2027-03-09" }), { on: "2026-12-23", confidence: "official", date: "2027-03-02", sources: [] })).toMatchObject({ date: "2027-03-02", dateNote: "Wikipedia’s list now gives March 9, 2027 instead." });
  });
  it("uses the list alone for a race nobody has checked", () => {
    expect(readRace(row({ district: "29", date: "2027-05-01" }))).toMatchObject({ date: "2027-05-01", filingDeadline: null, confidence: "none", checkedOn: null });
  });
  it("drops people who did not file and adds those the list lacks, once each", () => {
    const race = readRace(row(), { on: "2026-12-23", confidence: "none", sources: [], out: ["Bo Two"], candidates: [{ name: "Ana One", party: "Democratic" }, { name: "Cy Three", party: "Republican" }] });
    expect(race.candidates.map(candidateText)).toEqual(["Ana One (Democratic)", "Cy Three (Republican)"]);
    expect(candidateText({ name: "Bo Two" })).toBe("Bo Two (party not given)");
  });
  it("names offices the way each state does", () => {
    const office = (patch: Partial<ListedRace>): string => readRace(row(patch)).office;
    expect(office({ state: "WI", chamber: "lower", district: "15" })).toBe("Wisconsin Assembly 15");
    expect(office({ state: "MN", chamber: "congress", district: "3" })).toBe("MN-3, U.S. House");
    expect(office({ state: "DC", chamber: "council", district: "4" })).toBe("DC Council, Ward 4");
    expect(office({ state: "DC", chamber: "council", district: "At-large" })).toBe("DC Council, At-large");
  });
});

describe("the list", () => {
  const races = specialElections(NOW);
  it("matches every check to a listed race", () => {
    const ids = new Set((listed.races as ListedRace[]).map(raceId));
    // The U.S. Senate is entered by hand, because the running lists leave it out.
    const byHand = Object.entries(checked as Record<string, { listed?: ListedRace }>).filter(([, one]) => one.listed);
    expect(Object.keys(checked).filter((id) => !ids.has(id))).toEqual(byHand.map(([id]) => id));
    for (const [id, one] of byHand) expect(raceId(one.listed!)).toBe(id);
    expect(races.find(({ id }) => id === "mn-senate-1")).toMatchObject({ office: "Minnesota, U.S. Senate", primary: "2027-08-10", seat: { label: "MN-S1" }, successor: { name: "Kelly Morrison" } });
  });
  it("puts the race with the soonest next day first and those with no date last", () => {
    const days = races.map((race) => nextDay(race, NOW) ?? "9999");
    expect(days).toEqual([...days].sort());
    expect(new Set(races.map(({ id }) => id)).size).toBe(races.length);
  });
  it("keeps every checked date in order, with a runoff after the round it settles", () => {
    for (const race of races) {
      const days = [race.filingDeadline, race.primary, race.date].filter((day): day is string => day !== null);
      expect(days, race.id).toEqual([...days].sort());
      expect([...days, race.runoff].every((day) => day === null || /^20\d\d-\d\d-\d\d$/.test(day)), race.id).toBe(true);
      if (race.runoff) expect(race.runoff > (race.runoff > race.date! ? race.date! : race.primary!), race.id).toBe(true);
    }
  });
  it("keeps a race on the list between its primary runoff and its election", () => {
    const race = races.find(({ runoff, date }) => runoff && date && runoff < date)!;
    expect(runoffName(race)).toBe("Primary runoff");
    expect(specialElections(new Date(`${race.date}T12:00:00Z`)).some(({ id }) => id === race.id)).toBe(true);
    expect(runoffName({ date: "2027-04-06", runoff: "2027-05-04" })).toBe("Runoff");
  });
  it("has a page behind each date it calls official", () => {
    for (const race of races.filter(({ confidence }) => confidence === "official")) expect(race.official, race.id).toMatch(/^https?:\/\//);
  });
  it("shuts a race the day after its deadline and drops it after the vote", () => {
    const race = races.find(({ filingDeadline, date, runoff }) => filingDeadline && date && !(runoff && runoff < date))!, after = (day: string): Date => new Date(new Date(`${day}T18:00:00Z`).getTime() + 86_400_000);
    expect(filingShut(race, new Date(`${race.filingDeadline}T18:00:00Z`))).toBe(false);
    expect(filingShut(race, after(race.filingDeadline!))).toBe(true);
    expect(filingShut({ filingDeadline: null }, after("2030-01-01"))).toBe(false);
    expect(specialElections(after(race.runoff ?? race.date!)).some(({ id }) => id === race.id)).toBe(false);
  });
  it("finds a seat's race until it is decided", () => {
    const race = races.find(({ seat, date }) => seat && date)!;
    expect(specialFor(race.seat!.id, NOW)?.id).toBe(race.id);
    expect(specialFor(race.seat!.id, new Date("2030-01-01T00:00:00Z"))).toBeNull();
    expect(specialFor("seat_house_ny_14_current", NOW)).toBeNull();
  });
  it("puts a special election before the seat's regular one", () => {
    expect(electionWords({ id: "seat_senate_mn_1_current", nextElection: 2030 }, NOW)).toBe("Special election in 2027, regular election in 2030.");
    expect(electionWords({ id: "seat_senate_mn_1_current", nextElection: 2030 }, new Date("2028-01-05T12:00:00Z"))).toBe("Next election 2030.");
    expect(electionWords({ id: "seat_house_ny_12_current", nextElection: 2028 }, NOW)).toBe("Next election 2028.");
  });
  it("gives a reason wherever it has no result for president", () => {
    for (const race of races) expect(race.president === null, race.id).toBe(race.presidentReason !== null);
  });
  it("writes one line a race, with a minus sign a spreadsheet reads as a number", () => {
    const [header, ...lines] = parseDelimited(specialsCsv(races)), margins = lines.map((line) => line[header!.indexOf("harris_margin_2024")]!);
    expect(lines).toHaveLength(races.length);
    expect(margins.every((value) => value === "" || /^-?\d+\.\d$/.test(value))).toBe(true);
    expect(margins.some((value) => value.startsWith("-"))).toBe(true);
  });
  it("writes each day as its own all-day event", () => {
    const race = races.find(({ filingDeadline, date }) => filingDeadline && date)!, file = specialsCalendar([race], "https://example.org/special-elections");
    expect(file.match(/BEGIN:VEVENT/g)!.length).toBe([race.filingDeadline, race.primary, race.date, race.runoff].filter(Boolean).length);
    expect(file).toContain(`DTSTART;VALUE=DATE:${race.filingDeadline!.replace(/-/g, "")}`);
    expect(file).toContain("last day to file");
  });
});
