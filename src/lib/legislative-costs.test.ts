import { describe, expect, it } from "vitest";

import file from "@/rapid-acquisition/legislative-primary-costs.json";
import { ACCOUNT_SEATS, accountsFor, challengerBands, COST_RACES, costNorms, costQuerySearch, costsCsv, costYears, findCosts, membersBeaten, parseCostQuery } from "./legislative-costs";
import { seatFacts } from "./seat-facts";

describe("what legislative primaries cost", () => {
  it("lists candidates in order of finish, with at most one member", () => {
    expect(COST_RACES.length).toBeGreaterThan(130);
    for (const { people, held, label, year } of COST_RACES) {
      const name = `${label} ${year}`;
      expect(people.length, name).toBeGreaterThan(1); expect(people.map(({ votes }) => votes), name).toEqual([...people.map(({ votes }) => votes)].sort((left, right) => right - left));
      expect(people.filter(({ member }) => member).length, name).toBe(held ? 1 : 0); expect(people.every(({ spent }) => spent === null || spent >= 0), name).toBe(true);
    }
  });
  it("agrees with races people know", () => {
    const race = COST_RACES.find(({ label, year }) => label === "MA House 25th Middlesex" && year === 2026)!;
    expect(race.people.map(({ name, votes, member }) => [name, votes, member])).toEqual([["Marjorie C. Decker", 4311, true], ["Evan Mackay", 3750, false]]);
    expect(race.people[0]!.spent).toBeGreaterThan(250_000);
    expect(membersBeaten().map(({ winner, member }) => `${winner.name} over ${member.name}`)).toEqual(expect.arrayContaining(["Vanna Howard over David M. Nangle", "Adam Gomez over James T. Welch"]));
  });
  it("gives a middle, and a half around it, for each kind", () => {
    const norms = costNorms();
    expect(norms).toHaveLength(4);
    for (const { low, winner, high, second, bigger, primaries } of norms) { expect(low).toBeLessThanOrEqual(winner); expect(winner).toBeLessThanOrEqual(high); expect(second).toBeLessThan(winner); expect(bigger).toBeLessThanOrEqual(primaries); }
    expect(costYears().map(({ year }) => year)).toEqual([2020, 2022, 2024, 2026]);
  });
  // The page says these in words.
  it("finds that challengers who spent more got more of the vote", () => {
    const shares = challengerBands().map(({ share }) => share);
    expect(shares).toEqual([...shares].sort((left, right) => left - right));
    expect(challengerBands()[0]!.won).toBe(0);
    expect(Math.max(...costYears().map(({ winner }) => winner)) / Math.min(...costYears().map(({ winner }) => winner))).toBeLessThan(1.25);
  });
});

describe("what campaigns for a seat reported", () => {
  it("puts every account on a Massachusetts seat", () => {
    const seats = new Map(seatFacts().map((seat) => [seat.id, seat]));
    expect(ACCOUNT_SEATS).toBeGreaterThan(150);
    for (const { seat } of file.accounts) { expect(seats.has(seat), seat).toBe(true); expect(seats.get(seat)!.stateCode, seat).toBe("MA"); }
  });
  it("holds names and totals and nothing else about anyone", () => {
    const known = new Set(["seat", "name", "party", "raised", "spent", "left"]);
    for (const account of file.accounts) for (const key of Object.keys(account)) expect(known.has(key), key).toBe(true);
    expect(JSON.stringify(file)).not.toMatch(/@|\b\d{3}-\d{4}\b|P\.?O\.? Box/i);
  });
  // Hawaii, Washington, Michigan and Iowa forbid commercial use of their reports; see #103.
  it("uses no state that forbids commercial use of its reports", () => {
    expect(COST_RACES.filter(({ state }) => ["HI", "WA", "MI", "IA"].includes(state))).toEqual([]);
    expect(accountsFor("seat_state_tx_lower_100_1")).toEqual([]);
  });
});

describe("the list", () => {
  it("filters and writes one row for each candidate", () => {
    const query = parseCostQuery({ chamber: "state_senate", kind: "held", year: "1990" }), found = findCosts(query);
    expect(costQuerySearch(query)).toBe("?chamber=state_senate&kind=held");
    expect(found.every((race) => race.held && race.chamber === "state_senate")).toBe(true);
    expect(costsCsv(found).trim().split("\n")).toHaveLength(1 + found.reduce((sum, { people }) => sum + people.length, 0));
  });
});
