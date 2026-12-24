import { describe, expect, it } from "vitest";

import file from "@/rapid-acquisition/candidates-2027.json";

import { declaredFor, declaredSeats, declaredWords } from "./declared-candidates";
import { openSeatFor } from "./open-seats";
import { seatFacts, seatFactsFor } from "./seat-facts";

const seat = (id: string) => seatFactsFor(id)!;

describe("who says they are running in 2027", () => {
  it("lists others by party and how far they have gone, and keeps the holder apart", () => {
    const { others, holder, page } = declaredFor(seat("seat_state_nj_upper_21_1"))!;
    expect(others.filter(({ party }) => party === "Democratic").map(({ name }) => name)).toEqual(["Andrew Macurdy", "Kimberly Palmieri-Mouded"]);
    expect(others.at(-1)!.party).toBe("Republican");
    expect(others.some(({ name }) => name === seat("seat_state_nj_upper_21_1").holder)).toBe(false);
    expect(page!.url).toMatch(/oldid=\d+$/);
    expect([holder!.name, holder!.step]).toEqual(["Jon Bramnick", "considering"]);
    expect(declaredFor(seat("seat_state_nj_upper_11_1"))!.holder!.name).toBe("Vin Gopal");
  });
  it("gives the two Assembly seats of a New Jersey district the same challengers, and lists the district once", () => {
    const first = seat("seat_state_nj_lower_24_1"), second = seat("seat_state_nj_lower_24_2");
    expect(declaredFor(first)!.others).toEqual(declaredFor(second)!.others);
    expect(declaredSeats([first, second])).toHaveLength(1);
  });
  it("says nothing of a seat nobody has listed the candidates of, or one voted on in another year", () => {
    expect(declaredFor(seat("seat_state_ms_lower_69_1"))).toBeNull();
    expect(declaredFor(seat("seat_state_ny_lower_57_1"))).toBeNull();
    expect(declaredFor(seat("seat_house_ny_16_current"))).toBeNull();
    expect(declaredFor(seat("seat_state_va_lower_1_1"))!.others).toEqual([]);
  });
  it("places every person at a seat on the 2027 ballot, with a report behind each", () => {
    const placed = new Set(seatFacts().flatMap((one) => { const found = declaredFor(one); return found ? [...found.others, ...(found.holder ? [found.holder] : [])] : []; }).map(({ state, office, district, name }) => `${state} ${office} ${district} ${name}`));
    const gone = file.candidates.filter(({ state, office, district, name }) => !placed.has(`${state} ${office} ${district} ${name}`));
    expect(gone).toEqual([]);
    for (const { source, name } of file.candidates) { expect(source.url, name).toMatch(/^https?:\/\//); expect(name).not.toMatch(/[[\]{}|<>]|incumbent/i); }
  });
  it("does not have a holder running again whose seat is listed as opening", () => {
    const both = seatFacts().filter((one) => { const step = declaredFor(one)?.holder?.step; return (step === "running" || step === "registered") && openSeatFor(one.id)?.kind === "leaving"; });
    expect(both.map(({ label }) => label)).toEqual([]);
  });
  it("puts a person into words", () => {
    const [one] = declaredFor(seat("seat_state_nj_lower_32_1"))!.others;
    expect(declaredWords(one!)).toBe("Joe Quintero (Democratic, running)");
  });
});
