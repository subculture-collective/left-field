import { describe, expect, it } from "vitest";

import { fecCandidatePage } from "./fec-pages";
import { committeeMoney, fromPacs, membersMoney, middleOf, moneyForSeat, moneyPeers, MONEY_SOURCES, PAC_KINDS, peersOf, type MoneySource } from "./member-money";
import { findMoney, moneyCsv, MONEY_SORTS, moneyQuerySearch, parseMoneyQuery } from "./member-money-view";
import { parseDelimited } from "./polling/csv";
import { seatFacts } from "./seat-facts";

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const of = (label: string) => moneyForSeat(seatFacts().find((seat) => seat.label === label)!)!;

describe("who pays for each member of Congress", () => {
  it("covers nearly every member, one row a seat", () => {
    const rows = membersMoney();
    expect(rows.length).toBeGreaterThan(500);
    expect(new Set(rows.map(({ seat }) => seat.id)).size).toBe(rows.length);
    expect(rows.every(({ seat }) => seat.chamber === "house" || seat.chamber === "senate")).toBe(true);
    expect(rows.filter(({ raised }) => raised).length).toBeGreaterThan(rows.length * 0.85);
  });
  it("splits what came in into shares that add up to all of it", () => {
    const keys = Object.keys(MONEY_SOURCES) as MoneySource[];
    for (const row of membersMoney()) {
      if (!row.raised) continue;
      expect(sum(keys.map((key) => row.raised!.share[key])), row.seat.label).toBeCloseTo(100, 6);
      expect(Math.min(...keys.map((key) => row.raised!.share[key])), row.seat.label).toBeGreaterThanOrEqual(0);
      expect(row.raised.to - row.raised.from, row.seat.label).toBeLessThanOrEqual(5);
    }
  });
  it("does not call a campaign that names every donor one with no small donors", () => {
    // Both list each gift by name, so the FEC's line for unnamed small gifts reads zero.
    expect(of("MA-03").raised!.dollars.small).toBeGreaterThan(0);
    expect(membersMoney().find(({ seat }) => seat.holder.includes("Whitehouse"))!.raised!.share.small).toBeGreaterThan(5);
  });
  it("names no more than five PACs for an industry, largest group first", () => {
    for (const { pacs, companies } of membersMoney()) {
      expect(pacs.map(({ dollars }) => dollars)).toEqual(pacs.map(({ dollars }) => dollars).sort((left, right) => right - left));
      expect(pacs.every(({ kind, names, pacs: count }) => kind in PAC_KINDS && names.length <= 5 && names.length <= count)).toBe(true);
      expect(companies).toBeLessThanOrEqual(sum(pacs.map(({ dollars }) => dollars)));
    }
  });
  it("counts money AIPAC's PAC passed on since 2021 as at least that of the same years", () => {
    for (const { aipac, seat } of membersMoney()) expect(aipac.since, seat.label).toBeGreaterThanOrEqual(aipac.now);
  });
  it("puts each member beside the middle one of the same party and chamber", () => {
    expect(moneyPeers().map(({ name }) => name)).toEqual(["House Democrats", "House Republicans", "Senate Democrats", "Senate Republicans"]);
    expect(peersOf(of("NY-14"))!.name).toBe("House Democrats");
    expect(of("NY-14").raised!.share.small).toBeGreaterThan(peersOf(of("NY-14"))!.small);
    expect(moneyPeers().every(({ members, anyAipac, noCorporate }) => members >= anyAipac && members >= noCorporate)).toBe(true);
  });
  it("compares each committee's Democrats with those not on it", () => {
    const rows = committeeMoney();
    expect(rows).toHaveLength(7);
    expect(rows.every(({ members, on, off }) => members > 5 && on > 0 && off > 0)).toBe(true);
  });
  it("finds the middle of a list", () => {
    expect(middleOf([])).toBe(0);
    expect(middleOf([3, 1, 2])).toBe(2);
    expect(middleOf([4, 1, 2, 3])).toBe(2.5);
  });
});

describe("the list of members", () => {
  it("starts with Democrats, those with the least from small donors first", () => {
    const query = parseMoneyQuery({}), rows = findMoney(query).filter(({ raised }) => raised);
    expect(rows.every(({ seat }) => seat.party === "Democratic")).toBe(true);
    expect(rows.map(({ raised }) => raised!.share.small)).toEqual(rows.map(({ raised }) => raised!.share.small).sort((left, right) => left - right));
    expect(moneyQuerySearch(query)).toBe("");
  });
  it("keeps a member with no yearly total at the end", () => {
    for (const sort of Object.keys(MONEY_SORTS).filter((key) => key !== "aipac")) {
      const have = findMoney(parseMoneyQuery({ party: "all", sort })).map(({ raised }) => raised !== null);
      expect(have.lastIndexOf(true), sort).toBeLessThan(have.indexOf(false));
    }
  });
  it("orders by an industry once one is chosen, and by the choice made over it", () => {
    const energy = findMoney(parseMoneyQuery({ party: "all", from: "energy" }));
    expect(fromPacs(energy[0]!, "energy")).toBeGreaterThanOrEqual(fromPacs(energy[1]!, "energy"));
    const raised = findMoney(parseMoneyQuery({ party: "all", from: "energy", sort: "raised" }));
    expect(raised[0]!.raised!.total).toBe(Math.max(...membersMoney().map((row) => row.raised?.total ?? 0)));
  });
  it("filters by state, chamber and committee together", () => {
    const rows = findMoney(parseMoneyQuery({ party: "all", chamber: "house", state: "ca", committee: "hsba" }));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every(({ seat, committees }) => seat.stateCode === "CA" && seat.chamber === "house" && committees.some(({ id }) => id === "HSBA"))).toBe(true);
  });
  it("drops a choice nobody offers and keeps the rest in the address", () => {
    expect(parseMoneyQuery({ party: "constructor", chamber: "council", state: "ZZ", committee: "x", from: "oil", sort: "worst" })).toEqual(parseMoneyQuery({}));
    const query = parseMoneyQuery({ party: "R", state: "TX", from: "energy" });
    expect(parseMoneyQuery(Object.fromEntries(new URLSearchParams(moneyQuerySearch(query, 3).slice(1))))).toEqual(query);
    expect(moneyQuerySearch(query, 3)).toContain("page=3");
  });
  it("writes one line a member and leaves an unknown total blank, not zero", () => {
    const rows = findMoney(parseMoneyQuery({ party: "all" })), [header, ...lines] = parseDelimited(moneyCsv(rows)), at = (name: string): number => header!.indexOf(name);
    expect(lines).toHaveLength(rows.length);
    const unknown = rows.findIndex(({ raised }) => raised === null), line = lines[unknown]!;
    for (const name of ["raised_dollars", "small_donor_percent", "company_and_trade_pac_dollars", "from_energy_pacs_dollars"]) expect(line[at(name)], name).toBe("");
    expect(lines.flat().filter((cell) => cell.startsWith("'-"))).toEqual([]);
  });
  it("links a total to the campaign's page at the FEC, except where it adds up two campaigns", () => {
    const rows = membersMoney().filter(({ raised }) => raised), without = rows.filter(({ raised }) => raised!.page === null);
    for (const { raised, seat } of rows) if (raised!.page) expect(raised!.page, seat.id).toBe(fecCandidatePage(raised!.page.split("/")[5]!, raised!.to));
    expect(without.map(({ seat }) => seat.holder).sort()).toEqual(["David McCormick", "Pete Ricketts", "Russell Fry", "Sherrod Brown"]);
  });
});
