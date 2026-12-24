// @vitest-environment node
import { describe, expect, it } from "vitest";

import { checkOfficialDistrictPresidential, CLERK_TOLERANCE, MAX_SPLIT_SHARE, readRecords } from "./official-district-presidential-2024";

describe("2024 presidential vote by state legislative district from official sources", () => {
  const { rows, chambers } = checkOfficialDistrictPresidential();
  const row = (stateCode: string, chamber: string, district: string) => rows.find((entry) => entry.stateCode === stateCode && entry.chamber === chamber && entry.districtKey === district)!;
  const votes = (stateCode: string, chamber: string, district: string) => { const entry = row(stateCode, chamber, district); return [entry.harrisVotes, entry.trumpVotes, entry.totalVotes]; };
  const chamber = (stateCode: string, name: string) => chambers.find((entry) => entry.stateCode === stateCode && entry.chamber === name)!;
  /** The part of a district's vote read from whole precincts, as the sources print it. */
  const whole = (stateCode: string, name: string, district: string) => { const entry = row(stateCode, name, district); return entry.totalVotes * (1 - entry.splitShare); };

  it("accounts for every district, without duplicates, and adds up to the Clerk's statewide count", () => {
    expect(new Set(rows.map((entry) => `${entry.stateCode}:${entry.chamber}:${entry.districtKey}`)).size).toBe(rows.length);
    for (const entry of chambers) {
      expect(entry.districts + entry.excluded.length).toBe(entry.expectedDistricts);
      expect(entry.clerkGapShare).toBeLessThanOrEqual(CLERK_TOLERANCE);
      expect(entry.excluded.every((item) => item.reason.length > 0)).toBe(true);
    }
    expect(rows.every((entry) => entry.splitShare <= MAX_SPLIT_SHARE && entry.harrisVotes + entry.trumpVotes <= entry.totalVotes + 1)).toBe(true);
  });

  it("joins Virginia's precincts to the Department of Elections' registrant counts by district", () => {
    for (const [name, districts] of [["lower", 100], ["upper", 40]] as const) expect(chamber("VA", name)).toMatchObject({ districts, excluded: [], harrisMinusClerk: 0, trumpMinusClerk: 0 });
    // Senate District 1 is five whole localities, provisional ballots included.
    expect(votes("VA", "upper", "1")).toEqual([42_555, 76_625, 121_164]);
    // House District 1's 21 Arlington precincts hold 50,626 votes; the rest is its share of the county's provisionals.
    expect(votes("VA", "lower", "1")).toEqual([41_045, 9_905, 52_354]);
    expect(whole("VA", "lower", "1")).toBeCloseTo(50_626, -1);
  });

  it("sums New Jersey's municipalities into districts and leaves out those sharing Newark or Jersey City", () => {
    for (const name of ["lower", "upper"]) {
      expect(chamber("NJ", name)).toMatchObject({ districts: 36, harrisMinusClerk: 0, trumpMinusClerk: 0 });
      expect(chamber("NJ", name).excluded.map((item) => item.districtKey)).toEqual(["28", "29", "31", "32"]);
    }
    // District 9 is 19 Ocean County towns, summed here from the county's table.
    expect(votes("NJ", "upper", "9")).toEqual([50_221, 92_976, 145_046]);
    // District 33 is Guttenberg, North Bergen, Secaucus, Union City, Weehawken and West New York.
    expect(votes("NJ", "lower", "33").slice(0, 2)).toEqual([11_202 + 7_652 + 10_734 + 1_971 + 4_371 + 4_096, 7_881 + 5_820 + 9_402 + 1_290 + 2_171 + 4_026]);
  });

  it("reads California's districts from the Supplement to the Statement of Vote", () => {
    for (const [name, districts] of [["lower", 80], ["upper", 40]] as const) expect(chamber("CA", name)).toMatchObject({ basis: "official_by_district", districts, excluded: [], harrisMinusClerk: 0, trumpMinusClerk: 0, splitShare: 0 });
    // The totals row of each district; the total is the denominator of its percentage row.
    expect(votes("CA", "lower", "1")).toEqual([107_635, 150_401, 265_888]);
    expect(votes("CA", "upper", "14").slice(0, 2)).toEqual([131_840, 121_511]);
    expect(votes("CA", "upper", "40")).toEqual([228_522, 211_499, 453_279]);
  });

  it("reads Washington's districts from the Secretary of State's results by legislative district", () => {
    for (const name of ["lower", "upper"]) expect(chamber("WA", name)).toMatchObject({ basis: "official_by_district", districts: 49, excluded: [], harrisMinusClerk: 0, trumpMinusClerk: 0 });
    // Sums of the district's county rows; District 14 is the court-drawn Yakima Valley seat.
    expect(votes("WA", "lower", "14")).toEqual([17_323, 16_930, 35_326]);
    expect(votes("WA", "upper", "48")).toEqual([44_059, 15_883, 62_782]);
  });

  it("reads Maryland's delegate districts and adds them into senate districts", () => {
    for (const [name, districts] of [["lower", 71], ["upper", 47]] as const) expect(chamber("MD", name)).toMatchObject({ basis: "official_by_district", districts, excluded: [], harrisMinusClerk: 0, trumpMinusClerk: 0 });
    expect(votes("MD", "lower", "1a").slice(0, 2)).toEqual([5_378, 16_818]);
    expect(votes("MD", "lower", "47b").slice(0, 2)).toEqual([5_939, 1_292]);
    // Senate District 1 is delegate districts 1A, 1B and 1C.
    expect(votes("MD", "upper", "1").slice(0, 2)).toEqual([5_378 + 6_802 + 5_618, 16_818 + 14_565 + 16_302]);
  });

  it("sums Pennsylvania's precincts by the senate district each one carries", () => {
    expect(chamber("PA", "upper")).toMatchObject({ basis: "official_precinct_district_table", districts: 50, excluded: [], splitShare: 0 });
    // The precinct file was extracted before the last corrections the Clerk's totals carry.
    expect([chamber("PA", "upper").harrisMinusClerk, chamber("PA", "upper").trumpMinusClerk]).toEqual([-2_177, -267]);
    expect(votes("PA", "upper", "1")).toEqual([109_766, 26_581, 138_059]);
    expect(votes("PA", "upper", "35")).toEqual([44_996, 91_075, 137_232]);
  });

  it("reads Texas senate districts from the Legislative Council's election analysis", () => {
    expect(chamber("TX", "upper")).toMatchObject({ basis: "official_by_district", districts: 31, excluded: [], splitShare: 0 });
    // Harris, Trump, and those two with Oliver, Stein and write-ins.
    expect(votes("TX", "upper", "1")).toEqual([90_867, 309_025, 90_867 + 1_754 + 988 + 309_025 + 673]);
    expect(votes("TX", "upper", "27").slice(0, 2)).toEqual([115_490, 147_768]);
  });

  it("reads Colorado's senate district from each precinct number", () => {
    expect(chamber("CO", "upper")).toMatchObject({ basis: "official_precinct_district_table", districts: 35, excluded: [], harrisMinusClerk: 0, trumpMinusClerk: 0, splitShare: 0 });
    // Precincts whose second and third digits are 01 and 35, summed from the precinct file.
    expect(votes("CO", "upper", "1")).toEqual([24_263, 64_710, 91_074]);
    expect(votes("CO", "upper", "35")).toEqual([27_723, 72_198, 102_244]);
  });

  it("joins Hawaii's precinct results to the Office of Elections' precinct table", () => {
    expect(chamber("HI", "upper")).toMatchObject({ basis: "official_precinct_district_table", districts: 25, excluded: [], harrisMinusClerk: 0, trumpMinusClerk: 0, splitShare: 0 });
    // Precincts the table puts in Senate Districts 1 and 19, summed from the certified text file.
    expect(votes("HI", "upper", "1")).toEqual([14_763, 6_683, 21_908]);
    expect(votes("HI", "upper", "19")).toEqual([7_462, 6_563, 14_226]);
  });

  it("adds up the District of Columbia's precincts by ward, and gives citywide seats the city's vote", () => {
    expect(chamber("DC", "unicameral")).toMatchObject({ districts: 10, excluded: [], splitShare: 0 });
    const wards = [1, 2, 3, 4, 5, 6, 7, 8].map((ward) => votes("DC", "unicameral", `ward ${ward}`));
    expect(wards.reduce((sum, ward) => sum + ward[2]!, 0)).toBe(votes("DC", "unicameral", "at large")[2]);
    expect(votes("DC", "unicameral", "chairman")).toEqual(votes("DC", "unicameral", "at large"));
  });

  it("joins Delaware's election districts to the Department's district structure", () => {
    expect(chamber("DE", "upper")).toMatchObject({ basis: "official_precinct_district_table", districts: 21, excluded: [], harrisMinusClerk: 0, trumpMinusClerk: 0 });
    // Election districts the structure puts wholly in Senate Districts 4 and 15.
    expect(votes("DE", "upper", "4")).toEqual([16_020, 10_495, 26_947]);
    expect(votes("DE", "upper", "15")).toEqual([8_869, 15_835, 25_125]);
    // 922 votes on lines with no senate district are shared within their representative districts.
    expect(chamber("DE", "upper").splitShare).toBeCloseTo(922 / 511_697, 3);
  });

  it("reads quoted and unquoted rows alike", () => {
    expect(readRecords('a,b\n"1,000",2\r\n3,4\n')).toEqual([{ a: "1,000", b: "2" }, { a: "3", b: "4" }]);
    expect(() => readRecords("a,b\n1\n")).toThrow("ROW_WIDTH:2:1:2");
  });
});
