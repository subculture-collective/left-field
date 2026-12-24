import { describe, expect, it } from "vitest";

import { sumByDistrict } from "./divided-precincts";
import { readSourceLock } from "./intake/source-lock";
import { parseParishes, readLouisianaParishes, spreadEarlyVotes, withEarlyVotes } from "./louisiana-early-votes";
import { marginOf, sideTotal, type SideVotes } from "./precinct-vote-allocation";
import { readStateDistrictPresidential2024 } from "./state-district-presidential-2024";

const votes = (democratic: number, republican: number, other = 0): SideVotes => ({ democratic, republican, other });
const total = (list: readonly SideVotes[]): SideVotes => list.reduce((sum, item) => votes(sum.democratic + item.democratic, sum.republican + item.republican, sum.other + item.other), votes(0, 0));

describe("spreading a parish's early votes", () => {
  // The Black-majority precinct voted early far more than the other.
  const parish = { early: votes(700, 300, 10), precincts: [{ voted: 1200, electionDay: votes(320, 40, 5) }, { voted: 700, electionDay: votes(60, 440, 5) }, { voted: 0, electionDay: votes(0, 0) }] };

  it("gives each precinct the early votes its voters cast, and each candidate the parish's count", () => {
    const parts = spreadEarlyVotes(parish), all = total(parts);
    for (const side of ["democratic", "republican", "other"] as const) expect(all[side]).toBeCloseTo(parish.early[side], 3);
    // 1,880 of the 1,900 who voted chose a president.
    expect(sideTotal(parts[0]!)).toBeCloseTo(1200 * (1880 / 1900) - 365, 0);
    expect(sideTotal(parts[1]!)).toBeCloseTo(700 * (1880 / 1900) - 505, 0);
    expect(sideTotal(parts[2]!)).toBeLessThan(0.01);
    expect(marginOf(parts[0]!)).toBeGreaterThan(marginOf(parts[1]!));
  });

  it("divides a shared precinct by where its registered voters live", () => {
    const [read] = parseParishes("PARISH\tPRECINCT\tVOTED\tHARRIS\tTRUMP\tOTHER\tLOWER\tUPPER\n22001\t\t\t60\t40\t0\t\t\n22001\t1-1\t200\t50\t50\t0\t41:300,42:100\t26:400\n");
    const precincts = withEarlyVotes([read!]), lower = sumByDistrict(precincts, "lower"), upper = sumByDistrict(precincts, "upper");
    expect(sideTotal(lower.get("41")!.votes)).toBeCloseTo(150);
    expect(lower.get("41")!.mixedVotes).toBeCloseTo(150 * 0.25);
    expect(marginOf(lower.get("42")!.votes)).toBeCloseTo(10);
    expect(sideTotal(upper.get("26")!.votes)).toBeCloseTo(200);
    expect(upper.get("26")!.mixedVotes).toBe(0);
  });
});

describe("Louisiana's districts", () => {
  const lock = readSourceLock(), parishes = readLouisianaParishes(lock);

  it("adds up to the state's own count in both chambers", () => {
    expect(parishes).toHaveLength(64);
    expect(parishes.reduce((sum, { early }) => sum + sideTotal(early), 0) / 2006975).toBeCloseTo(0.482, 2);
    const precincts = withEarlyVotes(parishes);
    for (const [chamber, count] of [["lower", 105], ["upper", 39]] as const) {
      const found = [...sumByDistrict(precincts, chamber).values()], all = total(found.map((district) => district.votes));
      expect(found).toHaveLength(count);
      expect([all.democratic, all.republican, all.other].map(Math.round)).toEqual([766870, 1208505, 31600]);
      // Few of the votes are in precincts that two districts share.
      expect(found.reduce((sum, district) => sum + district.mixedVotes, 0) / sideTotal(all)).toBeLessThan(0.02);
    }
  });

  it("has more voters than election-day votes in every precinct but one", () => {
    expect(parishes.flatMap(({ precincts }) => precincts).filter(({ voted, electionDay }) => sideTotal(electionDay) > voted)).toHaveLength(1);
  });

  it("marks every published figure an estimate", () => {
    const rows = readStateDistrictPresidential2024(process.cwd(), lock).rows.filter((row) => row.stateCode === "LA");
    expect(new Set(rows.map((row) => `${row.quality} ${row.method}`))).toEqual(new Set(["estimate early_votes_spread"]));
    expect(rows.length).toBeGreaterThan(135);
  });
});
