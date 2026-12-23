import { describe, expect, it } from "vitest";

import { challengeQuerySearch, challengesCsv, challengesTo, fieldSizes, findChallenges, improved, moneyBands, parseChallengeQuery, primaryChallenges, rematches, TWO_MEMBER_PRIMARIES, winners } from "./primary-challenges";

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

describe("challenges to sitting House Democrats", () => {
  it("has the ones everyone remembers", () => {
    expect(winners().map(({ challenger, seat, year }) => `${year} ${seat} ${challenger}`)).toEqual(expect.arrayContaining(["2018 NY-14 Alexandria Ocasio-Cortez", "2018 MA-7 Ayanna Pressley", "2020 MO-1 Cori Bush", "2024 NY-16 George Latimer"]));
    expect(winners()).toHaveLength(14);
  });
  it("takes money from before the primary, not after it", () => {
    const one = primaryChallenges().find(({ challenger, year }) => challenger === "Alexandria Ocasio-Cortez" && year === 2018)!;
    expect(one.raised!.through).toBe("2018-06-06");
    expect(one.raised!.dollars).toBeLessThan(400_000);
    for (const { raised, year, challenger } of primaryChallenges()) if (raised?.through) expect(raised.through.slice(0, 4), challenger).toBe(String(year));
  });
  it("keeps shares inside the primary", () => {
    for (const { share, holderShare, field, won, runoff, votes, total } of primaryChallenges()) {
      expect(share + holderShare).toBeLessThanOrEqual(100.001);
      expect(votes).toBeLessThanOrEqual(total);
      expect(field).toBeGreaterThan(0);
      if (won && !runoff) expect(share).toBeGreaterThan(holderShare);
    }
  });
  it("leaves out primaries between two sitting members", () => {
    const met = new Set(TWO_MEMBER_PRIMARIES.map(({ year, seat }) => `${year}${seat}`));
    expect(primaryChallenges().filter(({ year, seat }) => met.has(`${year}${seat}`))).toEqual([]);
  });
  it("matches outside money to the person it was spent on", () => {
    const latimer = winners().find(({ challenger }) => challenger === "George Latimer")!;
    expect(latimer.outside!.againstHolder).toBeGreaterThan(5_000_000);
    expect(latimer.outside!.forThem).toBeGreaterThan(1_000_000);
  });
});

describe("what they add up to", () => {
  it("puts each challenger in one band", () => {
    const bands = moneyBands();
    expect(sum(bands.map(({ challengers }) => challengers))).toBe(primaryChallenges().length);
    expect(sum(bands.map(({ won }) => won))).toBe(winners().length);
    expect(bands.at(-1)!.median).toBeGreaterThan(bands[0]!.median);
    expect(bands.every(({ low, median, high }) => low <= median && median <= high)).toBe(true);
  });
  it("counts each primary once by the size of its field", () => {
    const fields = fieldSizes();
    expect(sum(fields.map(({ contests }) => contests))).toBe(new Set(primaryChallenges().map(({ year, seat }) => `${year}${seat}`)).size);
    expect(sum(fields.map(({ lost }) => lost))).toBe(winners().length);
  });
  it("finds second tries against the same member", () => {
    const again = rematches(), bush = again.find(({ person }) => person === "Cori Bush")!;
    expect(bush.runs.map(({ year, won }) => [year, won])).toEqual([[2018, false], [2020, true]]);
    expect(improved(again).length).toBeLessThan(again.length);
  });
  it("lists a member's challengers newest first", () => {
    const rows = challengesTo("D000197");
    expect(rows.map(({ year }) => year)).toEqual([...rows.map(({ year }) => year)].sort((left, right) => right - left));
    expect(rows.every(({ holder }) => holder === "Diana DeGette")).toBe(true);
    expect(challengesTo("nobody")).toEqual([]);
  });
});

describe("the list", () => {
  it("ignores choices it does not know and keeps the rest in the address", () => {
    expect(parseChallengeQuery({ state: "zz", year: "x", sort: "best" })).toEqual({ state: "", year: "", sort: "share" });
    expect(challengeQuerySearch(parseChallengeQuery({ state: "ny", sort: "raised" }), 3)).toBe("?state=NY&sort=raised&page=3");
  });
  it("puts people with no report last when ordered by money", () => {
    const rows = findChallenges(parseChallengeQuery({ sort: "raised" })), silent = rows.findIndex(({ raised }) => raised === null);
    expect(rows.slice(silent).every(({ raised }) => raised === null)).toBe(true);
  });
  it("downloads one row a challenge and says when a report is missing", () => {
    const rows = findChallenges(parseChallengeQuery({ year: "2022" })), lines = challengesCsv(rows).trim().split("\r\n");
    expect(lines).toHaveLength(rows.length + 1);
    expect(lines.some((line) => line.includes("no report"))).toBe(true);
  });
});
