import { describe, expect, it } from "vitest";

import checked from "@/rapid-acquisition/close-primaries-checked.json";
import { cameIn, votesApart } from "@/components/close-primary";
import { closeCsv, closePrimaries, closePrimaryFor, closeQuerySearch, findClosePrimaries, parseCloseQuery } from "./close-primaries";
import { seatFacts } from "./seat-facts";

const of = (id: string) => closePrimaryFor(`seat_state_${id}_1`)!;

describe("safe seats won with under 60% of the primary", () => {
  it("follows its own rule", () => {
    expect(closePrimaries().length).toBeGreaterThanOrEqual(60);
    for (const one of closePrimaries()) {
      expect(one.seat.party, one.seat.label).toBe("Democratic"); expect(one.share, one.seat.label).toBeLessThan(60); expect(one.lead, one.seat.label).toBeGreaterThan(0);
      expect(one.seat.general!.republicans === 0 || one.seat.general!.democraticMargin! >= 20, one.seat.label).toBe(true);
      expect(one.holder.votes, one.seat.label).toBeGreaterThan(one.runoff ? 0 : one.next.votes);
    }
  });
  it("leaves out a swing district that had no Republican on the ballot, and keeps the notes on it", () => {
    for (const { seat } of closePrimaries()) if (seat.general!.republicans === 0 && seat.president) expect(seat.president.margin, seat.label).toBeGreaterThanOrEqual(10);
    expect(closePrimaries().some(({ seat }) => seat.id === "seat_state_fl_lower_47_1")).toBe(false);
    expect(of("fl_lower_47")).toMatchObject({ next: { name: "Jorge Figueroa" }, checked: { member: false } });
  });
  it("reads the counts, and a runoff where one settled it", () => {
    expect(of("ma_upper_suffolk-and-middlesex")).toMatchObject({ lead: 35, holder: { votes: 12293 }, next: { name: "Daniel Lander", votes: 12258 }, runoff: null });
    expect(of("tx_lower_100")).toMatchObject({ lead: 3791, runoff: { holder: { votes: 4734 }, next: { votes: 943 } } });
    expect(votesApart(of("tx_lower_100"))).toBe("3,791 votes, in the runoff");
  });
  it("calls people what reports call them", () => {
    expect(of("ma_lower_25th-middlesex").next.name).toBe("Evan MacKay");
  });
});

describe("what was read by hand", () => {
  it("has one entry for nearly every seat on the list, and none for a seat that does not exist", () => {
    const seats = new Set(seatFacts().map(({ id }) => id)), ids = checked.seats.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !seats.has(id))).toEqual([]);
    // A refresh can match one more holder to a ballot. The page shows such a seat without notes until somebody reads up on it.
    expect(closePrimaries().filter((one) => one.checked === null).length).toBeLessThan(6);
  });
  it("links a page for everything it says", () => {
    for (const one of closePrimaries().filter(({ checked: notes }) => notes !== null)) {
      const { about, later, backers, others, member, since, sinceUrl, before } = one.checked!;
      for (const url of [about?.url, later?.url, sinceUrl, ...backers.map((row) => row.url), ...(others ?? []).map((row) => row.url)]) if (url !== undefined) expect(url, one.seat.label).toMatch(/^https:\/\//);
      if (member && since) expect(sinceUrl, one.seat.label).toBeDefined();
      if (!member) expect(before, one.seat.label).toBeDefined();
      for (const { quote } of backers) expect(quote.split(/\s+/).length, one.seat.label).toBeLessThanOrEqual(30);
    }
  });
  it("labels nobody's politics", () => {
    for (const { about, later, note } of checked.seats as readonly { about?: { text: string }; later?: { text: string }; note?: string }[]) expect(`${about?.text} ${later?.text} ${note}`).not.toMatch(/\b(progressive|leftist|left-wing|moderate|centrist|establishment|radical|insurgent|far-left)\b/i);
  });
  it("says how each one came in", () => {
    expect(cameIn(of("md_lower_27a").checked!)).toBe("Appointed in January 2026, five months before the primary.");
    expect(cameIn(of("ma_lower_1st-berkshire").checked!)).toBe("Member since Nov 15, 2017, after a special election.");
    expect(cameIn(of("pa_lower_195").checked!)).toBe("New to the seat. Keith Harris lost this primary.");
    expect(cameIn(of("sc_lower_54").checked!)).toBe("Already the member.");
  });
});

describe("the list", () => {
  it("filters, orders and writes the same seats", () => {
    const query = parseCloseQuery({ state: "de", who: "member", sort: "share", other: "x" });
    expect(closeQuerySearch(query)).toBe("?state=DE&who=member&sort=share");
    expect(findClosePrimaries(query).map(({ seat }) => seat.label)).toEqual(["DE Senate 1", "DE Senate 12", "DE House 1", "DE House 8"]);
    expect(closeCsv(findClosePrimaries(query)).trim().split("\n")).toHaveLength(5);
    expect(findClosePrimaries(parseCloseQuery({}))[0]!.lead).toBeLessThan(findClosePrimaries(parseCloseQuery({})).at(-1)!.lead);
  });
});
