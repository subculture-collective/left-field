// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  buildDistrictProfiles, censusDistrictKey, districtProfileFor, matchRosterSeats, parseAcsValue, readDistrictProfileInputs, readDistrictProfiles,
  sharePercent, stateProfileFor, sumCell, type DistrictProfileInputs,
} from "./district-profiles";
import { readRetainedSource, readSourceLock } from "./intake/source-lock";
import { readStateLegislativeRoster, type StateChamber } from "./state-legislative-roster";

const inputs = readDistrictProfileInputs();
const value = readDistrictProfiles();
const seat = (stateCode: string, chamber: StateChamber, districtKey: string) => districtProfileFor(value, { stateCode, chamber, districtKey });

/** The inputs with one column of one geography's table line replaced. */
const altered = (table: string, geoid: string, column: string, replacement: string): DistrictProfileInputs => ({
  ...inputs,
  tables: { ...inputs.tables, [table]: inputs.tables[table]!.map((line) => line.GEO_ID === geoid ? { ...line, [column]: replacement } : line) },
});

describe("Census annotation values", () => {
  it("turns each into null with a reason, never a number", () => {
    for (const raw of ["-999999999", "-888888888", "-666666666", "-555555555", "-333333333", "-222222222", "", "."]) {
      const parsed = parseAcsValue(raw);
      expect([parsed.value, typeof parsed.reason]).toEqual([null, "string"]);
    }
    expect(parseAcsValue("0")).toEqual({ value: 0, reason: null });
    expect(parseAcsValue("37.9")).toEqual({ value: 37.9, reason: null });
    expect(() => parseAcsValue("-111111111")).toThrow("VALUE_UNKNOWN");
  });

  it("sums lines with the Census margin rule and lets a missing line empty the sum", () => {
    const line = (estimate: string, margin: string) => ({ estimate, margin });
    expect(sumCell([line("10", "3"), line("20", "4")])).toMatchObject({ estimate: 30, margin: 5 });
    // Of the zero estimates only the largest margin counts: sqrt(3² + 4²).
    expect(sumCell([line("10", "3"), line("0", "4"), line("0", "2")])).toMatchObject({ estimate: 10, margin: 5 });
    expect(sumCell([line("10", "-555555555"), line("20", "4")])).toMatchObject({ estimate: 30, margin: 4 });
    expect(sumCell([line("10", "3"), line("-666666666", "-222222222")])).toEqual({ estimate: null, margin: null, estimateReason: "estimate_could_not_be_computed", marginReason: "estimate_could_not_be_computed" });
  });

  it("carries the reason into the built row", () => {
    const built = buildDistrictProfiles(altered("b19013", "5001900US0612", "B19013_E001", "-666666666"));
    const profile = districtProfileFor(built, "CA-12")!;
    expect(profile.measures.medianHouseholdIncome.estimate).toBeNull();
    expect(profile.missing.medianHouseholdIncome).toBe("estimate_could_not_be_computed");
  });
});

describe("district profiles", () => {
  it("reproduces the retained package from the retained extracts", () => {
    const built = buildDistrictProfiles(inputs);
    expect(built.packageSha256).toBe(value.packageSha256);
    expect(built.summary).toEqual({ states: 51, congressionalDistricts: 436, upperDistricts: 1893, lowerDistricts: 4833, unicameralDistricts: 57, redrawnCongressionalDistricts: 145, redrawnLegislativeDistricts: 28, unmatchedDistricts: 43 });
  });

  // Published 2020-2024 figures, as a web search reported them on 2026-12-22 (the pages refused a direct fetch):
  // Census QuickFacts median household income CA $99,122, PA $77,971, WY $76,176, with margins of ±310, ±342
  // and ±1,168 from americanpublicdata.com's B19013 table; QuickFacts bachelor's degree or higher, age 25+,
  // CA 37.1%, PA 35.2%, WY 30.6%.
  it.each([["CA", 99_122, 310, 37.1], ["PA", 77_971, 342, 35.2], ["WY", 76_176, 1_168, 30.6]] as const)("matches the published figures for %s", (state, income, margin, bachelors) => {
    const profile = stateProfileFor(value, state)!;
    expect(profile.measures.medianHouseholdIncome).toEqual({ estimate: income, marginOfError: margin });
    expect(Math.round(sharePercent(profile, "bachelorsOrHigher")! * 10) / 10).toBe(bachelors);
  });

  it("agrees with the separately retained B01003 and B19013 observations", () => {
    const earlier = JSON.parse(readRetainedSource(readSourceLock(), "acs-selected").bytes.toString("utf8")) as { tables: { table: string; rows: Record<string, string>[] }[] };
    for (const [table, column, measure] of [["B01003", "B01003_E001", "totalPopulation"], ["B19013", "B19013_E001", "medianHouseholdIncome"]] as const) {
      for (const row of earlier.tables.find((entry) => entry.table === table)!.rows) {
        const geoid = row.GEO_ID!, label = value.rows.find((entry) => entry.geoid === geoid)!.federalLabel!;
        expect(districtProfileFor(value, label)!.measures[measure].estimate).toBe(Number(row[column]));
      }
    }
  });

  it("resolves federal labels", () => {
    expect(districtProfileFor(value, "AK-AL")!.measures.totalPopulation).toEqual({ estimate: 735_706, marginOfError: null });
    expect(districtProfileFor(value, "CA-12")!.name).toBe("Congressional District 12 (119th Congress), California");
    expect(districtProfileFor(value, "DC-AL")!.measures.totalPopulation.estimate).toBe(stateProfileFor(value, "DC")!.measures.totalPopulation.estimate);
    expect(districtProfileFor(value, "CA-99")).toBeNull();
  });

  it("resolves state seats across the naming differences", () => {
    expect(seat("VA", "lower", "1")!.name).toBe("State House District 1 (2024), Virginia");
    expect(seat("NE", "unicameral", "1")!.name).toBe("State Senate District 1 (2024), Nebraska");
    expect(seat("DC", "unicameral", "ward 1")!.name).toBe("Ward 1 (2024), District of Columbia");
    expect(seat("DC", "unicameral", "at large")!.level).toBe("state");
    expect(seat("DC", "unicameral", "chairman")!.level).toBe("state");
    expect(seat("ID", "lower", "10a")!.geoid).toBe(seat("ID", "lower", "10b")!.geoid);
    expect(seat("VT", "upper", "chittenden southeast")!.name).toBe("Chittenden South East Senatorial District (2024), Vermont");
    expect(seat("MA", "upper", "berkshire hampden franklin and hampshire")!.name).toBe("Berkshire-Hampden-Franklin-Hampshire District (2024), Massachusetts");
    expect(seat("MA", "lower", "10th bristol")!.name).toBe("10th Bristol District (2024), Massachusetts");
    expect(seat("NH", "lower", "belknap 1")!.name).toBe("State House District Belknap 01 (2024), New Hampshire");
    expect(censusDistrictKey("Legislative (Senate) District 7 (2024), Washington")).toBe("7");
    expect(censusDistrictKey("Addison-1 State House District (2024), Vermont")).toBe("addison 1");
  });

  it("matches every roster seat or lists its district", () => {
    const seats = readStateLegislativeRoster().rows;
    const match = matchRosterSeats(value.rows, seats);
    expect(match.unmatched).toEqual(value.unmatchedDistricts);
    const listed = new Set(value.unmatchedDistricts.map((entry) => `${entry.stateCode}|${entry.chamber}|${entry.districtKey}`));
    for (const row of seats) expect(districtProfileFor(value, row) !== null || listed.has(`${row.stateCode}|${row.chamber}|${row.districtKey}`)).toBe(true);
    expect(match.states.filter((state) => state.matched < state.seats).map((state) => state.stateCode)).toEqual(["ME", "NH"]);
  });

  it("lists only Maine's tribal seats and New Hampshire's floterial districts as unmatched", () => {
    expect(value.unmatchedDistricts.filter((entry) => entry.stateCode === "ME")).toHaveLength(4);
    // New Hampshire has 203 House districts: 164 with Census areas and 39 floterials laid over them.
    expect(value.unmatchedDistricts.filter((entry) => entry.stateCode === "NH")).toHaveLength(39);
    expect(value.rows.filter((row) => row.stateCode === "NH" && row.level === "lower")).toHaveLength(164);
  });

  it("flags districts redrawn after the figures' lines", () => {
    expect(districtProfileFor(value, "TX-09")!.redrawnAfterVintage).toBe(true);
    expect(districtProfileFor(value, "NY-14")!.redrawnAfterVintage).toBe(false);
    expect(seat("MI", "upper", "1")!.redrawnAfterVintage).toBe(true);
    expect(seat("MI", "lower", "1")!.redrawnAfterVintage).toBe(false);
    expect(seat("MS", "lower", "41")!.redrawnAfterVintage).toBe(true);
    expect(seat("MS", "upper", "45")!.redrawnAfterVintage).toBe(true);
    expect(seat("AL", "upper", "25")!.redrawnAfterVintage).toBe(false);
  });

  it("gives adults by sex, age and education that add up to the voting-age population", () => {
    const profile = seat("VA", "lower", "1")!;
    const byAge = Object.values(profile.adultsBySexAge).flatMap((ages) => Object.values(ages));
    const byEducation = Object.values(profile.adultsBySexAgeEducation).flatMap((ages) => Object.values(ages).flatMap((levels) => Object.values(levels)));
    expect([byAge.length, byEducation.length]).toEqual([8, 40]);
    for (const cells of [byAge, byEducation]) expect(cells.reduce((sum, cell) => sum + cell.estimate!, 0)).toBe(profile.measures.votingAgePopulation.estimate);
  });

  it("fails when districts do not tile their state or a share passes 100%", () => {
    expect(() => buildDistrictProfiles(altered("b01001", "5001900US0612", "B01001_E001", "1748393"))).toThrow("TILING:CA|congressional");
    expect(() => buildDistrictProfiles(altered("b25003", "5001900US0612", "B25003_E003", "999999"))).toThrow("SHARE_RANGE:renters");
    expect(() => buildDistrictProfiles({ ...inputs, geography: [...inputs.geography, inputs.geography[0]!] })).toThrow("GEOID_DUPLICATE");
  });
});
