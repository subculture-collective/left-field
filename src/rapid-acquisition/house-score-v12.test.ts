import { describe, expect, it } from "vitest";

import { house120PriorityBrief } from "@/lib/house-120-priority-index";

import { provisionalRoster120 } from "./house-120-provisional-roster";
import { buildHouseScoreV12Projection, houseMembers120, type HouseScoreV12Row } from "./house-score-v12";
import { readSourceLock } from "./intake/source-lock";

/*
 * The seated 120th roster does not exist before January 2027, so these run on the provisional one. Weekly refreshes
 * replace the Congress roster and the FEC summary: assertions here keep to pinned inputs and to rules, not to counts
 * of members, filings or cash values.
 */
const root = process.cwd(), lock = readSourceLock(root), roster = provisionalRoster120(root, lock);
const value = buildHouseScoreV12Projection(root, lock, roster), byLabel = new Map(value.rows.map((row) => [row.districtLabel, row]));
const seat = (label: string): HouseScoreV12Row => byLabel.get(label)!;
const one = (number: number): number => Math.round(number * 10) / 10;

describe("House score v0.12, the 120th Congress", () => {
  it("refuses a roster whose members do not all sit in the 120th Congress", () => {
    const [first, ...rest] = roster, outgoing = { ...first!, terms: [{ ...first!.terms!.at(-1)!, end: "2027-01-03" }] };
    expect(() => houseMembers120([outgoing, ...rest])).toThrow("HOUSE_V12_ROSTER_NOT_SEATED:1_OF_435");
    expect(() => houseMembers120([])).toThrow("HOUSE_V12_ROSTER_NOT_SEATED");
  });

  it("lists vacancies, and refuses too many or a district held twice", () => {
    expect(buildHouseScoreV12Projection(root, lock, roster.slice(2))).toMatchObject({ vacantDistricts: ["AK-AL", "AL-01"], summary: { seats: 433, vacancies: 2 } });
    expect(() => buildHouseScoreV12Projection(root, lock, roster.slice(11))).toThrow("HOUSE_V12_VACANCIES:11");
    expect(() => buildHouseScoreV12Projection(root, lock, [...roster, roster[0]!])).toThrow("HOUSE_V12_DISTRICT_HELD_TWICE");
  });

  it("closes over 435 seats on the 2026 lines, next up in 2028", () => {
    expect(value.summary).toMatchObject({ districts: 435, seats: 435, vacancies: 0, linesChanged: 145 });
    expect(value.rows.every((row) => row.nextElectionYear === 2028 && row.termEnd === "2029-01-03" && row.score >= 0 && row.score <= 100)).toBe(true);
    expect(seat("TX-28")).toMatchObject({ linesChanged: true, seatCycleId: "seat_house_tx_28_current" });
    expect(seat("MO-05").linesChanged).toBe(false);
  });

  it("reads a holder's share among the Democrats on a top-two ballot", () => {
    // Adam Smith 67,095; Melissa Chaudhry 17,811. Kshama Sawant ran as an Independent and is not counted.
    expect(seat("WA-09")).toMatchObject({ primaryEvidenceStatus: "matched_all_party_democrats", primaryFeasibility: one(100 - one((67_095 / (67_095 + 17_811)) * 100)) });
    const topTwo = value.rows.filter((row) => ["CA", "WA"].includes(row.stateCode) && row.caucus === "Democratic");
    expect(topTwo.length).toBeGreaterThan(40);
    expect(topTwo.every((row) => row.primaryEvidenceStatus === "matched_all_party_democrats" && row.primaryFeasibility !== null)).toBe(true);
  });

  it("charges coverage for a missing primary instead of letting the blue baseline stand in for it", () => {
    const missing = value.rows.filter((row) => row.caucus === "Democratic" && row.primaryFeasibility === null);
    expect(missing.length).toBeGreaterThan(0);
    for (const row of missing) {
      const structural = row.route === "aipac_supported_blue" ? 0.65 * 0.85 : 0.65 * 0.7;
      expect(row.availableWeight).toBeCloseTo(structural + (row.alignmentGap === null ? 0 : 0.2) + (row.cashOnHand === null ? 0 : 0.15), 3);
    }
  });

  it("takes the stronger structural route, and the AIPAC route only with evidence", () => {
    for (const row of value.rows.filter((entry) => entry.caucus === "Democratic")) {
      const blue = row.blueBaseline!, feasibility = row.primaryFeasibility, deep = feasibility === null ? blue : one(0.7 * blue + 0.3 * feasibility);
      const aipac = row.aipacSupport === null ? null : one(feasibility === null ? (0.6 * row.aipacSupport + 0.25 * blue) / 0.85 : 0.6 * row.aipacSupport + 0.25 * blue + 0.15 * feasibility);
      expect([row.districtLabel, row.route, row.structuralBaseline]).toEqual([row.districtLabel, aipac !== null && aipac > deep ? "aipac_supported_blue" : "deep_blue", Math.max(deep, aipac ?? 0)]);
      expect(row.drivers.reduce((sum, driver) => sum + driver.weight, 0)).toBeCloseTo(1, 6);
      expect(row.drivers.some((driver) => driver.key === "aipac_support")).toBe(row.route === "aipac_supported_blue");
    }
  });

  it("carries member evidence by person, and none to a new member", () => {
    const fresh = value.rows.filter((row) => row.bioguideId.startsWith("PROVISIONAL-"));
    expect(fresh.every((row) => row.alignmentGap === null && row.aipacSupport === null && row.alignmentCoverage === 0)).toBe(true);
    expect(value.rows.filter((row) => row.alignmentGap !== null).length).toBeGreaterThan(150);
    expect(value.rows.filter((row) => row.localContext !== null).map((row) => row.districtLabel)).toEqual(["ND-AL", "SD-AL", "WY-AL"]);
    expect(value.rows.filter((row) => row.caucus === "Republican").every((row) => row.primaryEvidenceStatus === null && row.alignmentGap === null && row.aipacSupport === null)).toBe(true);
  });
});

describe("House briefs for the 120th Congress", () => {
  const briefs = value.rows.map(house120PriorityBrief);

  it("states every row in the public brief shape", () => {
    expect(new Set(briefs.map((brief) => brief.seatCycleId)).size).toBe(435);
    expect(briefs.every((brief, index) => brief.chamber === "house" && brief.provisionalTargetScore === value.rows[index]!.score)).toBe(true);
    expect(briefs.every((brief) => new Set(brief.scoreDrivers.map((driver) => driver.key)).size === brief.scoreDrivers.length)).toBe(true);
    expect(briefs.flatMap((brief) => [brief.scoreSummary, brief.personSummary, brief.districtSummary, brief.limitations, ...brief.scoreDrivers.map((driver) => driver.explanation)]).filter((text) => /undefined|NaN|null|\$-|  /.test(text))).toEqual([]);
  });

  it("says when a member has no voting record or no retained primary", () => {
    const brief = (test: (row: HouseScoreV12Row) => boolean) => house120PriorityBrief(value.rows.find(test)!);
    expect(brief((row) => row.caucus === "Democratic" && row.alignmentGap === null).limitations).toContain("no graded voting record yet");
    expect(brief((row) => row.primaryEvidenceStatus === "no_retained_primary").scoreSummary).toContain("No primary");
    expect(brief((row) => row.districtLabel === "WA-09").scoreDrivers.find((driver) => driver.key === "primary_feasibility")!.explanation).toContain("79.0% of the votes cast for Democrats");
    expect(brief((row) => row.districtLabel === "TX-28").districtSummary).toContain("the lines drawn for the 2026 election");
  });
});
