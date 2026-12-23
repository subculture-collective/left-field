import { describe, expect, it } from "vitest";

import { fateWords, findNewMembers, NEW_KINDS, newMemberFor, newMembers, newMembersCsv, newQuerySearch, parseNewQuery, primaryWords, safeNewcomers } from "./new-members";
import { seatFacts } from "./seat-facts";
import { findSeats, parseSeatQuery } from "./seat-finder";

const of = (id: string) => newMemberFor(`seat_${id}_current`)!;

describe("people who are new after November 2026", () => {
  it("has everyone, in five kinds that add up", () => {
    expect(newMembers()).toHaveLength(156);
    const kinds = Object.keys(NEW_KINDS).map((kind) => newMembers().filter((one) => one.kind === kind).length);
    expect(kinds).toEqual([9, 38, 60, 4, 45]);
  });
  it("says what became of the one before", () => {
    expect(fateWords(of("house_ny_13"))).toBe("lost the primary");
    expect(fateWords(of("house_pa_10"))).toBe("lost in November");
    expect(fateWords(of("house_tx_35"))).toBe("won TX-37 instead");
    expect(fateWords(of("house_nh_01"))).toBe("won a Senate seat instead");
    expect(fateWords(of("senate_al_2"))).toBe("won the governorship instead");
    expect(fateWords(of("house_pa_03"))).toBe("did not run for it again");
  });
  it("reads each kind of primary", () => {
    expect(primaryWords(of("house_il_07"))).toBe("23.7% of 13 candidates");
    expect(primaryWords(of("house_mi_13"))).toBe("51.9% against one other");
    expect(primaryWords(of("house_tx_35"))).toBe("27.0% of 4 candidates, then 63.8% in the runoff");
    expect(primaryWords(of("house_ca_34"))).toBe("30.7% on one ballot for every party");
    expect(primaryWords(of("house_il_04"))).toBe("Nobody else ran");
    expect(primaryWords(of("senate_me_2"))).toMatch(/party convention chose Jackson/);
    expect(newMembers().every((one) => one.note !== null || one.primary !== null)).toBe(true);
  });
  it("joins a House Democrat to the money and the endorsements", () => {
    const boafo = of("house_md_05");
    expect(boafo.outside!.forThem).toBeGreaterThan(10_000_000);
    expect(boafo.proIsrael.length).toBeGreaterThan(0);
    expect(of("house_ny_07").left.map(({ endorser }) => endorser.id)).toContain("dsa");
    expect(newMembers().filter(({ party, outside }) => party === "Republican" && outside)).toEqual([]);
  });
  it("puts the weakest primaries in safe seats first", () => {
    const shares = safeNewcomers().map(({ primary }) => primary?.share ?? 100);
    expect(shares).toEqual([...shares].sort((left, right) => left - right));
    expect(safeNewcomers().every(({ seat, party }) => party === "Democratic" && seat.president!.margin >= 20)).toBe(true);
  });
  it("filters, orders and writes the same people", () => {
    const query = parseNewQuery({ kind: "beat", sort: "primary", state: "ny", office: "nonsense" });
    expect(newQuerySearch(query)).toBe("?kind=beat&state=NY&sort=primary");
    expect(findNewMembers(query).map(({ seat }) => seat.label)).toEqual(["NY-13", "NY-10"]);
    expect(newMembersCsv(findNewMembers(query)).trim().split("\n")).toHaveLength(3);
  });
  it("is the finder's list too, so it lasts after the rosters change", () => {
    expect(findSeats(seatFacts(), parseSeatQuery({ general: "new" }))).toHaveLength(newMembers().length);
  });
});
