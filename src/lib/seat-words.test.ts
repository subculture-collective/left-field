import { describe, expect, it } from "vitest";

import { seatFacts, seatFactsFor, type SeatFacts } from "./seat-facts";
import { electedWords, takesOffice } from "./seat-words";

const seat = (id: string): SeatFacts => seatFactsFor(id)!, december = new Date("2026-12-23T12:00:00Z"), february = new Date("2027-02-02T12:00:00Z");

describe("electedWords", () => {
  it("names a winner who is not the holder, with the day they take office until it has passed", () => {
    expect(electedWords(seat("seat_house_pa_10_current"), december)).toBe("Janelle Stelson, a Democrat, won the 2026 general election with 55.2% and takes office January 3, 2027. Scott Perry lost with 44.8%.");
    expect(electedWords(seat("seat_house_pa_10_current"), february)).toBe("Janelle Stelson, a Democrat, won the 2026 general election with 55.2%. Scott Perry lost with 44.8%.");
    expect(electedWords(seat("seat_governor_tx_current"), december)).toContain("takes office in January 2027. Greg Abbott lost");
  });

  it("says when the holder did not run, won again or had no opponent", () => {
    expect(electedWords(seat("seat_house_me_02_current"), december)).toContain("Jared Golden was not on that ballot.");
    expect(electedWords(seat("seat_house_ny_14_current"), december)).toBe("Alexandria Ocasio-Cortez won the 2026 general election with 78.4%.");
    expect(electedWords(seat("seat_house_fl_10_current"), december)).toBe("Maxwell Frost was the only candidate in the 2026 general election.");
  });

  it("tells a senator from a rival with the same name", () => {
    expect(electedWords(seat("seat_senate_ak_2_current"), december)).toMatch(/^Mary Peltola, a Democrat, .* Dan Sullivan lost with 45\.8%\.$/);
  });

  it("has a winner for every seat in Congress and every governor, and none for a state legislator", () => {
    for (const one of seatFacts()) {
      if (one.chamber === "state_house" || one.chamber === "state_senate") expect(electedWords(one), one.id).toBeNull();
      else expect(electedWords(one, december), one.id).toMatch(/ won the 20\d\d general election| was the only candidate in /);
    }
    expect(takesOffice(seat("seat_senate_md_1_current"), december)).toBeNull();
  });
});
