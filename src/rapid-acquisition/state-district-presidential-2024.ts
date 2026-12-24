import { readPinnedPackage, readSourceLock, type SourceLock } from "./intake/source-lock";
import { hash } from "./shared";
import type { StateChamber } from "./state-legislative-roster";

/**
 * The 2024 presidential vote in state legislative districts: a state's own
 * count by district where ten states give one, otherwise worked out from
 * precinct returns (MIT Election Data and Science Lab, 2024 and 2022).
 *
 * No open nationwide file of this exists. Each precinct's presidential vote is
 * placed in the district its voters chose a legislator in, on the same 2024
 * ballots or, for seats not on the 2024 ballot, on the 2022 ones. Every
 * district in the roster gets a figure or a reason it has none. Two states'
 * figures are estimates of another kind: Louisiana counts early votes by
 * parish (`louisiana-early-votes.ts`), and Mississippi's are for the districts
 * it drew in December 2026 (`mississippi-2027-districts.ts`).
 *
 * The method is checked against a known answer on every build: applied to US
 * House districts, it must reproduce The Downballot's published totals, and in
 * the ten states it must reproduce the official counts.
 */
export type DistrictPresidentialMethod = "precincts_2024" | "precincts_2022_districts" | "precincts_2023_districts" | "precincts_2026_districts" | "whole_house_districts" | "same_lines_other_chamber" | "early_votes_spread" | "census_blocks_2027_districts" | "official_count";
/** "official" is a state's own count by district; the other two are placed from precincts, with less or more of the vote shared between districts. */
export type DistrictPresidentialQuality = "official" | "measured" | "estimate";
export type WithheldReason = "no_district_in_precinct_files" | "county_file_unreliable" | "votes_missing_from_precinct_files" | "too_many_split_precincts" | "too_many_unplaced_precincts" | "lines_changed_after_2024";

export interface StateDistrictPresidentialRow {
  readonly stateCode: string;
  readonly chamber: StateChamber;
  readonly districtKey: string;
  readonly harrisVotes: number;
  readonly trumpVotes: number;
  readonly otherVotes: number;
  /** Harris minus Trump as a share of all presidential votes, in points. */
  readonly democraticMarginPercentagePoints: number;
  /** How much of the vote could be a neighboring district's, from precincts the two share, 0 to 1. In a state's own count, the share it had to divide by registered voters. */
  readonly mixedShare: number;
  /** The share of the vote whose precinct could not be placed, 0 to 1. */
  readonly unplacedShare: number;
  readonly method: DistrictPresidentialMethod;
  readonly quality: DistrictPresidentialQuality;
  readonly sourceIds: readonly string[];
}
export interface WithheldDistrict { readonly stateCode: string; readonly chamber: StateChamber; readonly districtKey: string; readonly reason: WithheldReason }

/** How far the same method lands from the published answer in US House districts. */
export interface MethodCheck { readonly shareAtMost: number; readonly districts: number; readonly meanAbsoluteError: number; readonly ninetyFifthPercentile: number; readonly largest: number }

export interface StateDistrictPresidential2024 {
  readonly schema: "state-district-presidential-2024-v1";
  readonly version: 1;
  readonly sourceIds: readonly string[];
  readonly methodology: Readonly<{
    election: "2024-11-05";
    marginDefinition: "harris_minus_trump_share_of_all_presidential_votes";
    splitPrecincts: "each_candidates_votes_follow_that_partys_legislative_votes";
    measuredMixedShareAtMost: number;
    estimateMixedShareAtMost: number;
    measuredUnplacedShareAtMost: number;
    estimateUnplacedShareAtMost: number;
  }>;
  /** Against The Downballot's published 2024 vote in US House districts, by how far precincts mix them with their neighbors. */
  readonly houseCheck: readonly MethodCheck[];
  /** The 2022-district method against the 2024-ballot method, where a district has both, by the share of unplaced precincts. */
  readonly earlierDistrictCheck: readonly MethodCheck[];
  /** The precinct method against the states' own counts, where a district has both, and against North Carolina's home-precinct returns. The official count is the one kept. */
  readonly officialCheck: readonly MethodCheck[];
  readonly unreliableCounties: readonly Readonly<{ countyFips: string; stateCode: string; presidentialVotesPerBallotCast: number }>[];
  readonly rows: readonly StateDistrictPresidentialRow[];
  readonly withheld: readonly WithheldDistrict[];
  readonly summary: Readonly<{ districts: number; official: number; measured: number; estimates: number; withheld: number; harrisDistricts: number; trumpDistricts: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

export const PACKAGE_DOMAIN = "dsa-seats:state-district-presidential-2024:v1";
export const STATE_DISTRICT_PRESIDENTIAL_2024 = {
  id: "state-district-presidential-2024-v1",
  path: "data/metadata/state-district-presidential-2024-v1.json",
  url: "urn:dsa-seats:state-district-presidential-2024:v1",
} as const;

/**
 * Set against North Carolina, where the state counts every vote in its voter's
 * own precinct and MIT's file pools early votes by county. Placed from the
 * pooled file, districts under 0.05 missed the state's count by 0.6 points at
 * most and those under 0.3 by 2; above 0.3 the misses reached 5 to 20 points.
 */
export const MEASURED_MIXED = 0.05;
export const ESTIMATE_MIXED = 0.3;
export const MEASURED_UNPLACED = 0.03;
export const ESTIMATE_UNPLACED = 0.1;
/** A 2022 district that has since moved this many of its people no longer tells where a precinct votes. A smaller move counts as mixed vote. */
export const MOVED_TOO_FAR = 0.1;
/**
 * A district's vote must be near what its share of its counties' residents
 * would cast. The states' own counts by district run from 0.81 to 1.23 of it.
 * Further off, the figure is an estimate; past these limits part of the
 * district is missing from the files, or part of another one is in the sum.
 * Where every precinct of its counties shows a race for the chamber, nobody can
 * be missing, and the limit is lower: a university's students vote elsewhere.
 */
export const COVERAGE = { least: 0.6, leastWhereNobodyIsMissing: 0.5, most: 1.45, outside: 0.02, measured: { least: 0.8, most: 1.25 } } as const;

/**
 * Upper-chamber districts made of whole lower-chamber districts, by number.
 * Read off the Census Bureau's 2024 TIGER/Line legislative boundaries: every
 * lower district listed lies wholly inside the upper one.
 */
const pairs = (count: number): Record<string, string[]> => Object.fromEntries(Array.from({ length: count }, (_, index) => [String(index + 1), [String(2 * index + 1), String(2 * index + 2)]]));
const numbered = (table: Readonly<Record<number, readonly number[]>>): Record<string, string[]> => Object.fromEntries(Object.entries(table).map(([upper, lower]) => [upper, lower.map(String)]));
export const UPPER_FROM_LOWER: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  AK: Object.fromEntries([..."abcdefghijklmnopqrst"].map((letter, index) => [letter, [String(2 * index + 1), String(2 * index + 2)]])),
  IA: pairs(50), IL: pairs(59), MT: pairs(50), OR: pairs(30),
  MN: Object.fromEntries(Array.from({ length: 67 }, (_, index) => [String(index + 1), [`${index + 1}a`, `${index + 1}b`]])),
  WI: Object.fromEntries(Array.from({ length: 33 }, (_, index) => [String(index + 1), [3 * index + 1, 3 * index + 2, 3 * index + 3].map(String)])),
  NV: numbered({ 1: [1, 17], 2: [11, 28], 3: [3, 10], 4: [6, 7], 5: [22, 29], 6: [34, 37], 7: [18, 20], 8: [2, 5], 9: [9, 42], 10: [15, 16], 11: [8, 35], 12: [21, 41], 13: [24, 30], 14: [31, 32], 15: [25, 27], 16: [26, 40], 17: [38, 39], 18: [4, 13], 19: [33, 36], 20: [19, 23], 21: [12, 14] }),
  OH: numbered({ 1: [81, 82, 83], 2: [44, 75, 89], 3: [5, 10, 12], 4: [45, 46, 47], 5: [39, 40, 80], 6: [36, 37, 38], 7: [28, 55, 56], 8: [27, 29, 30], 9: [24, 25, 26], 10: [70, 71, 74], 11: [41, 42, 43], 12: [78, 84, 85], 13: [52, 53, 54], 14: [62, 63, 90], 15: [1, 2, 3], 16: [4, 8, 11], 17: [91, 92, 93], 18: [19, 23, 57], 19: [60, 61, 98], 20: [68, 69, 73], 21: [18, 21, 22], 22: [66, 67, 76], 23: [13, 16, 20], 24: [14, 15, 17], 25: [6, 7, 9], 26: [86, 87, 88], 27: [31, 35, 72], 28: [32, 33, 34], 29: [48, 49, 50], 30: [94, 95, 96], 31: [51, 77, 97], 32: [64, 65, 99], 33: [58, 59, 79] }),
  WY: numbered({ 1: [1, 52], 2: [6, 62], 3: [2, 5], 4: [7, 8], 5: [12, 42], 6: [4, 10], 7: [9, 41], 8: [11, 44], 9: [13, 45], 10: [14, 46], 11: [15, 47], 12: [17, 48], 13: [39, 60], 14: [18, 20], 15: [19, 49], 16: [21, 22], 17: [16, 23], 18: [24, 50], 19: [25, 26], 20: [27, 28], 23: [3, 31], 24: [32, 53], 25: [33, 54], 26: [34, 55], 27: [35, 36], 28: [56, 57], 29: [37, 59], 30: [38, 58], 31: [43, 61] }),
};
/** States where both chambers use the same district lines, apart from districts split into A and B. */
export const SAME_LINES = ["AZ", "ID", "ND", "SD"] as const;

export const readStateDistrictPresidential2024 = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): StateDistrictPresidential2024 =>
  readPinnedPackage<StateDistrictPresidential2024>(lock, STATE_DISTRICT_PRESIDENTIAL_2024.id, PACKAGE_DOMAIN, root).value;

export const rowSetDigest = (rows: readonly StateDistrictPresidentialRow[]): string => hash(`${PACKAGE_DOMAIN}:rows`, rows);
