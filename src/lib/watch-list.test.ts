import { describe, expect, it } from "vitest";

import { byFiling, change, changes, cleanList, drop, EMPTY_LIST, factsOf, firstSeen, keep, listFile, mergeLists, newHeadlines, readListFile, WATCH_LIMIT, type Headline, type WatchedFacts, type WatchedSeat } from "./watch-list";
import { watchedSeat, watchReply } from "./watched-seats";
import { seatFactsFor } from "./seat-facts";

const day = (date: string): string => date;
const facts: WatchedFacts = { holder: "Ann Lee", party: "Republican", nextElection: 2028, score: 40, filing: null, primary: "2028-05-16", lastPrimary: "unopposed, 2026", lastGeneral: "R+4.0, 2026", registered: [{ name: "Ann Lee Jr", party: "Democratic", active: false }], running: null, unionElections: 4, unionWins: 2, newsThrough: "2026-12-20" };

describe("a list of kept seats", () => {
  it("keeps each seat once, in the order they were added, up to the limit", () => {
    const list = keep(keep(EMPTY_LIST, ["seat_house_pa_10_current"]), ["seat_house_ny_16_current", "seat_house_pa_10_current"]);
    expect(list.seats.map(({ id }) => id)).toEqual(["seat_house_pa_10_current", "seat_house_ny_16_current"]);
    expect(drop(list, "seat_house_pa_10_current").seats).toHaveLength(1);
    expect(keep(EMPTY_LIST, Array.from({ length: WATCH_LIMIT + 5 }, (_, index) => `seat_house_xx_${index}_current`)).seats).toHaveLength(WATCH_LIMIT);
  });
  it("reads back its own file and refuses anything else", () => {
    const list = change(keep(EMPTY_LIST, ["seat_house_pa_10_current"]), "seat_house_pa_10_current", { stage: "talking", next: "Call the county chair", seen: facts });
    expect(readListFile(listFile(list))).toEqual(list);
    for (const other of ["", "null", "[]", "{}", '{"schema":"left-field-brief-v1","seats":[]}']) expect(readListFile(other)).toBeNull();
  });
  it("drops what is not a seat and mends a stage it does not know", () => {
    expect(cleanList({ seats: [null, 3, { id: "<script>" }, { id: "seat_house_pa_10_current", stage: "toString", next: 7, seen: "x" }] }).seats).toEqual([{ id: "seat_house_pa_10_current", stage: "watching", next: "", seen: null }]);
  });
  it("lets an opened file win for its own seats and keeps the others", () => {
    const mine = change(keep(EMPTY_LIST, ["seat_a_1", "seat_b_1"]), "seat_a_1", { next: "old" }), file = change(keep(EMPTY_LIST, ["seat_a_1"]), "seat_a_1", { next: "new" });
    expect(mergeLists(mine, file).seats.map(({ id, next }) => [id, next])).toEqual([["seat_a_1", "new"], ["seat_b_1", ""]]);
  });
});

describe("what changed between two visits", () => {
  it("says nothing when nothing moved", () => { expect(changes(facts, { ...facts }, day)).toEqual([]); });
  it("names each change", () => {
    const now: WatchedFacts = { ...facts, holder: "Bo Diaz", party: "Democratic", score: 61.25, filing: "2028-03-07", primary: "2028-05-23", registered: [{ name: "Ann Lee Jr", party: "Democratic", active: true }, { name: "Cy Roe", party: "Republican", active: false }], unionElections: 6, unionWins: 3, lastGeneral: "D+1.0, 2027" };
    expect(changes(facts, now, day)).toEqual([
      "New holder: Bo Diaz (Democratic). It was Ann Lee.", "Filing deadline set: 2028-03-07.", "Primary moved from 2028-05-16 to 2028-05-23.",
      "Ann Lee Jr (Democratic) reported over $5,000.", "Cy Roe (Republican) registered to run.", "Last general election now reads: D+1.0, 2027.", "2 more union elections counted, 1 won.", "Priority score: 61.3, was 40.0.",
    ]);
  });
  it("does not call last cycle's candidates withdrawn when the next election changes", () => {
    expect(changes(facts, { ...facts, nextElection: 2030, registered: [] }, day)).toEqual(["Next election: 2030, was 2028."]);
  });
});

describe("headlines since the last visit", () => {
  const headline = (date: string): Headline => ({ date, title: `Lee on ${date}`, url: `https://example.com/${date}`, paper: "example.com" });
  const news: WatchedSeat["news"] = { winner: null, stories: 3, weeks: 13, all: "/in-the-news?name=Ann+Lee#list", headlines: [headline("2026-12-24"), headline("2026-12-20"), headline("2026-12-01")] };
  it("names only those from the days after the last reading", () => {
    expect(newHeadlines(facts, { news }).map(({ date }) => date)).toEqual(["2026-12-24"]);
    expect(newHeadlines({ ...facts, newsThrough: "2026-12-27" }, { news })).toEqual([]);
    expect(newHeadlines(facts, { news: null })).toEqual([]);
  });
  it("starts a list saved before the site read papers from today, and keeps what that list last saw", () => {
    const older = { ...facts } as Partial<WatchedFacts>; delete (older as { newsThrough?: string }).newsThrough;
    const today: WatchedFacts = { ...facts, holder: "Bo Diaz", newsThrough: "2026-12-27" };
    expect(newHeadlines(older as WatchedFacts, { news })).toEqual([]);
    expect(firstSeen(older as WatchedFacts, today)).toEqual({ ...facts, newsThrough: "2026-12-27" });
    expect(firstSeen(facts, today)).toBe(facts);
    expect(firstSeen(null, today)).toEqual(today);
  });
});

describe("today's facts for kept seats", () => {
  it("answers for known seats, names the unknown and gives their dates once each", () => {
    const reply = watchReply(["seat_house_pa_10_current", "seat_house_ny_16_current", "seat_gone"]);
    expect(reply.seats.map(({ label }) => label)).toEqual(["PA-10", "NY-16"]);
    expect(reply.unknown).toEqual(["seat_gone"]);
    expect(reply.calendar).toContain("BEGIN:VEVENT");
    expect(new Set(reply.calendar.match(/UID:.*/g))).toHaveProperty("size", reply.calendar.match(/UID:.*/g)!.length);
  });
  it("names who has joined a state race, moved on in it, or dropped off the list", () => {
    const before: WatchedFacts = { ...facts, nextElection: 2027, registered: null, running: [{ name: "Ann Lee", said: "Democratic, considering it" }, { name: "Cy Roe", said: "Republican, running" }] };
    expect(changes(before, { ...before, running: [{ name: "Ann Lee", said: "Democratic, running" }, { name: "Di Moss", said: "Democratic, registered a committee" }] }, day)).toEqual([
      "Ann Lee is now listed as: Democratic, running. It was: Democratic, considering it.", "New in the race: Di Moss (Democratic, registered a committee).", "Cy Roe (Republican, running) is no longer listed.",
    ]);
    expect(changes({ ...before, running: null }, before, day)).toEqual([]);
    expect(watchedSeat(seatFactsFor("seat_state_nj_upper_23_1")!).running!.length).toBeGreaterThan(0);
  });
  it("leaves the holder out of the people registered against them, and tracks no one for a state office", () => {
    const house = watchedSeat(seatFactsFor("seat_house_ny_16_current")!), state = watchedSeat(seatFactsFor("seat_state_ny_lower_57_1")!);
    expect(house.registered?.some(({ name }) => name === house.holder)).toBe(false);
    expect(state.registered).toBeNull();
    expect(Object.keys(factsOf(state))).not.toContain("label");
  });
  it("carries the newest headlines about a Democrat, and says when nobody is followed", () => {
    const [ny, sc] = watchReply(["seat_house_ny_14_current", "seat_house_sc_02_current"]).seats;
    expect(ny!.news!.headlines).toHaveLength(4);
    expect(ny!.news!.headlines.map(({ date }) => date)).toEqual(ny!.news!.headlines.map(({ date }) => date).sort().reverse());
    expect(ny!.news!.all).toBe("/in-the-news?name=Alexandria+Ocasio-Cortez&state=NY#list");
    expect(ny!.news!.headlines[0]!.date <= ny!.newsThrough).toBe(true);
    expect([sc!.party, sc!.news]).toEqual(["Republican", null]);
  });
  it("sorts by filing day and puts seats passed on at the end", () => {
    const row = (label: string, filing: string | null, stage: "watching" | "passed" = "watching") => ({ kept: { id: label, stage, next: "", seen: null }, now: { ...facts, id: label, label, office: "", stateCode: "", rank: null, unscoredReason: null, filingTime: null, filingNote: null, president: null, news: null, filing } satisfies WatchedSeat });
    expect([row("Later", "2028-03-01"), row("Passed", "2027-01-05", "passed"), row("Unset", null), row("First", "2027-02-01")].sort(byFiling).map(({ now }) => now.label)).toEqual(["First", "Later", "Unset", "Passed"]);
  });
});
