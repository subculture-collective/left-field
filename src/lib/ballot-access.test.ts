import { describe, expect, it } from "vitest";

import file from "@/rapid-acquisition/ballot-access.json";

import { BALLOT_STATES, ballotCsv, ballotQuerySearch, ballotRule, ballotWords, feeAmount, findBallot, guideCovers, parseBallotQuery, petitionGoal, routeCounts, type BallotRoute, type BallotRule } from "./ballot-access";
import { seatFacts } from "./seat-facts";

const NOW = new Date("2026-12-23T18:00:00Z");
const say = (route: BallotRoute, signatures: BallotRule["signatures"], fee: BallotRule["fee"]) => ballotWords({ route, signatures, fee });

describe("ballot access", () => {
  it("has a rule for every state and office that has a seat", () => {
    const missing = [...new Set(seatFacts().map(({ stateCode, chamber }) => `${stateCode} ${chamber}`))].filter((key) => { const [code, chamber] = key.split(" "); return ballotRule(code!, chamber as BallotRule["chamber"]) === null; });
    expect(missing).toEqual([]);
    expect(BALLOT_STATES).toHaveLength(51);
    expect(ballotRule("NE", "state_house")).toBeNull();
    expect(ballotRule("ZZ", "house")).toBeNull();
  });

  it("cites a page with the words it rests on for every rule", () => {
    for (const code of BALLOT_STATES) for (const office of ["house", "senate", "governor", "state_senate", "state_house"] as const) {
      const rule = ballotRule(code, office);
      if (!rule) continue;
      expect(rule.pages.length, `${code} ${office}`).toBeGreaterThan(0);
      for (const page of rule.pages) { expect(page.url).toMatch(/^https?:\/\//); expect(page.quotes.length).toBeGreaterThan(0); }
      // What the route promises is there to be said.
      if (["signatures", "either", "both", "convention"].includes(rule.route)) expect(rule.signatures, `${code} ${office}`).not.toBeNull();
      if (["fee", "either", "both"].includes(rule.route)) expect(rule.fee, `${code} ${office}`).not.toBeNull();
      const { min, max, cap, rule: how } = rule.signatures ?? {};
      if (rule.signatures) expect(min ?? cap ?? how, `${code} ${office}`).toBeDefined();
      if (min !== undefined && max !== undefined) expect(max).toBeGreaterThan(min);
      expect(ballotWords(rule)).not.toMatch(/undefined|null|\.\.|,,|\$NaN/);
    }
    expect(file.checkedOn).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  it("keeps the figures a candidate would check first", () => {
    expect(ballotWords(ballotRule("AL", "house")!)).toBe("A fee of $3,480.");
    expect(ballotWords(ballotRule("IN", "house")!)).toBe("A declaration of candidacy. There is no fee and no petition.");
    expect(ballotRule("NY", "house")).toMatchObject({ route: "signatures", signatures: { cap: 1250 } });
    expect(ballotRule("IL", "governor")).toMatchObject({ signatures: { min: 5000, max: 10_000 } });
    expect(ballotRule("PA", "house")).toMatchObject({ route: "both", signatures: { min: 1000 }, fee: { dollars: 150 } });
  });

  it("says each kind of rule in a sentence", () => {
    const who = "registered Democrats";
    expect(say("signatures", { min: 1000, max: 2000, who }, null)).toBe("1,000 to 2,000 signatures from registered Democrats.");
    expect(say("signatures", { min: 4500, rule: "at least 500 in each congressional district", who }, null)).toBe("4,500 signatures from registered Democrats (at least 500 in each congressional district).");
    expect(say("signatures", { rule: "2% of them", who }, null)).toBe("Signatures from registered Democrats. How many: 2% of them.");
    expect(say("either", { cap: 500, rule: "500, or 2% of the vote, whichever is less", who }, { dollars: 3125 })).toBe("A fee of $3,125, or up to 500 signatures from registered Democrats. How many: 500, or 2% of the vote, whichever is less.");
    expect(say("either", { min: 10_000, who }, { rule: "0.5% of the salary" })).toBe("10,000 signatures from registered Democrats, or a fee: 0.5% of the salary.");
    expect(say("both", { min: 50, who }, { dollars: 85 })).toBe("50 signatures from registered Democrats, and a fee of $85.");
    expect(say("convention", { min: 7000, who }, { dollars: 485 })).toBe("Enough of the vote at the party’s convention, or 7,000 signatures from registered Democrats. Either way, a fee of $485.");
    expect(feeAmount(117.73)).toBe("$117.73");
    expect(feeAmount(2695.6)).toBe("$2,695.60");
  });

  it("plans for half again as many signatures, never past the most that count", () => {
    const goal = (signatures: Omit<NonNullable<BallotRule["signatures"]>, "who">) => petitionGoal({ signatures: { ...signatures, who: "voters" } });
    expect(goal({ min: 1000 })).toEqual({ needed: 1000, atMost: false, collect: 1500, hours: 150 });
    expect(goal({ min: 1000, max: 1250 })).toMatchObject({ collect: 1250, hours: 125 });
    expect(goal({ cap: 1250, rule: "or 5%" })).toMatchObject({ needed: 1250, atMost: true, collect: 1880 });
    expect(goal({ rule: "2% of them" })).toBeNull();
    // Two people who sign beside the candidate are not a petition drive.
    expect(goal({ min: 2 })).toBeNull();
    expect(petitionGoal(null)).toBeNull();
  });

  it("filters, sorts and keeps the choice in the address", () => {
    expect(parseBallotQuery({ office: "mayor", route: "toString", sort: ["fee"] })).toEqual({ office: "house", route: "", sort: "name" });
    expect(ballotQuerySearch({ office: "house", route: "", sort: "name" })).toBe("");
    expect(ballotQuerySearch({ office: "senate", route: "fee" })).toBe("?office=senate&route=fee");
    const rows = findBallot(parseBallotQuery({ sort: "signatures" }), NOW), sizes = rows.map(({ rule }) => rule.signatures?.min ?? rule.signatures?.cap ?? -1);
    expect(rows).toHaveLength(51);
    expect(sizes).toEqual([...sizes].sort((left, right) => right - left));
    expect(findBallot(parseBallotQuery({ route: "fee" }), NOW)).toHaveLength(routeCounts("house").fee);
    const soon = findBallot(parseBallotQuery({ sort: "soon" }), NOW).flatMap(({ filing }) => filing?.deadline.date ?? []);
    expect(soon).toEqual([...soon].sort());
    expect(Object.values(routeCounts("house")).reduce((sum, count) => sum + count, 0)).toBe(51);
  });

  it("does not repeat what the coming election's own guide says", () => {
    expect(guideCovers({ stateCode: "VA", chamber: "state_senate", nextElection: 2027 })).toBe(true);
    expect(guideCovers({ stateCode: "CO", chamber: "house", nextElection: 2028 })).toBe(false);
    expect(guideCovers({ stateCode: "CO", chamber: "house", nextElection: null })).toBe(false);
  });

  it("writes one spreadsheet row for each state and office", () => {
    const lines = ballotCsv().trim().split("\r\n").length > 1 ? ballotCsv().trim().split("\r\n") : ballotCsv().trim().split("\n");
    expect(lines[0]).toMatch(/^state,office,what_it_takes/);
    expect(lines).toHaveLength(1 + Object.values(file.states).reduce((sum, state) => sum + Object.keys(state.offices).length, 0));
  });
});
