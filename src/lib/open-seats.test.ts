import { describe, expect, it } from "vitest";

import departures from "@/rapid-acquisition/announced-departures.json";
import limits from "@/rapid-acquisition/open-seats.json";

import { findOpenSeats, LIMIT_RULES, openQuerySearch, openSeatFor, openSeats, openSeatsCsv, openYears, parseOpenQuery, termLimitFor } from "./open-seats";
import { parseDelimited } from "./polling/csv";
import { sameSurname, seatAt, seatsAt, type RacePlace } from "./race-seats";
import { seatAhead } from "./seat-ahead";
import { seatFacts, type SeatFacts } from "./seat-facts";
import { holderSentence } from "./seat-words";
import { specialElections } from "./special-elections";

const NOW = new Date("2026-12-23T18:00:00Z"), seats = seatFacts(), labelled = (label: string): SeatFacts => seats.find((seat) => seat.label === label)!;

describe("finding the seat a report means", () => {
  it("compares surnames without accents, suffixes or hyphens in the way", () => {
    expect(sameSurname("Beryl Amedée", "Amedee")).toBe(true);
    expect(sameSurname("Joe Neal Jr.", "Joseph Neal")).toBe(true);
    expect(sameSurname("Andrea Stewart-Cousins", "Cousins")).toBe(true);
    expect(sameSurname("Ann Lee", "Bob Leeds")).toBe(false);
  });
  it("needs the holder's name where a district has several seats", () => {
    const place: RacePlace = { state: "NJ", chamber: "lower", district: "21", holder: "Andrew Macurdy" };
    expect(seatsAt(place)).toHaveLength(2);
    expect(seatAt(place)?.holder).toBe("Andrew Macurdy");
    expect(seatAt({ ...place, holder: "Nobody" })).toBeNull();
  });
  it("reads a House district with or without its zero, and a senator only by name", () => {
    expect(seatAt({ state: "SC", chamber: "congress", district: "02", holder: "Joe Wilson" })?.label).toBe("SC-02");
    expect(seatAt({ state: "SC", chamber: "congress", district: "2", holder: "Joe Wilson" })?.label).toBe("SC-02");
    expect(seatAt({ state: "NY", chamber: "senate", district: "", holder: "Nobody" })).toBeNull();
  });
});

describe("open seats", () => {
  it("gives every one a year still to come, a reason and a page behind it", () => {
    expect(openSeats().length).toBeGreaterThan(300);
    for (const { seat, year, why, source } of openSeats()) {
      expect(year, seat.id).toBeGreaterThanOrEqual(2027);
      expect(why, seat.id).toMatch(/^[A-Z].*\.$/);
      expect(source.url, seat.id).toMatch(/^https?:\/\//);
    }
  });
  it("applies a term limit only from the year it bars the holder", () => {
    for (const one of openSeats()) {
      const limit = one.kind === "limit" ? termLimitFor(one.seat) : null;
      if (limit) expect(limit.barredFrom, one.seat.id).toBeLessThanOrEqual(one.year);
    }
  });
  it("drops a limit once someone else holds the seat", () => {
    const [id] = (limits.holders as unknown as [string, string][])[0]!, seat = seats.find((one) => one.id === id)!;
    expect(termLimitFor(seat)).not.toBeNull();
    expect(termLimitFor({ ...seat, id: "seat_house_ny_14_current" })).toBeNull();
  });
  it("places every announced departure in a seat", () => {
    const lost = (departures.departures as unknown as (RacePlace & { why: string })[]).filter((one) => seatAt(one) === null);
    expect(lost.map(({ state, holder }) => `${state} ${holder}`)).toEqual([]);
  });
  it("leaves a seat that a special election fills first to that list", () => {
    const filling = new Set(specialElections().flatMap(({ seat }) => seat ? [seat.id] : []));
    expect(openSeats().filter(({ seat }) => filling.has(seat.id))).toEqual([]);
  });
  it("has a rule in words for each state it limits", () => {
    for (const code of new Set(openSeats().filter(({ kind, seat }) => kind === "limit" && seat.chamber.startsWith("state")).map(({ seat }) => seat.stateCode))) expect(LIMIT_RULES[code]?.rule, code).toBeTruthy();
  });
});

describe("the list of open seats", () => {
  it("starts with Democrats' seats through 2028, Harris's largest leads first", () => {
    const query = parseOpenQuery({}), rows = findOpenSeats(query), margins = rows.flatMap(({ seat }) => seat.president ? [seat.president.margin] : []);
    expect(rows.every(({ seat, year }) => seat.party === "Democratic" && year <= 2028)).toBe(true);
    expect(margins).toEqual([...margins].sort((left, right) => right - left));
    const blank = rows.findIndex(({ seat }) => seat.president === null);
    if (blank >= 0) expect(rows.slice(blank).every(({ seat }) => seat.president === null)).toBe(true);
    expect(openQuerySearch(query)).toBe("");
  });
  it("reaches past 2028 only when asked", () => {
    const later = openYears().filter((year) => year > 2028);
    expect(later.length).toBeGreaterThan(0);
    expect(findOpenSeats(parseOpenQuery({ party: "all", year: String(later[0]) })).every(({ year }) => year === later[0])).toBe(true);
  });
  it("leaves a seat with no figure out of every choice by president", () => {
    for (const lean of ["harris30", "harris10", "harris", "close", "trump"]) expect(findOpenSeats(parseOpenQuery({ party: "all", lean })).every(({ seat }) => seat.president !== null), lean).toBe(true);
  });
  it("drops a choice nobody offers and keeps the rest in the address", () => {
    expect(parseOpenQuery({ year: "1999", state: "NY'", chamber: "mayor", party: "toString", lean: "x", sort: "y" })).toEqual(parseOpenQuery({}));
    const query = parseOpenQuery({ year: "2028", state: "co", party: "all", sort: "soon" });
    expect(query.state).toBe("CO");
    expect(parseOpenQuery(Object.fromEntries(new URLSearchParams(openQuerySearch(query, 2).slice(1))))).toEqual(query);
  });
  it("writes one line a seat", () => {
    const rows = findOpenSeats(parseOpenQuery({ party: "all" })), [header, ...lines] = parseDelimited(openSeatsCsv(rows));
    expect(lines).toHaveLength(rows.length);
    expect(new Set(lines.map((line) => line[header!.indexOf("basis")]))).toEqual(new Set(["announced", "worked out from the year first elected", "the state’s own list or law"]));
    expect(lines.flat().filter((cell) => cell.startsWith("'-"))).toEqual([]);
  });
});

describe("what a seat's page says is ahead", () => {
  it("names the special election before anything else", () => {
    const race = specialElections(NOW).find(({ seat, date, filingDeadline }) => seat && date && filingDeadline)!, ahead = seatAhead(race.seat!, NOW)!;
    expect(ahead).toMatchObject({ kind: "special", page: `/special-elections#${race.id}` });
    expect(ahead.text).toMatch(/^voters fill this seat early, on [A-Z][a-z]+ \d+, 2027\. (?:Candidates file by|Filing has closed)/);
    expect(ahead.source?.url).toMatch(/^https?:/);
  });
  it("tells a seat with no incumbent from one whose limit comes later", () => {
    const open = openSeats().find(({ kind, seat }) => kind === "limit" && seat.chamber === "state_house")!, later = seats.find((seat) => { const limit = termLimitFor(seat); return limit !== null && seat.nextElection !== null && limit.barredFrom > seat.nextElection && !openSeatFor(seat.id) && seatAhead(seat, NOW)?.kind !== "special"; })!;
    expect(seatAhead(open.seat, NOW)).toMatchObject({ kind: "open", label: `No incumbent in ${open.year}` });
    expect(seatAhead(later, NOW)).toMatchObject({ kind: "limit", label: "Term limit", source: null });
    expect(seatAhead(labelled("NY-14"), NOW)?.text).toBe("Alexandria Ocasio-Cortez is running for the U.S. Senate in 2028.");
  });
  it("says nothing for a seat with nothing known ahead", () => expect(seatAhead(labelled("PA-10"), NOW)).toBeNull());
  it("turns a reason that starts with its verb into a sentence", () => {
    expect(holderSentence("A", "Resigned May 1, 2026.")).toBe("A resigned May 1, 2026.");
    expect(holderSentence("A", "Resigning May 1, 2027.")).toBe("A is resigning May 1, 2027.");
    expect(holderSentence("A", "Not running again.")).toBe("A is not running again.");
    expect(holderSentence("A", "Declared ineligible.")).toBe("A was declared ineligible.");
    expect(holderSentence("A", "Said this term will be his last.")).toBe("A said this term will be his last.");
  });
});
