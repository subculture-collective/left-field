import { describe, expect, it } from "vitest";

import { CITY_ELECTIONS_2027, CITY_ELECTIONS_CHECKED_ON, CITY_FILING_RULES, LATER_CITIES, type CityElection } from "./city-elections";
import { computeRuleDate, isoWeekday } from "./primary-calendar-rules";
import { US_STATE_NAMES } from "./us-states";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Whether a quoted sentence gives this day, alone ("January 5") or as the end of a range ("October 19-26"). */
export function givesDay(quote: string, date: string): boolean {
  const month = Number(date.slice(5, 7)), day = Number(date.slice(8));
  for (const match of quote.toLowerCase().matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:-|–|to|through)\s*(?:[a-z]+\.? )?(\d{1,2}))?/g)) if (MONTHS.indexOf(match[1]!) + 1 === month && [match[2], match[3]].some((value) => Number(value) === day)) return true;
  return new RegExp(`\\b0?${month}/0?${day}/(20)?27\\b`).test(quote);
}
const name = (city: CityElection) => `${city.city}, ${city.stateCode}`;
const anchor = (city: CityElection, from: "primary" | "general") => from === "primary" ? city.primary?.date : city.general;

describe("city elections in 2027", () => {
  it("names each city once, with a state, a place and an office", () => {
    const ids = [...CITY_ELECTIONS_2027, ...LATER_CITIES].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const city of [...CITY_ELECTIONS_2027, ...LATER_CITIES]) { expect(US_STATE_NAMES[city.stateCode], city.id).toBeDefined(); expect(city.id, city.id).toMatch(/^[a-z]{2}-[a-z-]+$/); expect(city.area, city.id).toMatch(/^(P\d{7}|C\d{5}|T\d{10})$/); }
    for (const city of CITY_ELECTIONS_2027) { expect(city.offices.length, name(city)).toBeGreaterThan(0); for (const { up, total } of city.offices) if (up !== null && total !== null) expect(up, name(city)).toBeLessThanOrEqual(total); }
  });

  it("gets the same filing day from the rule a city files under", () => {
    let checked = 0;
    for (const city of CITY_ELECTIONS_2027) {
      const { date, rule: id, basis } = city.deadline;
      if (!id) { expect(basis, name(city)).not.toBe("law"); continue; }
      const rule = CITY_FILING_RULES[id];
      expect(rule, `${name(city)} ${id}`).toBeDefined();
      if (!rule!.counts) { expect(rule!.prints2027 && basis, name(city)).toBe("published"); continue; }
      expect(computeRuleDate(rule!.counts.rule, { year: 2027, primaryDate: anchor(city, rule!.counts.from) ?? null }), name(city)).toBe(date);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(80);
  });

  it("quotes the day it calls published or reported, unless a state calendar gives it", () => {
    for (const city of CITY_ELECTIONS_2027) {
      const { date, basis, rule } = city.deadline;
      if (basis !== "published" && basis !== "reported" || rule && CITY_FILING_RULES[rule]!.prints2027) continue;
      expect(city.sources.filter(({ official }) => basis === "reported" || official).some(({ quotes }) => quotes.some((quote) => givesDay(quote, date!))), name(city)).toBe(true);
    }
  });

  it("says what is known where it has no day, and puts filing before the election", () => {
    for (const city of CITY_ELECTIONS_2027) {
      const { deadline, opens, primary, general, runoff } = city;
      if (deadline.basis === "open") { expect(deadline.date, name(city)).toBeNull(); expect(deadline.text, name(city)).toBeTruthy(); } else expect(deadline.date, name(city)).toMatch(/^202[67]-\d\d-\d\d$/);
      const order = [opens, deadline.date, primary?.date, general].filter((date): date is string => Boolean(date));
      expect(order, name(city)).toEqual([...order].sort());
      // A runoff can follow the general election, or in North Carolina a party primary.
      if (runoff) expect(runoff > (primary?.date ?? general!), name(city)).toBe(true);
      if (general) { expect(general.slice(0, 4), name(city)).toBe("2027"); expect([2, 4, 6], name(city)).toContain(isoWeekday(general)); }
    }
  });

  it("links a page for every city and keeps contact details out", () => {
    const text = JSON.stringify([CITY_ELECTIONS_2027, LATER_CITIES]);
    expect(text).not.toMatch(/[\w.]+@[\w.]+\.\w/);
    expect(text).not.toMatch(/\(\d{3}\) ?\d{3}-\d{4}|\b\d{3}[-.]\d{3}[-.]\d{4}\b/);
    for (const city of CITY_ELECTIONS_2027) { expect(city.sources.length, name(city)).toBeGreaterThan(0); for (const { url, label, for: facts } of city.sources) { expect(() => new URL(url), name(city)).not.toThrow(); expect(url, name(city)).toMatch(/^https?:\/\//); expect(label, name(city)).toBeTruthy(); expect(facts.length, name(city)).toBeGreaterThan(0); } }
    for (const city of LATER_CITIES) { expect(city.next, city.id).toBeGreaterThan(2027); expect(city.source.url, city.id).toMatch(/^https?:\/\//); }
    expect(CITY_ELECTIONS_CHECKED_ON).toMatch(/^2026-12-\d\d$/);
  });

  it("does not talk about how the pages were read", () => {
    for (const { note, toFile, deadline, id } of CITY_ELECTIONS_2027) expect([note, toFile, deadline.text].join(" "), id).not.toMatch(/refus|termYears|seatsUp|OCR|quoted|could not be opened|did not load/i);
  });
});
