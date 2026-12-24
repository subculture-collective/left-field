import { describe, expect, it } from "vitest";

import { SPENDING_FLOOR, SPENDING_ORDER, spendingOf } from "./challenger-spending";
import { parseDelimited } from "./polling/csv";
import { challengeQuerySearch, challengesCsv, challengesTo, fieldSizes, findChallenges, improved, moneyBands, parseChallengeQuery, primaryChallenges, rematches, spendingGroups, TWO_MEMBER_PRIMARIES, winners } from "./primary-challenges";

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
  it("reads the report for the primary itself, not one for a special election or a runoff", () => {
    const found = (name: string, year: number) => primaryChallenges().find(({ challenger, year: one }) => challenger === name && one === year)!;
    // New Jersey's 11th held a special primary in February 2026, four months before this one.
    expect(found("Donald Cresitello", 2026).raised).toMatchObject({ dollars: 110_000, through: "2026-05-13" });
    // Texas's 28th went to a runoff in May 2022. The primary was on March 1.
    expect(found("Jessica Cisneros", 2022).raised!.through).toMatch(/^2022-02-/);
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

describe("what challengers paid for", () => {
  it("sorts every payment into one kind", () => {
    const spent = primaryChallenges().flatMap((one) => { const found = spendingOf(one); return found ? [found] : []; });
    expect(spent.length).toBeGreaterThan(90);
    for (const { total, kinds, polls, research } of spent) {
      expect(total).toBeGreaterThanOrEqual(SPENDING_FLOOR);
      expect(Math.abs(sum(Object.values(kinds)) - total)).toBeLessThan(6);
      expect(polls + research).toBeLessThanOrEqual(total);
    }
  });
  it("gives each group shares that add up to the whole", () => {
    const groups = spendingGroups();
    expect(groups.map(({ label }) => label)).toEqual(["Won", "Lost with 40% or more", "Lost with less"]);
    for (const { kinds, campaigns, polled, researched } of groups) {
      expect(sum(SPENDING_ORDER.map((kind) => kinds[kind].share))).toBeCloseTo(100, 0);
      expect(Math.max(polled, researched)).toBeLessThanOrEqual(campaigns);
    }
  });
  it("puts what each one paid in the download, and nothing where it is not known", () => {
    const [head, ...lines] = parseDelimited(challengesCsv(primaryChallenges())), at = head!.indexOf("paid_out_dollars");
    expect(head!.slice(at, -2)).toEqual(["paid_out_dollars", "paid_out_through", "paid_for_ads", "paid_for_mail", "paid_for_staff", "paid_for_raising_money", "paid_for_office_travel_legal", "paid_for_consultants", "paid_for_canvassing_calls_texts", "paid_for_polls_research", "paid_for_unclear"]);
    const unknown = lines.filter((line) => line[at] === "");
    expect(unknown.length).toBeGreaterThan(0); expect(unknown.every((line) => line.slice(at + 2, -2).every((cell) => cell === ""))).toBe(true);
  });
  it("links each campaign to its own page at the FEC in the download", () => {
    const [head, ...lines] = parseDelimited(challengesCsv(primaryChallenges())), link = /^https:\/\/www\.fec\.gov\/data\/candidate\/H\d[A-Z]{2}\d{5}\/\?cycle=20\d\d&election_full=false$/;
    expect(head!.slice(-2)).toEqual(["challenger_page_at_the_fec", "member_page_at_the_fec"]);
    expect(lines.every((line) => link.test(line.at(-1)!))).toBe(true);
    // Somebody who never registered has no page, and no report either.
    const reported = head!.indexOf("raised_dollars"), without = lines.filter((line) => !link.test(line.at(-2)!));
    expect(without.length).toBeGreaterThan(0); expect(without.every((line) => line.at(-2) === "" && line[reported] === "")).toBe(true);
  });
});
