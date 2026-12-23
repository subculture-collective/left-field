import { gunzipSync } from "node:zlib";

import { HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES, readHouseDistrictPresidential2026Lines } from "./house-district-presidential-2026-lines";
import { readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { hash } from "./shared";
import { districtKey, readStateLegislativeRoster, STATE_LEGISLATIVE_ROSTER, type StateChamber } from "./state-legislative-roster";

/**
 * Census population facts for every congressional district, state legislative
 * district and state (fifty states and DC), from the ACS 5-year table-based
 * summary files for 2020-2024.
 *
 * District lines are the ones the Census tabulated: the 119th Congress and the
 * 2024 state legislative session. A district redrawn after that is flagged;
 * its figures still describe the old lines.
 *
 * Every build checks that the districts of each chamber add up to the state's
 * population, that no share exceeds its denominator, that no key repeats and
 * that the tables agree on the adult population. A Census annotation value
 * becomes null with a reason, never a number.
 */
export const ACS_YEAR = 2024;
export const ACS_BASE_URL = `https://www2.census.gov/programs-surveys/acs/summary_file/${ACS_YEAR}/table-based-SF`;
export const EXTRACT_DIRECTORY = `data/source/acs${ACS_YEAR}-districts`;
export const EXTRACT_ID_PREFIX = `census-acs${ACS_YEAR}-districts`;
export const GEOGRAPHY_EXTRACT_ID = `${EXTRACT_ID_PREFIX}-geography`;
export const LAND_AREA_EXTRACT_ID = `${EXTRACT_ID_PREFIX}-sld-land-area`;
export const UPSTREAM_MANIFEST_ID = `${EXTRACT_ID_PREFIX}-upstream-manifest`;

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, index) => from + index);

export const SEXES = ["male", "female"] as const;
export const ADULT_AGE_BANDS = ["18-29", "30-44", "45-64", "65+"] as const;
/** B15001 publishes its own age bands, which do not line up with the ones above. */
export const EDUCATION_AGE_BANDS = ["18-24", "25-34", "35-44", "45-64", "65+"] as const;
export const EDUCATION_LEVELS = ["lessThanHighSchool", "highSchool", "someCollege", "bachelorsOrHigher"] as const;
type Sex = (typeof SEXES)[number];
type AdultAgeBand = (typeof ADULT_AGE_BANDS)[number];
type EducationAgeBand = (typeof EDUCATION_AGE_BANDS)[number];
type EducationLevel = (typeof EDUCATION_LEVELS)[number];

/** B01001 lines by sex and age band. */
const AGE_LINES: Readonly<Record<Sex, Readonly<Record<AdultAgeBand, readonly number[]>>>> = {
  male: { "18-29": range(7, 11), "30-44": range(12, 14), "45-64": range(15, 19), "65+": range(20, 25) },
  female: { "18-29": range(31, 35), "30-44": range(36, 38), "45-64": range(39, 43), "65+": range(44, 49) },
};
/** B15001: each sex and age band has seven attainment lines after its subtotal. */
const educationLines = (sex: Sex, band: number): Record<EducationLevel, number[]> => {
  const first = (sex === "male" ? 4 : 45) + band * 8;
  return { lessThanHighSchool: [first, first + 1], highSchool: [first + 2], someCollege: [first + 3, first + 4], bachelorsOrHigher: [first + 5, first + 6] };
};

type Column = readonly [table: string, line: number];
const cells = (table: string, lines: readonly number[]): Column[] => lines.map((line) => [table, line]);

/** Each measure is one published line or a sum of published lines. */
export const MEASURES = {
  totalPopulation: cells("B01001", [1]),
  votingAgePopulation: cells("B05003", [8, 19]),
  citizenVotingAgePopulation: cells("B05003", [9, 11, 20, 22]),
  medianAge: cells("B01002", [1]),
  nonHispanicWhite: cells("B03002", [3]),
  nonHispanicBlack: cells("B03002", [4]),
  nonHispanicAsian: cells("B03002", [6]),
  hispanic: cells("B03002", [12]),
  /** Not Hispanic and American Indian, Pacific Islander, some other race or two or more races. */
  nonHispanicOther: cells("B03002", [5, 7, 8, 9]),
  population25AndOver: cells("B15003", [1]),
  bachelorsOrHigher: cells("B15003", [22, 23, 24, 25]),
  occupiedHousingUnits: cells("B25003", [1]),
  renterOccupiedUnits: cells("B25003", [3]),
  /** Renter households for which rent as a share of income was computed. */
  rentBurdenUniverse: cells("B25070", range(2, 10)),
  rentBurdened30Plus: cells("B25070", range(7, 10)),
  rentBurdened50Plus: cells("B25070", [10]),
  medianHouseholdIncome: cells("B19013", [1]),
  medianGrossRent: cells("B25064", [1]),
  povertyUniverse: cells("B17001", [1]),
  belowPoverty: cells("B17001", [2]),
  insuranceUniverse: cells("B27010", [1]),
  uninsured: cells("B27010", [17, 33, 50, 66]),
  employedCivilians16AndOver: cells("B24080", [1]),
  /** Local, state and federal government employees. */
  publicSectorWorkers: cells("B24080", [7, 8, 9, 17, 18, 19]),
  workers16AndOver: cells("B08301", [1]),
  publicTransitCommuters: cells("B08301", [10]),
  population3AndOver: cells("B14001", [1]),
  /** Undergraduate, graduate or professional school. */
  collegeEnrolled: cells("B14001", [8, 9]),
} as const satisfies Record<string, readonly Column[]>;
export type MeasureKey = keyof typeof MEASURES;

/** Share name to the measure that counts it and the measure it is a share of. */
export const SHARES = {
  votingAge: ["votingAgePopulation", "totalPopulation"],
  citizenVotingAge: ["citizenVotingAgePopulation", "votingAgePopulation"],
  nonHispanicWhite: ["nonHispanicWhite", "totalPopulation"],
  nonHispanicBlack: ["nonHispanicBlack", "totalPopulation"],
  nonHispanicAsian: ["nonHispanicAsian", "totalPopulation"],
  hispanic: ["hispanic", "totalPopulation"],
  nonHispanicOther: ["nonHispanicOther", "totalPopulation"],
  bachelorsOrHigher: ["bachelorsOrHigher", "population25AndOver"],
  renters: ["renterOccupiedUnits", "occupiedHousingUnits"],
  rentBurdened30Plus: ["rentBurdened30Plus", "rentBurdenUniverse"],
  rentBurdened50Plus: ["rentBurdened50Plus", "rentBurdenUniverse"],
  poverty: ["belowPoverty", "povertyUniverse"],
  uninsured: ["uninsured", "insuranceUniverse"],
  publicSector: ["publicSectorWorkers", "employedCivilians16AndOver"],
  publicTransit: ["publicTransitCommuters", "workers16AndOver"],
  collegeEnrolled: ["collegeEnrolled", "population3AndOver"],
} as const satisfies Record<string, readonly [MeasureKey, MeasureKey]>;
export type ShareKey = keyof typeof SHARES;

const adultKey = (sex: Sex, age: AdultAgeBand): string => `adults.${sex}.${age}`;
const educationKey = (sex: Sex, age: EducationAgeBand, level: EducationLevel): string => `education.${sex}.${age}.${level}`;
const CELLS: ReadonlyMap<string, readonly Column[]> = new Map<string, readonly Column[]>([
  ...Object.entries(MEASURES),
  ...SEXES.flatMap((sex) => ADULT_AGE_BANDS.map((age) => [adultKey(sex, age), cells("B01001", AGE_LINES[sex][age])] as const)),
  ...SEXES.flatMap((sex) => EDUCATION_AGE_BANDS.flatMap((age, band) => EDUCATION_LEVELS.map((level) => [educationKey(sex, age, level), cells("B15001", educationLines(sex, band)[level])] as const))),
]);
/** The order of `estimates` and `marginsOfError` in every row. */
export const CELL_KEYS: readonly string[] = [...CELLS.keys()];

/** Table id (lower case, as in the file name) to the lines this package reads. */
export const TABLE_LINES: Readonly<Record<string, readonly number[]>> = (() => {
  const out = new Map<string, Set<number>>();
  for (const columns of CELLS.values()) for (const [table, line] of columns) {
    const id = table.toLowerCase();
    out.set(id, (out.get(id) ?? new Set<number>()).add(line));
  }
  return Object.fromEntries([...out].sort(([left], [right]) => left.localeCompare(right)).map(([id, lines]) => [id, [...lines].sort((left, right) => left - right)]));
})();
export const extractColumns = (table: string): string[] => TABLE_LINES[table]!.flatMap((line) => [`${table.toUpperCase()}_E${String(line).padStart(3, "0")}`, `${table.toUpperCase()}_M${String(line).padStart(3, "0")}`]);
export const tableExtractId = (table: string): string => `${EXTRACT_ID_PREFIX}-${table}`;

export type DistrictLevel = "state" | "congressional" | "upper" | "lower";
export interface Geography {
  readonly geoid: string;
  readonly summaryLevel: "040" | "500" | "610" | "620";
  readonly stateCode: string;
  readonly name: string;
}
export interface LandArea {
  readonly geoid: string;
  /** Square meters in the Census files drawn on the 2024 session lines and on the 2026 lines. */
  readonly vintageLandArea: number;
  readonly currentLandArea: number;
}

export interface DistrictProfileRow {
  readonly geoid: string;
  readonly level: DistrictLevel;
  readonly stateCode: string;
  /** The chamber as the state roster names it; null for states and congressional districts. */
  readonly chamber: StateChamber | null;
  /** "CA-12" or "AK-AL"; null for other levels. */
  readonly federalLabel: string | null;
  /** The Census district name as a roster-style key; null for states and congressional districts. */
  readonly districtKey: string | null;
  readonly name: string;
  /** The district's lines changed after the ones these figures were tabulated on. */
  readonly redrawnAfterVintage: boolean;
  readonly estimates: readonly (number | null)[];
  readonly marginsOfError: readonly (number | null)[];
  /** Why a null is null, keyed by cell; margins of error are keyed `<cell>:moe`. */
  readonly missing: Readonly<Record<string, string>>;
  readonly rowSha256: string;
}

export interface UnmatchedDistrict {
  readonly stateCode: string;
  readonly chamber: StateChamber;
  readonly districtKey: string;
  readonly reason: "new_hampshire_floterial_district_without_census_area" | "maine_tribal_seat_without_geography";
}

export interface DistrictProfiles {
  readonly schema: "district-profiles-v1";
  readonly version: 1;
  readonly sourceIds: readonly string[];
  readonly vintage: Readonly<{ acsPeriod: "2020-2024"; congressionalDistricts: "119th_congress"; stateLegislativeDistricts: "2024_legislative_session" }>;
  readonly methodology: Readonly<{
    summedCellMarginOfError: "root_sum_of_squares_with_only_the_largest_zero_estimate_margin";
    controlledEstimateMarginOfError: "null_no_sampling_error";
    congressionalRedrawFlag: "district_vote_differs_on_the_november_2026_lines";
    legislativeRedrawFlag: "land_area_moved_over_1_percent_in_a_chamber_where_a_district_moved_over_5_percent";
  }>;
  readonly cellKeys: readonly string[];
  readonly rows: readonly DistrictProfileRow[];
  /** Roster districts with no Census area. */
  readonly unmatchedDistricts: readonly UnmatchedDistrict[];
  readonly summary: Readonly<{ states: number; congressionalDistricts: number; upperDistricts: number; lowerDistricts: number; unicameralDistricts: number; redrawnCongressionalDistricts: number; redrawnLegislativeDistricts: number; unmatchedDistricts: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

const PACKAGE_DOMAIN = "dsa-seats:district-profiles:v1";
export const DISTRICT_PROFILES = {
  id: "district-profiles-v1",
  path: "data/metadata/district-profiles-v1.json",
  url: "urn:dsa-seats:district-profiles:v1",
  parentIds: [GEOGRAPHY_EXTRACT_ID, ...Object.keys(TABLE_LINES).map(tableExtractId), LAND_AREA_EXTRACT_ID, HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES.id, STATE_LEGISLATIVE_ROSTER.id],
} as const;

const fail = (code: string): never => { throw new Error(`DISTRICT_PROFILES_${code}`); };

/** Annotation values the Census puts where a number would be. None of them is a count. */
const ANNOTATIONS: Readonly<Record<string, string>> = {
  "-999999999": "too_few_sample_cases",
  "-888888888": "not_applicable",
  "-666666666": "estimate_could_not_be_computed",
  "-555555555": "controlled_estimate_no_sampling_error",
  "-333333333": "median_in_open_ended_interval",
  "-222222222": "margin_of_error_could_not_be_computed",
};

export function parseAcsValue(raw: string | undefined): { value: number | null; reason: string | null } {
  const text = (raw ?? "").trim();
  if (text === "" || text === ".") return { value: null, reason: "blank_in_source" };
  if (ANNOTATIONS[text]) return { value: null, reason: ANNOTATIONS[text]! };
  if (!/^\d+(\.\d+)?$/.test(text)) return fail(`VALUE_UNKNOWN:${text}`);
  return { value: Number(text), reason: null };
}

/** A cell's estimate and margin from its published lines. */
export function sumCell(parts: readonly Readonly<{ estimate: string | undefined; margin: string | undefined }>[]): { estimate: number | null; margin: number | null; estimateReason: string | null; marginReason: string | null } {
  const values = parts.map((part) => ({ estimate: parseAcsValue(part.estimate), margin: parseAcsValue(part.margin) }));
  const gap = values.find((part) => part.estimate.value === null);
  if (gap) return { estimate: null, margin: null, estimateReason: gap.estimate.reason, marginReason: gap.estimate.reason };
  const estimate = values.reduce((total, part) => total + part.estimate.value!, 0);
  if (values.length === 1) return { estimate, margin: values[0]!.margin.value, estimateReason: null, marginReason: values[0]!.margin.reason };
  const unknown = values.find((part) => part.margin.value === null && part.margin.reason !== "controlled_estimate_no_sampling_error");
  if (unknown) return { estimate, margin: null, estimateReason: null, marginReason: unknown.margin.reason };
  if (values.every((part) => part.margin.value === null)) return { estimate, margin: null, estimateReason: null, marginReason: "controlled_estimate_no_sampling_error" };
  // Census guidance: of the zero estimates in a sum, only the largest margin counts.
  const zero = Math.max(0, ...values.filter((part) => part.estimate.value === 0).map((part) => part.margin.value ?? 0));
  const squares = values.filter((part) => part.estimate.value !== 0).reduce((total, part) => total + (part.margin.value ?? 0) ** 2, zero ** 2);
  return { estimate, margin: Math.round(Math.sqrt(squares)), estimateReason: null, marginReason: null };
}

/** Reads the retained pipe-delimited extracts: a header line, then one line per geography. */
export function parseExtract(text: string): Record<string, string>[] {
  const [header, ...lines] = text.trimEnd().split("\n");
  const names = header!.split("|");
  return lines.map((line) => {
    const values = line.split("|");
    if (values.length !== names.length) fail("EXTRACT_SHAPE");
    return Object.fromEntries(names.map((name, index) => [name, values[index]!]));
  });
}

/** The district part of a Census name such as "State House District Belknap 01 (2024), New Hampshire". */
export function censusDistrictKey(name: string): string {
  const district = name.slice(0, name.lastIndexOf(",")).replace(/ \(\d{4}\)$/, "")
    .replace(/^(?:State Senate|State House|State Representative|Assembly|State Legislative|Delegate|Legislative \((?:House|Senate)\)) (?:Sub)?[Dd]istrict /, "")
    .replace(/ (?:State House |Senatorial )?District$/, "");
  return districtKey(district);
}

/** Spellings that differ between the roster and the Census compare equal: "and", spacing and leading zeros. */
const matchKey = (key: string): string => districtKey(key).split(" ").filter((token) => token !== "and").map((token) => token.replace(/^0+(?=\d)/, "")).join("");

export interface StateDistrictQuery {
  readonly stateCode: string;
  readonly chamber: StateChamber;
  readonly districtKey: string;
}

/** The row key a state seat reads: Idaho's seats A and B share a district, and DC's citywide seats read DC. */
const stateIndexKey = ({ stateCode, chamber, districtKey: key }: StateDistrictQuery): string => {
  if (stateCode === "DC" && ["atlarge", "chairman"].includes(matchKey(key))) return "DC|state";
  const match = matchKey(key);
  return `${stateCode}|${chamber}|${stateCode === "ID" && chamber === "lower" ? match.replace(/(?<=\d)[ab]$/, "") : match}`;
};
const rowIndexKey = (row: Pick<DistrictProfileRow, "level" | "stateCode" | "chamber" | "federalLabel" | "districtKey">): string =>
  row.level === "state" ? `${row.stateCode}|state` : row.level === "congressional" ? row.federalLabel! : `${row.stateCode}|${row.chamber}|${matchKey(row.districtKey!)}`;

export interface Estimate {
  readonly estimate: number | null;
  readonly marginOfError: number | null;
}
export interface DistrictProfile {
  readonly geoid: string;
  readonly level: DistrictLevel;
  readonly stateCode: string;
  readonly name: string;
  readonly redrawnAfterVintage: boolean;
  readonly measures: Readonly<Record<MeasureKey, Estimate>>;
  readonly adultsBySexAge: Readonly<Record<Sex, Readonly<Record<AdultAgeBand, Estimate>>>>;
  readonly adultsBySexAgeEducation: Readonly<Record<Sex, Readonly<Record<EducationAgeBand, Readonly<Record<EducationLevel, Estimate>>>>>>;
  readonly missing: Readonly<Record<string, string>>;
}

const indexes = new WeakMap<DistrictProfiles, Map<string, DistrictProfileRow>>();
function view(value: DistrictProfiles, key: string): DistrictProfile | null {
  let index = indexes.get(value);
  if (!index) indexes.set(value, index = new Map(value.rows.map((row) => [rowIndexKey(row), row])));
  const row = index.get(key);
  if (!row) return null;
  const position = new Map(value.cellKeys.map((cell, at) => [cell, at]));
  const read = (cell: string): Estimate => {
    const at = position.get(cell) ?? fail(`CELL_UNKNOWN:${cell}`);
    return { estimate: row.estimates[at]!, marginOfError: row.marginsOfError[at]! };
  };
  const record = <K extends string, V>(keys: readonly K[], of: (key: K) => V): Record<K, V> => Object.fromEntries(keys.map((name) => [name, of(name)])) as Record<K, V>;
  return {
    geoid: row.geoid, level: row.level, stateCode: row.stateCode, name: row.name, redrawnAfterVintage: row.redrawnAfterVintage,
    measures: record(Object.keys(MEASURES) as MeasureKey[], read),
    adultsBySexAge: record(SEXES, (sex) => record(ADULT_AGE_BANDS, (age) => read(adultKey(sex, age)))),
    adultsBySexAgeEducation: record(SEXES, (sex) => record(EDUCATION_AGE_BANDS, (age) => record(EDUCATION_LEVELS, (level) => read(educationKey(sex, age, level))))),
    missing: row.missing,
  };
}

/** A House district by its label ("CA-12", "AK-AL"), or a state seat's district by state, chamber and district key. */
export const districtProfileFor = (value: DistrictProfiles, query: string | StateDistrictQuery): DistrictProfile | null =>
  view(value, typeof query === "string" ? query : stateIndexKey(query));
export const stateProfileFor = (value: DistrictProfiles, stateCode: string): DistrictProfile | null => view(value, `${stateCode}|state`);

/** A share in percent, or null when either side is missing or the denominator is zero. */
export function sharePercent(profile: DistrictProfile, share: ShareKey): number | null {
  const [numerator, denominator] = SHARES[share];
  const top = profile.measures[numerator].estimate, bottom = profile.measures[denominator].estimate;
  return top === null || bottom === null || bottom === 0 ? null : (top / bottom) * 100;
}

/** Which roster seats resolve to a row, state by state. */
export function matchRosterSeats(rows: readonly Pick<DistrictProfileRow, "level" | "stateCode" | "chamber" | "federalLabel" | "districtKey">[], seats: readonly StateDistrictQuery[]) {
  const known = new Set(rows.map(rowIndexKey));
  const states = new Map<string, { seats: number; matched: number }>();
  const unmatched = new Map<string, UnmatchedDistrict>();
  for (const seat of seats) {
    const state = states.get(seat.stateCode) ?? { seats: 0, matched: 0 };
    states.set(seat.stateCode, state);
    state.seats++;
    if (known.has(stateIndexKey(seat))) { state.matched++; continue; }
    const reason = seat.stateCode === "NH" && seat.chamber === "lower" && /^[a-z]+ \d+$/.test(seat.districtKey) ? "new_hampshire_floterial_district_without_census_area" as const
      : seat.stateCode === "ME" && /tribe|nation|band of/.test(seat.districtKey) ? "maine_tribal_seat_without_geography" as const
      : fail(`SEAT_UNMATCHED:${seat.stateCode}|${seat.chamber}|${seat.districtKey}`);
    unmatched.set(`${seat.stateCode}|${seat.chamber}|${seat.districtKey}`, { stateCode: seat.stateCode, chamber: seat.chamber, districtKey: seat.districtKey, reason });
  }
  return { states: [...states].sort(([left], [right]) => left.localeCompare(right)).map(([stateCode, counts]) => ({ stateCode, ...counts })), unmatched: [...unmatched].sort(([left], [right]) => left.localeCompare(right)).map(([, district]) => district) };
}

/**
 * State chambers redrawn after the 2024 session lines. A redraw is read from
 * the Census's own files: one district's land area moving over 5% marks the
 * chamber, and every district in it that moved over 1% is flagged. Smaller
 * moves elsewhere are boundary corrections. A change this cannot see is a swap
 * of equal land, so an unflagged district in these chambers is not proven
 * unchanged.
 */
export const REDRAWN_CHAMBERS = ["MI|upper", "MS|lower", "MS|upper"] as const;
const moved = (area: LandArea): number => Math.abs(area.currentLandArea - area.vintageLandArea) / Math.max(area.vintageLandArea, 1);

function redrawnDistricts(areas: readonly LandArea[], rows: ReadonlyMap<string, Geography>): Set<string> {
  const chamberOf = (geoid: string): string => {
    const geography = rows.get(geoid) ?? fail(`AREA_GEOGRAPHY_MISSING:${geoid}`);
    return `${geography.stateCode}|${geography.summaryLevel === "610" ? "upper" : "lower"}`;
  };
  const chambers = [...new Set(areas.filter((area) => moved(area) > 0.05).map((area) => chamberOf(area.geoid)))].sort();
  if (chambers.join() !== REDRAWN_CHAMBERS.join()) fail(`REDRAWN_CHAMBERS:${chambers.join()}`);
  return new Set(areas.filter((area) => moved(area) > 0.01 && chambers.includes(chamberOf(area.geoid))).map((area) => area.geoid));
}

export interface DistrictProfileInputs {
  readonly geography: readonly Geography[];
  /** Table id to the retained extract's lines. */
  readonly tables: Readonly<Record<string, readonly Readonly<Record<string, string>>[]>>;
  readonly landArea: readonly LandArea[];
  /** Labels of the House districts whose 2026 lines differ. */
  readonly redrawnCongressional: readonly string[];
  readonly seats: readonly StateDistrictQuery[];
}

/** A chamber's districts must add up to the state within this share of its population. */
const TILING_TOLERANCE = 0.0005;
/** "Not defined" areas are open water or land in no district; they carry no district. */
const undefinedArea = (geography: Geography): boolean => / not defined[ ,(]/.test(geography.name);

export function buildDistrictProfiles(inputs: DistrictProfileInputs): DistrictProfiles {
  const geography = new Map(inputs.geography.map((row) => [row.geoid, row]));
  if (geography.size !== inputs.geography.length) fail("GEOID_DUPLICATE");
  const tables = new Map(Object.keys(TABLE_LINES).map((table) => {
    const lines = inputs.tables[table] ?? fail(`TABLE_MISSING:${table}`);
    const byId = new Map(lines.map((line) => [line.GEO_ID!, line]));
    if (byId.size !== lines.length || byId.size !== geography.size) fail(`TABLE_ROWS:${table}`);
    return [table.toUpperCase(), byId] as const;
  }));
  const redrawnLegislative = redrawnDistricts(inputs.landArea, geography);
  const redrawnCongressional = new Set(inputs.redrawnCongressional);
  const position = new Map(CELL_KEYS.map((key, at) => [key, at]));

  const built = [...geography.values()].sort((left, right) => left.geoid.localeCompare(right.geoid)).map((area) => {
    const estimates: (number | null)[] = [], marginsOfError: (number | null)[] = [], missing: Record<string, string> = {};
    for (const [key, columns] of CELLS) {
      const cell = sumCell(columns.map(([table, line]) => {
        const source = tables.get(table)!.get(area.geoid) ?? fail(`ROW_MISSING:${table}:${area.geoid}`);
        const suffix = String(line).padStart(3, "0");
        return { estimate: source[`${table}_E${suffix}`] ?? fail(`COLUMN_MISSING:${table}_E${suffix}`), margin: source[`${table}_M${suffix}`] };
      }));
      estimates.push(cell.estimate);
      marginsOfError.push(cell.margin);
      if (cell.estimateReason) missing[key] = cell.estimateReason;
      else if (cell.marginReason) missing[`${key}:moe`] = cell.marginReason;
    }
    const level: DistrictLevel = area.summaryLevel === "040" ? "state" : area.summaryLevel === "500" ? "congressional" : area.summaryLevel === "620" ? "lower" : "upper";
    // The Census files Nebraska's one chamber and DC's wards under "upper".
    const chamber: StateChamber | null = level === "state" || level === "congressional" ? null : area.stateCode === "NE" || area.stateCode === "DC" ? "unicameral" : level;
    const code = area.geoid.slice(area.geoid.indexOf("US") + 4);
    // "00" is an at-large state and "98" is DC's delegate.
    const federalLabel = level === "congressional" ? `${area.stateCode}-${code === "00" || code === "98" ? "AL" : code}` : null;
    const key = chamber === null ? null : censusDistrictKey(area.name);
    const redrawnAfterVintage = federalLabel !== null ? redrawnCongressional.has(federalLabel) : redrawnLegislative.has(area.geoid);
    return { area, row: { geoid: area.geoid, level, stateCode: area.stateCode, chamber, federalLabel, districtKey: key, name: area.name, redrawnAfterVintage, estimates, marginsOfError, missing } };
  });

  const at = (key: string): number => position.get(key) ?? fail(`CELL_UNKNOWN:${key}`);
  const value = (row: { estimates: readonly (number | null)[] }, key: string): number | null => row.estimates[at(key)]!;
  const total = (row: { estimates: readonly (number | null)[] }, keys: readonly string[]): number => keys.reduce((sum, key) => sum + (value(row, key) ?? fail(`ADULT_CELL_MISSING:${key}`)), 0);

  for (const { row } of built) {
    for (const [share, [numerator, denominator]] of Object.entries(SHARES)) {
      const top = value(row, numerator), bottom = value(row, denominator);
      if (top !== null && bottom !== null && (top < 0 || top > bottom)) fail(`SHARE_RANGE:${share}:${row.geoid}`);
    }
    // B01001, B05003 and B15001 publish the same adults three ways.
    const adults = value(row, "votingAgePopulation");
    if (total(row, SEXES.flatMap((sex) => ADULT_AGE_BANDS.map((age) => adultKey(sex, age)))) !== adults) fail(`ADULTS_BY_AGE_MISMATCH:${row.geoid}`);
    if (total(row, SEXES.flatMap((sex) => EDUCATION_AGE_BANDS.flatMap((age) => EDUCATION_LEVELS.map((level) => educationKey(sex, age, level))))) !== adults) fail(`ADULTS_BY_EDUCATION_MISMATCH:${row.geoid}`);
  }

  const states = new Map(built.filter(({ row }) => row.level === "state").map(({ row }) => [row.stateCode, value(row, "totalPopulation") ?? fail(`STATE_POPULATION_MISSING:${row.stateCode}`)]));
  if (states.size !== 51) fail(`STATE_COUNT:${states.size}`);
  const chambers = new Map<string, number>();
  for (const { row } of built) if (row.level !== "state") {
    const group = `${row.stateCode}|${row.level}`;
    chambers.set(group, (chambers.get(group) ?? 0) + (value(row, "totalPopulation") ?? fail(`POPULATION_MISSING:${row.geoid}`)));
  }
  for (const stateCode of states.keys()) if (!chambers.has(`${stateCode}|congressional`) || !chambers.has(`${stateCode}|upper`)) fail(`CHAMBER_MISSING:${stateCode}`);
  for (const [group, population] of chambers) {
    const state = states.get(group.split("|")[0]!) ?? fail(`STATE_MISSING:${group}`);
    if (Math.abs(population - state) > state * TILING_TOLERANCE) fail(`TILING:${group}:${population}:${state}`);
  }

  const rows = built.filter(({ area }) => !undefinedArea(area)).map(({ row }): DistrictProfileRow => ({ ...row, rowSha256: hash(`${PACKAGE_DOMAIN}:row`, row) }));
  if (new Set(rows.map(rowIndexKey)).size !== rows.length) fail("KEY_DUPLICATE");
  const congressional = rows.filter((row) => row.level === "congressional");
  if (congressional.length !== 436) fail(`CONGRESSIONAL_COUNT:${congressional.length}`);
  for (const label of redrawnCongressional) if (!congressional.some((row) => row.federalLabel === label)) fail(`REDRAWN_DISTRICT_MISSING:${label}`);
  const unmatchedDistricts = matchRosterSeats(rows, inputs.seats).unmatched;
  const count = (level: DistrictLevel, unicameral = false): number => rows.filter((row) => row.level === level && (row.chamber === "unicameral") === unicameral).length;
  const unsigned = {
    schema: "district-profiles-v1" as const,
    version: 1 as const,
    sourceIds: DISTRICT_PROFILES.parentIds,
    vintage: { acsPeriod: "2020-2024" as const, congressionalDistricts: "119th_congress" as const, stateLegislativeDistricts: "2024_legislative_session" as const },
    methodology: {
      summedCellMarginOfError: "root_sum_of_squares_with_only_the_largest_zero_estimate_margin" as const,
      controlledEstimateMarginOfError: "null_no_sampling_error" as const,
      congressionalRedrawFlag: "district_vote_differs_on_the_november_2026_lines" as const,
      legislativeRedrawFlag: "land_area_moved_over_1_percent_in_a_chamber_where_a_district_moved_over_5_percent" as const,
    },
    cellKeys: CELL_KEYS,
    rows,
    unmatchedDistricts,
    summary: {
      states: count("state"),
      congressionalDistricts: congressional.length,
      upperDistricts: count("upper"),
      lowerDistricts: count("lower"),
      unicameralDistricts: count("upper", true),
      redrawnCongressionalDistricts: congressional.filter((row) => row.redrawnAfterVintage).length,
      redrawnLegislativeDistricts: rows.filter((row) => row.chamber !== null && row.redrawnAfterVintage).length,
      unmatchedDistricts: unmatchedDistricts.length,
    },
    rowSetSha256: hash(`${PACKAGE_DOMAIN}:rows`, rows),
  };
  return { ...unsigned, packageSha256: hash(PACKAGE_DOMAIN, unsigned) };
}

/** The builder's inputs, read from the retained extracts and the two packages it joins. */
export function readDistrictProfileInputs(root = process.cwd(), lock: SourceLock = readSourceLock(root)): DistrictProfileInputs {
  const extract = (id: string): Record<string, string>[] => parseExtract(gunzipSync(readRetainedSource(lock, id, root).bytes).toString("utf8"));
  return {
    geography: extract(GEOGRAPHY_EXTRACT_ID).map((row) => ({ geoid: row.GEO_ID!, summaryLevel: row.SUMLEVEL as Geography["summaryLevel"], stateCode: row.STUSAB!, name: row.NAME! })),
    tables: Object.fromEntries(Object.keys(TABLE_LINES).map((table) => [table, extract(tableExtractId(table))])),
    landArea: extract(LAND_AREA_EXTRACT_ID).map((row) => ({ geoid: row.GEO_ID!, vintageLandArea: Number(row.ALAND_2024_LINES), currentLandArea: Number(row.ALAND_2026_LINES) })),
    redrawnCongressional: readHouseDistrictPresidential2026Lines(root, lock).rows.filter((row) => row.linesChanged).map((row) => row.districtLabel),
    seats: readStateLegislativeRoster(root, lock).rows,
  };
}

export const readDistrictProfiles = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): DistrictProfiles =>
  readPinnedPackage<DistrictProfiles>(lock, DISTRICT_PROFILES.id, PACKAGE_DOMAIN, root).value;
