import { describe, expect, it } from "vitest";

import { ENDORSED_RACES } from "./endorsements";
import { findOpenPrimaries, leftByMoney, leftRuns, ofRival, openNorm, openPrimaries, openPrimariesCsv, openPrimaryQuerySearch, openWinnerPrices, paidBands, parseOpenPrimaryQuery, SAFE_LEAD } from "./open-primaries";

const all = openPrimaries(), race = (id: string) => all.find((one) => one.id === id)!;

describe("open House primaries", () => {
  it("keeps only contested primaries whose winner carried November, the winner first", () => {
    expect(all.length).toBeGreaterThan(140); expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    for (const one of all) {
      expect(one.november).toBeGreaterThan(0); expect(one.candidates.length).toBeGreaterThan(1); expect(one.candidates.filter(({ won }) => won)).toEqual([one.candidates[0]]);
      expect(one.candidates.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(100, 5); expect(["AK", "CA", "LA", "WA"].includes(one.stateCode) && one.year >= 2022).toBe(false);
      // Somebody won an election to Congress, so their campaign paid for something.
      expect(one.candidates[0]!.paid, one.id).toBeGreaterThan(10_000);
    }
  });
  it("leaves out primaries a sitting member was in", () => {
    const held = new Set(ENDORSED_RACES.filter((one) => one.held).map(({ id }) => id));
    expect(all.filter(({ id }) => held.has(id))).toEqual([]);
  });
  it("matches what is known of a few of them", () => {
    const [omar] = race("2018-MN05").candidates, tlaib = race("2018-MI13").candidates[0]!, haynes = race("2026-TX30").candidates[0]!;
    expect([omar!.name, omar!.left, race("2018-MN05").safe]).toEqual(["Ilhan Omar", true, true]); expect(tlaib.name).toBe("Rashida Tlaib"); expect(haynes.paid!).toBeLessThan(250_000);
    expect(openNorm(true).least.race.id).toBe("2026-TX30");
    // McBath, Horn, Fletcher and Allred each won a runoff in 2018, and the first round's leader is not always first.
    expect(all.filter(({ year, runoff }) => year === 2018 && runoff).map(({ id }) => id)).toEqual(["2018-GA06", "2018-OK05", "2018-TX07", "2018-TX32"]);
  });
  it("counts everybody once in the bands and once in the table of the left's candidates", () => {
    for (const safe of [true, false]) {
      const inside = all.filter((one) => one.safe === safe), bands = paidBands(safe);
      expect(bands.reduce((sum, { candidates }) => sum + candidates, 0)).toBe(inside.reduce((sum, { candidates }) => sum + candidates.length, 0));
      expect(bands.reduce((sum, { won }) => sum + won, 0)).toBe(inside.length);
      const norm = openNorm(safe); expect(norm.primaries).toBe(inside.length); expect(norm.low).toBeLessThan(norm.middle); expect(norm.middle).toBeLessThan(norm.high); expect(openWinnerPrices(safe)).toHaveLength(inside.length);
    }
    const rows = leftByMoney(), total = (pick: "left" | "others", what: "candidates" | "won") => rows.reduce((sum, row) => sum + row[pick][what], 0);
    expect(total("left", "candidates")).toBe(leftRuns().length); expect(total("left", "candidates") + total("others", "candidates")).toBe(all.reduce((sum, { candidates }) => sum + candidates.length, 0)); expect(total("left", "won") + total("others", "won")).toBe(all.length);
  });
  it("shows what the page says: few of the left's candidates win on under half the best-funded rival's money", () => {
    const [most, enough, short] = leftByMoney(), won = most!.left.won + enough!.left.won, ran = most!.left.candidates + enough!.left.candidates;
    expect(won / ran).toBeGreaterThan(0.5); expect(short!.left.won / short!.left.candidates).toBeLessThan(0.12);
    expect(leftRuns().filter((run) => run.one.won && ofRival(run) < 0.5)).toHaveLength(short!.left.won);
  });
  it("reads filters, drops ones it does not know and keeps them in the address", () => {
    const query = parseOpenPrimaryQuery({ state: "ny", year: "2026", kind: "safe", by: "won" });
    expect(openPrimaryQuerySearch(query, 2)).toBe("?state=NY&year=2026&kind=safe&by=won&page=2");
    expect(parseOpenPrimaryQuery({ state: "ZZ", year: "1990", kind: "toString", by: ["left"] })).toEqual({ state: "", year: "", kind: "", by: "" });
    const found = findOpenPrimaries(query); expect(found.length).toBeGreaterThan(0);
    for (const one of found) expect([one.stateCode, one.year, one.november >= SAFE_LEAD, one.candidates[0]!.left]).toEqual(["NY", 2026, true, true]);
    expect(findOpenPrimaries(parseOpenPrimaryQuery({}))).toHaveLength(all.length);
  });
  it("writes a row for every candidate and says when nothing was reported", () => {
    const rows = openPrimariesCsv(all).trim().split(/\r?\n/);
    expect(rows).toHaveLength(all.reduce((sum, { candidates }) => sum + candidates.length, 1)); expect(rows[0]).toContain("paid_out_dollars"); expect(rows.some((row) => row.includes("no payments over $200 reported"))).toBe(true);
  });
});
