import { describe, expect, it } from "vitest";

import { electorateFor, electorateSeats, ELECTORATES, FEW_VOTES, leftVoteFor, leftVoteNote, leftVoteWords, orderPrimaryPrecincts, percent, primariesFor, primaryCsv, primaryOrders, primaryPrecinctName, primarySources, sharesInWords } from "./primary-precincts";
import { seatFacts } from "./seat-facts";

const STATES = ["MA", "MD", "ME", "MN", "NC", "NY", "PA", "RI"], facts = seatFacts(), seat = (label: string) => facts.find((one) => one.label === label)!;
const contestsOf = (label: string) => primariesFor(seat(label)).contests ?? [];

describe("Democratic primaries by precinct", () => {
  it("adds up to the published totals", () => {
    const totals = (id: string) => { const { people, totals: votes, cast } = electorateFor(id); return { ...Object.fromEntries(people.map((name, at) => [name, votes[at]])), cast }; };
    expect(totals("ny-mayor-2025")).toMatchObject({ "Zohran Mamdani": 469_642, "Andrew Cuomo": 387_137 });
    expect(totals("me-senate-2026")).toMatchObject({ "Graham Platner": 156_084, "Janet Mills": 41_644, cast: 216_402 });
    // Every ballot is in one state house district at most. Maine's split towns and Rhode Island's districts without a Democrat are in none.
    for (const id of ELECTORATES) {
      const all = electorateFor(id), lower = [...all.rows.values()].filter(({ key }) => key.startsWith("lower|")).reduce((sum, { cast }) => sum + cast, 0);
      expect(lower, id).toBeLessThanOrEqual(all.cast);
      if (all.state === "MA" || all.state === "MN") expect(lower / all.cast, id).toBeGreaterThan(0.99);
    }
  });
  it("gives each district's rows and the district's total the same numbers", () => {
    for (const code of STATES) for (const one of facts.filter(({ stateCode }) => stateCode === code)) {
      const answer = primariesFor(one);
      if (answer.contests === null) { expect(answer.reason, one.label).toMatch(/\.$/); continue; }
      for (const contest of answer.contests) {
        expect(contest.precincts.reduce((sum, { cast }) => sum + cast, 0), one.label).toBe(contest.cast);
        expect(contest.totals.reduce((sum, votes) => sum + votes, contest.others), one.label).toBe(contest.cast);
        contest.people.forEach((name, at) => expect(contest.precincts.reduce((sum, { votes }) => sum + votes[at]!, 0), `${one.label} ${name}`).toBe(contest.totals[at]));
        const placed = contest.precincts.filter(({ central }) => !central), last = placed.at(-1);
        if (last) expect(last.runningTotal! + contest.centralShare).toBeCloseTo(100, 6);
        if (contest.whole) contest.whole.ranks.forEach((rank) => { expect(rank).toBeGreaterThanOrEqual(1); expect(rank).toBeLessThanOrEqual(contest.whole!.of); });
      }
    }
  });
  it("agrees with the primaries the site already had", () => {
    const [decker] = contestsOf("MA House 25th Middlesex");
    expect(decker).toMatchObject({ own: true, day: "2026-09-01" }); expect(decker!.totals.slice(0, 2)).toEqual([4_311, 3_750]);
    const [foushee] = contestsOf("NC-04"); expect(foushee!.totals.slice(0, 2)).toEqual([61_776, 60_605]);
  });
  it("says why a seat has none", () => {
    expect(primariesFor(seat("WI-02")).reason).toMatch(/only for Massachusetts, Minnesota/);
    expect(primariesFor(seat("MA-S1")).reason).toMatch(/Everyone in Massachusetts votes for this office/);
    expect(primariesFor(seat("NY-24")).reason).toMatch(/outside the city/);
    const reasons = facts.filter(({ stateCode, chamber }) => stateCode === "RI" && chamber.startsWith("state_")).flatMap((one) => primariesFor(one).reason ?? []);
    expect(new Set(reasons)).toEqual(new Set(["Rhode Island’s file shows which precincts are in a district only through the Democrats who ran there, and none ran for this seat in 2026."]));
  });
  it("orders precincts and keeps tiny ones out of the top", () => {
    const contest = contestsOf("NY-07").find(({ own }) => !own)!, keys = primaryOrders(contest).map(([key]) => key);
    expect(keys).toEqual(["votes", ...contest.people.map((_, at) => `for-${at}`), ...contest.people.map((_, at) => `share-${at}`), "close", "name"]);
    const best = orderPrimaryPrecincts(contest.precincts, "share-0"), shares = best.filter(({ cast }) => cast >= FEW_VOTES).map(({ votes, cast }) => percent(votes[0]!, cast));
    expect(best[0]!.cast).toBeGreaterThanOrEqual(FEW_VOTES); expect(shares).toEqual([...shares].sort((left, right) => right - left)); expect(best).toHaveLength(contest.precincts.length);
    expect(orderPrimaryPrecincts(contest.precincts, "votes", contest.precincts[3]!.name)).toContain(contest.precincts[3]);
    expect(orderPrimaryPrecincts(contest.precincts, "votes", "nowhere at all")).toEqual([]);
    expect(primaryCsv(contest).trim().split(/\r?\n/)).toHaveLength(contest.precincts.length + 1);
  });
  it("writes names and shares as people read them", () => {
    expect(primaryPrecinctName("MN", "MINNEAPOLIS W-6 P-04")).toBe("Minneapolis, ward 6, precinct 4"); expect(primaryPrecinctName("NC", "01-02")).toBe("Precinct 01-02");
    expect(sharesInWords(["A", "B", "C", "D"], [60, 30, 6, 4], 100)).toBe("A 60%, B 30%, C 6%"); expect(sharesInWords(["A", "B"], [501, 499], 1_000)).toBe("A 50.1%, B 49.9%");
  });
  it("names a source for every state", () => {
    for (const code of STATES) { expect(primarySources(code).length, code).toBeGreaterThan(0); for (const { url } of primarySources(code)) expect(url).toMatch(/^https:\/\//); }
  });
});

describe("how the candidate Bernie Sanders endorsed did in a seat", () => {
  it("compares the district with the whole state or city", () => {
    const davila = leftVoteFor(seat("NY House 53"))!;
    expect(davila).toMatchObject({ name: "Zohran Mamdani", rank: 1, of: 65 }); expect(davila.here).toBeGreaterThan(75);
    expect(leftVoteWords(davila)).toBe("Zohran Mamdani, whom Bernie Sanders endorsed, got 75% of first choices here in the 2025 Democratic primary for mayor of New York City, against 44% in the whole city."); expect(leftVoteNote(davila)).toBe("Zohran Mamdani for mayor, 2025. 44% in the whole city");
    expect(leftVoteWords(leftVoteFor(seat("ME House 14"))!)).toMatch(/against 72% in all of Maine\. Graham Platner withdrew/);
  });
  it("says nothing where he endorsed nobody, or where nothing was counted", () => { expect(leftVoteFor(seat("RI House 8"))).toBeNull(); expect(leftVoteFor(seat("WI-02"))).toBeNull(); expect(leftVoteFor(seat("MA-S1"))).toBeNull(); });
  it("knows who he endorsed in each primary it names one for", () => {
    for (const id of ELECTORATES) { const { sanders, people } = electorateFor(id); if (sanders) expect(people[sanders.at], id).toBeTruthy(); }
    expect(electorateSeats("ny-mayor-2025").every(({ row, ranks }) => row.cast > 0 && ranks.length === row.totals.length)).toBe(true);
  });
});
