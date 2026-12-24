import { gunzipSync } from "node:zlib";

import { unzipSync } from "fflate";

import { readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { parseDelimited } from "./intake/table";
import { readWorkbookSheet } from "./intake/workbook";
import { districtKey, readStateLegislativeRoster } from "./state-legislative-roster";
import { readStatewidePresidential2024Pinned } from "./statewide-presidential-2024";

/**
 * The November 2024 presidential vote inside state legislative districts, for
 * chambers where no legislative race on the 2024 ballot could give it.
 *
 * Two kinds of source. Some states publish the vote by district themselves
 * (`official_by_district`). Others publish which district each precinct is in,
 * which joins to precinct presidential results
 * (`official_precinct_district_table`). Where a precinct is divided between
 * districts it is allocated by registered voters in each part, and votes not
 * reported by precinct (provisional ballots) are allocated by the county's
 * registered voters in each district. `splitShare` is the share of a district's
 * vote that came through either kind of allocation; a district above 15% is
 * left out.
 *
 * Every chamber's districts, including any left out, must add up to the House
 * Clerk's statewide Harris and Trump votes within 0.5%, and every district in
 * the current roster must be present or named with a reason.
 */
export type OfficialDistrictChamber = "lower" | "upper" | "unicameral";
export type OfficialDistrictBasis = "official_by_district" | "official_precinct_district_table";

export interface OfficialDistrictPresidentialRow {
  readonly stateCode: string;
  readonly chamber: OfficialDistrictChamber;
  readonly districtKey: string;
  readonly harrisVotes: number;
  readonly trumpVotes: number;
  /** Votes cast for any presidential candidate; blank and spoiled ballots are not counted. */
  readonly totalVotes: number;
  readonly basis: OfficialDistrictBasis;
  readonly splitShare: number;
  readonly sourceIds: readonly string[];
  readonly linesNote: string | null;
}

export interface OfficialDistrictPresidentialChamber {
  readonly stateCode: string;
  readonly chamber: OfficialDistrictChamber;
  readonly basis: OfficialDistrictBasis;
  readonly expectedDistricts: number;
  readonly districts: number;
  readonly excluded: readonly Readonly<{ districtKey: string; reason: string }>[];
  /** Every computed district, left out or not, minus the Clerk's statewide count. */
  readonly harrisMinusClerk: number;
  readonly trumpMinusClerk: number;
  /** The larger of the two gaps as a share of the Clerk's count for that candidate. */
  readonly clerkGapShare: number;
  /** Share of the state's vote that was allocated rather than read whole. */
  readonly splitShare: number;
}

export interface OfficialDistrictPresidentialSource {
  readonly id: string;
  readonly url: string;
  readonly path: string;
  readonly publisher: string;
  readonly title: string;
}

const DIRECTORY = "data/source/rapid/district-presidential-2024";
const VA_REGISTRANTS = "https://www.elections.virginia.gov/media/registration-statistics/2024/11/csv";

export const OFFICIAL_DISTRICT_PRESIDENTIAL_SOURCES = [
  { id: "district-presidential-2024-va-house-registrants", url: `${VA_REGISTRANTS}/Daily_Registrant_Count_By_House_2024_12_02_053520.csv`, path: `${DIRECTORY}/va/house-registrants-2024-12-02.csv.gz`, publisher: "Virginia Department of Elections", title: "Registrant count by House of Delegates district, locality and precinct, end of November 2024" },
  { id: "district-presidential-2024-va-senate-registrants", url: `${VA_REGISTRANTS}/Daily_Registrant_Count_By_Senate_2024_12_02_053653.csv`, path: `${DIRECTORY}/va/senate-registrants-2024-12-02.csv.gz`, publisher: "Virginia Department of Elections", title: "Registrant count by Senate district, locality and precinct, end of November 2024" },
  { id: "district-presidential-2024-nj-president", url: "https://www.nj.gov/state/elections/election-information-2024.shtml", path: `${DIRECTORY}/nj/president-2024-by-municipality.layout.txt.gz`, publisher: "New Jersey Division of Elections", title: "Official 2024 general election results for President by municipality, 21 county tables (text layout)" },
  { id: "district-presidential-2024-nj-municipalities", url: "https://www.apportionmentcommission.org/documents/2022/NJ_LDS22_30_DEMOGR_MCDS_AND_SPLITS.xlsx", path: `${DIRECTORY}/nj/municipalities-by-district-2022.xlsx`, publisher: "New Jersey Apportionment Commission", title: "Municipalities and municipal splits by legislative district, 2022 map" },
  { id: "district-presidential-2024-ca-assembly", url: "https://elections.cdn.sos.ca.gov/sov/2024-general/ssov/pres-by-assembly.xlsx", path: `${DIRECTORY}/ca/pres-by-assembly.xlsx`, publisher: "California Secretary of State", title: "Supplement to the Statement of Vote, November 5, 2024: President by State Assembly District" },
  { id: "district-presidential-2024-ca-senate", url: "https://elections.cdn.sos.ca.gov/sov/2024-general/ssov/pres-by-senate.xlsx", path: `${DIRECTORY}/ca/pres-by-senate.xlsx`, publisher: "California Secretary of State", title: "Supplement to the Statement of Vote, November 5, 2024: President by State Senate District" },
  { id: "district-presidential-2024-wa-by-district", url: "https://www.sos.wa.gov/sites/default/files/2024-12/2024Gen%20Results%20by%20Legislative%20District.xlsx", path: `${DIRECTORY}/wa/results-by-legislative-district.xlsx`, publisher: "Washington Secretary of State", title: "2024 General Election results by legislative district (court-designated 2024 map)" },
  { id: "district-presidential-2024-md-breakdown", url: "https://elections.maryland.gov/elections/archive/2024/election_data/PG24_LegislativeBreakDown.csv", path: `${DIRECTORY}/md/PG24_LegislativeBreakDown.csv`, publisher: "Maryland State Board of Elections", title: "2024 Presidential General Election results by State legislative district" },
  { id: "district-presidential-2024-pa-precinct-returns", url: "https://www.pa.gov/content/dam/copapwp-pagov/en/dos/resources/voting-and-elections/bulk-data/2024-general-election/er/erstat_2024_g_268768_20250129.txt", path: `${DIRECTORY}/pa/president-2024-by-precinct.csv.gz`, publisher: "Pennsylvania Department of State", title: "2024 General Election precinct returns: President, with each precinct's State Senatorial District" },
  { id: "district-presidential-2024-tx-senate-report", url: "https://data.capitol.texas.gov/dataset/70836384-f10c-423d-a36e-748d7e000872/resource/34ca3850-1a27-4696-8bdf-5cb82869792a/download/plans2168_r206_election24g.pdf", path: `${DIRECTORY}/tx/senate-election-analysis-2024.pdf`, publisher: "Texas Legislative Council", title: "Election Analysis (RED-206), Senate districts, plan S2168, 2024 General Election" },
  { id: "district-presidential-2024-co-precinct-numbering", url: "https://leg.colorado.gov/sites/default/files/images/olls/crs2024-title-01.pdf", path: `${DIRECTORY}/co/crs-1-5-101.5-precinct-numbering.txt`, publisher: "Colorado General Assembly", title: "Colorado Revised Statutes 1-5-101.5, precinct numbering" },
  { id: "district-presidential-2024-hi-precinct-results", url: "https://files.hawaii.gov/elections/files/results/2024/General/media.txt", path: `${DIRECTORY}/hi/president-2024-by-precinct.csv.gz`, publisher: "Hawaii Office of Elections", title: "2024 General Election certified results by precinct: President" },
  { id: "district-presidential-2024-hi-precinct-districts", url: "https://elections.hawaii.gov/resources/districts-and-precincts/", path: `${DIRECTORY}/hi/districts-and-precincts.html`, publisher: "Hawaii Office of Elections", title: "District and precinct table with each precinct's State Senate district" },
  { id: "district-presidential-2024-de-results", url: "https://elections.delaware.gov/reports/GE2024.html", path: `${DIRECTORY}/de/president-2024-by-election-district.csv.gz`, publisher: "Delaware Department of Elections", title: "2024 General Election report: President by election district" },
  { id: "district-presidential-2024-de-structure", url: "https://elections.delaware.gov/maps/pdfs/DEDistrictStructure_2022_2032_v4.xlsx", path: `${DIRECTORY}/de/election-district-structure-2022-2032.xlsx`, publisher: "Delaware Department of Elections", title: "Statewide election district structure, 2022-2032" },
  { id: "district-presidential-2024-de-registration", url: "https://elections.delaware.gov/voter/registrationtotals/pdfs/vrt_SD20241101.csv", path: `${DIRECTORY}/de/registration-by-senate-district-2024-11-01.csv`, publisher: "Delaware Department of Elections", title: "Registration totals by senate, representative and election district, November 1, 2024" },
] as const satisfies readonly OfficialDistrictPresidentialSource[];

type SourceId = (typeof OFFICIAL_DISTRICT_PRESIDENTIAL_SOURCES)[number]["id"];

/** A district left out above this share of allocated vote. */
export const MAX_SPLIT_SHARE = 0.15;
/** The largest accepted gap to the Clerk's statewide Harris or Trump count. */
export const CLERK_TOLERANCE = 0.005;

const fail = (code: string): never => { throw new Error(`OFFICIAL_DISTRICT_PRESIDENTIAL_${code}`); };

type Votes = { harris: number; trump: number; total: number };
/** One precinct's presidential vote. `county` groups it with the units it may share a fallback with. */
interface Unit { readonly county: string; readonly precinct: string; readonly votes: Votes }
/** District key to weight; the weights need not add to one. */
type Parts = ReadonlyMap<string, number>;
interface Tally extends Votes { allocated: number }

/** Everything one chamber's parser hands to the shared checks. */
interface ChamberInput {
  readonly stateCode: string;
  readonly chamber: OfficialDistrictChamber;
  readonly basis: OfficialDistrictBasis;
  /** Seats' districts in the chamber, including any left out. */
  readonly expectedDistricts: number;
  readonly sourceIds: readonly string[];
  readonly linesNote: string | null;
  readonly tallies: ReadonlyMap<string, Tally>;
  /** Seats the whole state elects, whose vote is therefore the state's. */
  readonly statewide?: readonly string[];
  /** Districts not published, whatever their tally says, and why. */
  readonly excluded?: ReadonlyMap<string, string>;
}

// ---------------------------------------------------------------- reading

interface Context { readonly root: string; readonly lock: SourceLock }

const bytesOf = (context: Context, id: string): Buffer => readRetainedSource(context.lock, id, context.root).bytes;
const textOf = (context: Context, id: SourceId): string => {
  const bytes = bytesOf(context, id);
  return (bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes).toString("utf8").replace(/^﻿/, "");
};

/** Rows of a comma-separated file keyed by header. Lines without quotes skip the quote-aware reader, which these sizes need. */
export function readRecords(text: string, delimiter: "," | "\t" | "|" | ";" = ","): Record<string, string>[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line !== "");
  const split = (line: string): string[] => line.includes('"') ? parseDelimited(line, delimiter)[0]! : line.split(delimiter);
  const header = split(lines[0] ?? fail("FILE_EMPTY")).map((name) => name.trim());
  return lines.slice(1).map((line, index) => {
    const cells = split(line);
    if (cells.length !== header.length) fail(`ROW_WIDTH:${index + 2}:${cells.length}:${header.length}`);
    return Object.fromEntries(header.map((name, column) => [name, cells[column]!]));
  });
}

/** A count as printed: thousands separators allowed, blank meaning none. */
const count = (value: string | undefined, where: string): number => {
  const text = (value ?? "").replace(/[\s,]/g, "");
  if (text === "") return 0;
  return /^\d+(\.0+)?$/.test(text) ? Number(text) : fail(`COUNT_INVALID:${where}:${value}`);
};

const NOT_A_VOTE = /^(OVER ?VOTES?|UNDER ?VOTES?|BLANKS?|BLANK BALLOTS?|SPOILED|VOIDS?|REGISTERED VOTERS|BALLOTS CAST|TOTAL VOTES( CAST)?|CONTEST TOTALS?|TOTAL)$/i;

/** Every row of a state's retained MEDSL precinct file. */
function medslRecords(context: Context, stateCode: string): Record<string, string>[] {
  const state = stateCode.toLowerCase();
  const files = unzipSync(new Uint8Array(bytesOf(context, `medsl-2024-house-state-${state}`)));
  const csv = files[`${state}24.csv`] ?? fail(`MEDSL_MEMBER_MISSING:${state}`);
  return readRecords(Buffer.from(csv).toString("utf8"));
}

/**
 * The presidential rows of a retained MEDSL precinct file, one unit per precinct.
 * Where a precinct carries a TOTAL mode for a candidate, only that row counts;
 * otherwise its modes are summed.
 */
function medslUnits(rows: readonly Record<string, string>[]): Unit[] {
  const precincts = new Map<string, { county: string; precinct: string; candidates: Map<string, { total: number | null; modes: number }> }>();
  for (const row of rows) {
    if (row.office !== "US PRESIDENT") continue;
    const candidate = row.candidate!.trim();
    if (NOT_A_VOTE.test(candidate)) continue;
    const county = row.county_fips!.padStart(5, "0"), key = `${county}|${row.jurisdiction_name}|${row.precinct}`;
    let precinct = precincts.get(key);
    if (!precinct) precincts.set(key, precinct = { county, precinct: row.precinct!, candidates: new Map() });
    const cell = precinct.candidates.get(candidate) ?? { total: null, modes: 0 };
    const votes = count(row.votes, key);
    if (row.mode === "TOTAL") cell.total = (cell.total ?? 0) + votes; else cell.modes += votes;
    precinct.candidates.set(candidate, cell);
  }
  return [...precincts.values()].map(({ county, precinct, candidates }) => {
    const votes = { harris: 0, trump: 0, total: 0 };
    for (const [candidate, cell] of candidates) {
      const value = cell.total ?? cell.modes;
      if (/\bHARRIS\b/.test(candidate)) votes.harris += value;
      if (/\bTRUMP\b/.test(candidate)) votes.trump += value;
      votes.total += value;
    }
    return { county, precinct, votes };
  });
}

// ---------------------------------------------------------------- allocation

const add = (tallies: Map<string, Tally>, district: string, votes: Votes, share: number, allocated: boolean): void => {
  const tally = tallies.get(district) ?? { harris: 0, trump: 0, total: 0, allocated: 0 };
  tally.harris += votes.harris * share;
  tally.trump += votes.trump * share;
  tally.total += votes.total * share;
  if (allocated) tally.allocated += votes.total * share;
  tallies.set(district, tally);
};

/** Parts with no weight at all (no registrants in any) are shared evenly. */
const shares = (parts: Parts): [string, number][] => {
  const whole = [...parts.values()].reduce((sum, weight) => sum + weight, 0);
  return [...parts].map(([district, weight]): [string, number] => [district, whole > 0 ? weight / whole : 1 / parts.size]).filter(([, share]) => share > 0);
};

/**
 * Puts each unit's vote in its district. A divided precinct is shared by its
 * parts' weights; `parts` returning null means the unit is not a place (a
 * provisional or absentee line) and is shared by its county's weights.
 */
function allocate(units: readonly Unit[], parts: (unit: Unit) => Parts | null, countyParts: (county: string) => Parts): Map<string, Tally> {
  const tallies = new Map<string, Tally>();
  for (const unit of units) {
    if (unit.votes.total === 0) continue;
    const divided = shares(parts(unit) ?? countyParts(unit.county));
    if (divided.length === 0) fail(`UNIT_UNPLACED:${unit.county}:${unit.precinct}`);
    for (const [district, share] of divided) add(tallies, district, unit.votes, share, divided.length > 1);
  }
  return tallies;
}

const addWeight = <K>(map: Map<K, Map<string, number>>, key: K, district: string, weight: number): void => {
  const parts = map.get(key) ?? new Map<string, number>();
  parts.set(district, (parts.get(district) ?? 0) + weight);
  map.set(key, parts);
};

// ---------------------------------------------------------------- Virginia

/** Registrants by precinct and by locality, from one of the Department of Elections' district files. */
function virginiaRegistrants(text: string) {
  const precincts = new Map<string, Map<string, number>>(), localities = new Map<string, Map<string, number>>();
  for (const row of readRecords(text)) {
    const number = row.District!.match(/^(?:HSE|SEN) +(\d+)$/)?.[1];
    // A handful of rows carry no district number and one or two registrants each.
    if (!number) continue;
    const locality = row.Locality!.match(/^Locality: (\d{3}) /)?.[1] ?? fail(`VA_LOCALITY:${row.Locality}`);
    const district = districtKey(number), registrants = count(row.ALL_VOTERS, "VA_ALL_VOTERS");
    addWeight(precincts, `51${locality}|${row.PrecinctCode!.trim().padStart(4, "0")}`, district, registrants);
    addWeight(localities, `51${locality}`, district, registrants);
  }
  return { precincts, localities };
}

function virginia(context: Context): ChamberInput[] {
  const units = medslUnits(medslRecords(context, "VA"));
  return ([["lower", "district-presidential-2024-va-house-registrants", 100], ["upper", "district-presidential-2024-va-senate-registrants", 40]] as const).map(([chamber, id, expectedDistricts]) => {
    const { precincts, localities } = virginiaRegistrants(textOf(context, id));
    const tallies = allocate(units, (unit) => {
      if (/ PROVISIONALS$/.test(unit.precinct)) return null;
      const code = unit.precinct.match(/^\s*(\d+)/)?.[1] ?? fail(`VA_PRECINCT:${unit.precinct}`);
      return precincts.get(`${unit.county}|${code.padStart(4, "0")}`) ?? fail(`VA_PRECINCT_UNMATCHED:${unit.county}:${unit.precinct}`);
    }, (county) => localities.get(county) ?? fail(`VA_LOCALITY_UNMATCHED:${county}`));
    return { stateCode: "VA", chamber, basis: "official_precinct_district_table", expectedDistricts, sourceIds: [id, "medsl-2024-house-state-va"], linesNote: null, tallies };
  });
}

// ---------------------------------------------------------------- New Jersey

/** The documents joined into one retained extract, each under a "=== url sha256=…" line. */
const sections = (text: string): { url: string; lines: string[] }[] =>
  text.split(/^=== /m).slice(1).map((section) => {
    const [head = "", ...lines] = section.split("\n");
    return { url: head.split(" ")[0]!, lines };
  });

/** County-level lines that belong to no municipality: overseas federal ballots and hand counts. */
const NJ_COUNTY_POOL = /^(Federal|Overseas|Hand Counts)/i;
const njName = (name: string): string =>
  name.replace(/([a-z])(Boro|Twp)/g, "$1 $2").replace(/,? City of$/, "").toLowerCase().replace(/['’.]/g, "").replace(/-/g, " ").replace(/&/g, "and").replace(/\btownship\b/g, "twp").replace(/\bborough\b/g, "boro").replace(/\s+/g, " ").trim();
const njBaseName = (name: string): string => njName(name).replace(/ (city|town|twp|boro|village)$/, "");

/** Each county's municipalities and pooled lines, from the Division of Elections' presidential tables. */
export function parseNewJerseyPresident(text: string): Map<string, { municipalities: Map<string, Votes>; pool: Votes }> {
  const counties = new Map<string, { municipalities: Map<string, Votes>; pool: Votes }>();
  for (const { url, lines } of sections(text)) {
    const county = url.match(/president-([a-z]+)\.pdf$/)?.[1] ?? fail(`NJ_PRESIDENT_URL:${url}`);
    const rows = new Map<string, number[]>();
    let total: number[] | null = null;
    for (const line of lines) {
      if (/Kamala|Trump/.test(line) && !/Kamala D\. Harris\s+Donald J\. Trump/.test(line)) fail(`NJ_PRESIDENT_COLUMNS:${county}`);
      const match = line.match(/^\s*([A-Z].*?)\s{2,}(\d[\d,]*(?:\s+\d[\d,]*)*)\s*$/);
      if (!match) continue;
      const name = match[1]!.trim(), values = match[2]!.split(/\s+/).map((value) => count(value, `NJ:${county}:${name}`));
      // Only a pooled line may leave candidate cells blank; its Harris and Trump cells come first.
      if (values.length !== 9 && !(NJ_COUNTY_POOL.test(name) && values.length >= 2 && values.length < 9)) fail(`NJ_PRESIDENT_CELLS:${county}:${name}:${values.length}`);
      if (name === "COUNTY TOTAL") { total = values; continue; }
      // Some tables repeat their last row on a second print page.
      const earlier = rows.get(name);
      if (earlier && earlier.join() !== values.join()) fail(`NJ_PRESIDENT_ROW_CONFLICT:${county}:${name}`);
      rows.set(name, values);
    }
    const column = (index: number): number => [...rows.values()].reduce((sum, values) => sum + values[index]!, 0);
    const summed = [...rows.values()].flat().reduce((sum, value) => sum + value, 0);
    if (!total || column(0) !== total[0] || column(1) !== total[1] || summed !== total.reduce((sum, value) => sum + value, 0)) fail(`NJ_PRESIDENT_COUNTY_SUM:${county}:${column(0)}:${column(1)}:${summed}`);
    const municipalities = new Map<string, Votes>(), pool = { harris: 0, trump: 0, total: 0 };
    for (const [name, values] of rows) {
      const votes = { harris: values[0]!, trump: values[1]!, total: values.reduce((sum, value) => sum + value, 0) };
      if (NJ_COUNTY_POOL.test(name)) { pool.harris += votes.harris; pool.trump += votes.trump; pool.total += votes.total; }
      else municipalities.set(name, votes);
    }
    counties.set(county, { municipalities, pool });
  }
  if (counties.size !== 21) fail(`NJ_COUNTY_COUNT:${counties.size}`);
  return counties;
}

/** New Jersey's county codes, as the second part of a municipality's census code, to the slugs in the result URLs. */
const NJ_COUNTIES = ["atlantic", "bergen", "burlington", "camden", "capemay", "cumberland", "essex", "gloucester", "hudson", "hunterdon", "mercer", "middlesex", "monmouth", "morris", "ocean", "passaic", "salem", "somerset", "sussex", "union", "warren"].map((slug, index): [string, string] => [String(index * 2 + 1).padStart(3, "0"), slug]);
/** Municipalities that share a name in the commission's list and sit in different districts, by census code. */
const NJ_TWINS: Readonly<Record<string, string>> = { "3402706610": "Boonton Town", "3402706640": "Boonton Township", "3401939630": "Lebanon Boro", "3401939660": "Lebanon Township" };
/** Spellings in the county tables that the commission spells otherwise. */
const NJ_SPELLINGS: Readonly<Record<string, string>> = { cinnnaminson: "cinnaminson", greenbrook: "green brook", hacketstown: "hackettstown", phillpsburg: "phillipsburg", sayerville: "sayreville" };

/** Each county's municipalities and their districts, from the Apportionment Commission's list. */
export function parseNewJerseyMunicipalities(bytes: Buffer): Map<string, { name: string; district: string }[]> {
  const sheet = readWorkbookSheet(bytes, "Sheet1");
  if (sheet.at(1, 1) !== "MCD" || sheet.at(2, 1) !== "Name" || sheet.at(3, 1) !== "LD") fail("NJ_LIST_HEADER");
  const slugs = new Map(NJ_COUNTIES), out = new Map<string, { name: string; district: string }[]>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const code = sheet.at(1, row), printed = sheet.at(2, row);
    // Water and other areas outside any municipality carry no residents.
    if (printed === "" || /^County subdivisions not defined/.test(printed)) continue;
    const county = slugs.get(code.slice(2, 5)) ?? fail(`NJ_LIST_CODE:${code}`);
    const name = NJ_TWINS[code] ?? printed.replace(/ NJ$/, "").replace(/^City of /, "").replace(/ Village$/, "");
    out.set(county, [...(out.get(county) ?? []), { name, district: districtKey(sheet.at(3, row)) }]);
  }
  if (out.size !== 21) fail(`NJ_LIST_COUNTIES:${out.size}`);
  return out;
}

/** Cities the 2022 map divides between districts; no retained source gives their 2024 vote by ward. */
const NJ_DIVIDED_CITIES = ["essex|Newark", "hudson|Jersey City"];

function newJersey(context: Context): ChamberInput[] {
  const president = parseNewJerseyPresident(textOf(context, "district-presidential-2024-nj-president"));
  const listing = parseNewJerseyMunicipalities(bytesOf(context, "district-presidential-2024-nj-municipalities"));
  const tallies = new Map<string, Tally>(), excluded = new Map<string, string>(), divided: string[] = [];
  for (const [county, { municipalities, pool }] of president) {
    const listed = listing.get(county) ?? fail(`NJ_COUNTY_UNLISTED:${county}`);
    const weights = new Map<string, number>(), matched = new Set<object>();
    for (const [name, votes] of municipalities) {
      const spelled = (value: string): string => NJ_SPELLINGS[value] ?? value;
      const exact = listed.filter((entry) => njName(entry.name) === njName(name));
      const near = exact.length ? exact : listed.filter((entry) => njName(entry.name) === spelled(njBaseName(name)));
      if (near.length === 0) fail(`NJ_MUNICIPALITY_UNMATCHED:${county}:${name}`);
      for (const entry of near) matched.add(entry);
      const districts = [...new Set(near.map((entry) => entry.district))].sort();
      if (districts.length > 1) {
        const label = `${county}|${name}`;
        if (!NJ_DIVIDED_CITIES.includes(label)) fail(`NJ_MUNICIPALITY_DIVIDED:${label}`);
        divided.push(label);
        for (const district of districts) excluded.set(district, `holds part of ${name}, which is divided between districts ${districts.join(" and ")}; neither source gives its 2024 presidential vote by part`);
      }
      // An excluded city's vote is shared evenly only so the statewide sum can be checked.
      for (const district of districts) {
        add(tallies, district, votes, 1 / districts.length, districts.length > 1);
        weights.set(district, (weights.get(district) ?? 0) + votes.total / districts.length);
      }
    }
    // Pine Valley, still in the 2022 list, has since merged into Pine Hill, in the same district.
    for (const entry of listed) if (!matched.has(entry) && !(county === "camden" && entry.name === "Pine Valley")) fail(`NJ_MUNICIPALITY_WITHOUT_VOTES:${county}:${entry.name}`);
    for (const [district, share] of shares(weights)) add(tallies, district, pool, share, weights.size > 1);
  }
  if (divided.sort().join() !== NJ_DIVIDED_CITIES.join()) fail(`NJ_DIVIDED_CITIES:${divided.join()}`);
  return (["lower", "upper"] as const).map((chamber) => ({ stateCode: "NJ", chamber, basis: "official_precinct_district_table", expectedDistricts: 40, sourceIds: ["district-presidential-2024-nj-president", "district-presidential-2024-nj-municipalities"], linesNote: null, tallies, excluded }));
}

// ---------------------------------------------------------------- California

/** The most a district's total may exceed its printed county parts where one is withheld. */
const MAX_WITHHELD_VOTES = 20;

/**
 * One chamber from the Supplement to the Statement of Vote: a heading per
 * district, its county parts, a totals row and a row of percentages. The
 * district's total vote, write-ins included, is the denominator of those
 * percentages.
 */
export function parseCaliforniaDistricts(bytes: Buffer, sheetName: string, label: "State Assembly" | "State Senate"): Map<string, Tally> {
  const sheet = readWorkbookSheet(bytes, sheetName);
  const columns = [3, 4];
  if (!/Harris/.test(sheet.at(3, 1)) || !/Trump/.test(sheet.at(4, 1))) fail(`CA_HEADER:${label}`);
  const out = new Map<string, Tally>();
  let district: string | null = null, parts = [0, 0], totals: number[] | null = null, withheld = false;
  for (let row = 3; row <= sheet.maxRow; row++) {
    const heading = sheet.at(1, row);
    const starts = heading.match(new RegExp(`^${label} (\\d+)$`))?.[1];
    if (starts) { district = districtKey(starts); parts = [0, 0]; totals = null; withheld = false; continue; }
    if (heading === "District Totals") {
      if (!district) fail(`CA_TOTAL_WITHOUT_DISTRICT:${label}:${row}`);
      totals = columns.map((column) => count(sheet.at(column, row), `CA:${district}`));
      // A withheld county part is still in the district's total, so the parts fall short by its few votes.
      if (totals.some((value, index) => value < parts[index]! || value - parts[index]! > (withheld ? MAX_WITHHELD_VOTES : 0))) fail(`CA_COUNTY_SUM:${label}:${district}`);
      continue;
    }
    if (sheet.at(2, row) === "Percent") {
      const share = Number(sheet.at(3, row));
      if (!district || !totals || !(share > 0 && share < 1) || out.has(district)) fail(`CA_PERCENT:${label}:${district}`);
      const total = Math.round(totals![0]! / share);
      out.set(district!, { harris: totals![0]!, trump: totals![1]!, total, allocated: 0 });
      district = null;
      continue;
    }
    if (!district || sheet.at(2, row) === "") continue;
    // Dashes mark a county part too small to publish.
    if (sheet.at(3, row) === "-") withheld = true;
    else parts = columns.map((column, index) => parts[index]! + count(sheet.at(column, row), `CA:${district}:${sheet.at(2, row)}`));
  }
  return out;
}

function california(context: Context): ChamberInput[] {
  return ([["lower", "district-presidential-2024-ca-assembly", "SSOV Statewide Office AD Export", "State Assembly", 80], ["upper", "district-presidential-2024-ca-senate", "SSOV Statewide Office SD Export", "State Senate", 40]] as const).map(([chamber, id, sheetName, label, expectedDistricts]) => ({
    stateCode: "CA", chamber, basis: "official_by_district", expectedDistricts, sourceIds: [id], linesNote: null, tallies: parseCaliforniaDistricts(bytesOf(context, id), sheetName, label),
  }));
}

// ---------------------------------------------------------------- Washington

/** The President rows of the Secretary of State's results by legislative district, one per district, county and candidate. */
function washington(context: Context): ChamberInput[] {
  const id = "district-presidential-2024-wa-by-district";
  const sheet = readWorkbookSheet(bytesOf(context, id), "RAW");
  const header = ["RaceName", "SeqNo", "Candidate", "BallotOrder", "DistrictNumber", "DistrictName", "County", "Votes"];
  if (header.some((name, index) => sheet.at(index + 1, 1) !== name)) fail("WA_HEADER");
  const tallies = new Map<string, Tally>(), seen = new Set<string>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    if (sheet.at(1, row) !== "President/Vice President") continue;
    const candidate = sheet.at(3, row), district = districtKey(sheet.at(5, row)), key = `${district}|${sheet.at(7, row)}|${candidate}`;
    if (seen.has(key)) fail(`WA_ROW_DUPLICATE:${key}`);
    seen.add(key);
    const votes = count(sheet.at(8, row), `WA:${key}`);
    add(tallies, district, { harris: /\bHarris\b/.test(candidate) ? votes : 0, trump: /\bTrump\b/.test(candidate) ? votes : 0, total: votes }, 1, false);
  }
  return (["lower", "upper"] as const).map((chamber) => ({ stateCode: "WA", chamber, basis: "official_by_district", expectedDistricts: 49, sourceIds: [id], linesNote: null, tallies }));
}

// ---------------------------------------------------------------- Maryland

/**
 * The State Board's breakdown by legislative district: one row per candidate,
 * one column per delegate district. A senate district is the sum of its
 * delegate districts; a number with letters after it has an all-zero column of
 * its own.
 */
function maryland(context: Context): ChamberInput[] {
  const id = "district-presidential-2024-md-breakdown";
  const rows = readRecords(textOf(context, id)).filter((row) => row["Office Name"] === "President - Vice Pres");
  if (rows.length === 0 || rows.some((row) => row.County !== "00")) fail("MD_ROWS");
  const lower = new Map<string, Tally>(), upper = new Map<string, Tally>();
  for (const row of rows) {
    const candidate = row["Candidate Name"]!, harris = /\bKamala\b.*\bHarris\b/.test(candidate), trump = /\bDonald\b.*\bTrump\b/.test(candidate);
    for (const [column, value] of Object.entries(row)) {
      const district = column.match(/^Legislative District (\d+[A-C]?)\s*$/)?.[1];
      if (!district) continue;
      const votes = count(value, `MD:${district}:${candidate}`);
      if (votes === 0) continue;
      const cast = { harris: harris ? votes : 0, trump: trump ? votes : 0, total: votes };
      add(lower, districtKey(district), cast, 1, false);
      add(upper, districtKey(district.replace(/[A-C]$/, "")), cast, 1, false);
    }
  }
  return ([["lower", lower, 71], ["upper", upper, 47]] as const).map(([chamber, tallies, expectedDistricts]) => ({ stateCode: "MD", chamber, basis: "official_by_district", expectedDistricts, sourceIds: [id], linesNote: null, tallies }));
}

// ---------------------------------------------------------------- Pennsylvania

/**
 * The Department of State's precinct returns name each precinct's senate
 * district whether or not the seat was on the ballot, so all fifty districts
 * come from the one file. The file lists the four named candidates and no
 * write-ins.
 */
function pennsylvania(context: Context): ChamberInput[] {
  const id = "district-presidential-2024-pa-precinct-returns";
  const tallies = new Map<string, Tally>(), seen = new Set<string>();
  for (const row of readRecords(textOf(context, id))) {
    const key = `${row.county_code}|${row.precinct_code}`;
    if (seen.has(key)) fail(`PA_PRECINCT_DUPLICATE:${key}`);
    seen.add(key);
    const [harris, trump, stein, oliver] = [row.harris, row.trump, row.stein, row.oliver].map((value) => count(value, `PA:${key}`));
    add(tallies, districtKey(row.senate_district!), { harris: harris!, trump: trump!, total: harris! + trump! + stein! + oliver! }, 1, false);
  }
  return [{ stateCode: "PA", chamber: "upper", basis: "official_precinct_district_table", expectedDistricts: 50, sourceIds: [id], linesNote: null, tallies }];
}

// ---------------------------------------------------------------- Texas

/**
 * The President page of the Legislative Council's election analysis by senate
 * district: a count and a share for each of Harris, Oliver, Stein, Trump and
 * write-ins, with the statewide row first.
 */
export function parseTexasPresident(text: string): Map<string, Tally> {
  const lines = text.split(/\r?\n/);
  const header = lines.findIndex((line) => /^District\s+Harris-D\s+Oliver-L\s+Stein-G\s+Trump-R\s+Write-In-W\b/.test(line));
  if (header < 0) fail("TX_HEADER");
  const tallies = new Map<string, Tally>();
  let state: Tally | null = null;
  for (const line of lines.slice(header + 1)) {
    if (/For technical reasons/.test(line)) break;
    const cells = line.trim().split(/\s+/);
    if (!/^(STATE|\d+)$/.test(cells[0]!)) continue;
    const [harris, oliver, stein, trump, writeIn] = [1, 3, 5, 7, 9].map((column) => count(cells[column], `TX:${cells[0]}`));
    const tally = { harris: harris!, trump: trump!, total: harris! + oliver! + stein! + trump! + writeIn!, allocated: 0 };
    if (cells[0] === "STATE") state = tally;
    else if (tallies.has(districtKey(cells[0]!))) fail(`TX_DISTRICT_DUPLICATE:${cells[0]}`);
    else tallies.set(districtKey(cells[0]!), tally);
  }
  const sum = (key: "harris" | "trump" | "total"): number => [...tallies.values()].reduce((total, tally) => total + tally[key], 0);
  if (!state || (["harris", "trump", "total"] as const).some((key) => sum(key) !== state![key])) fail("TX_STATE_SUM");
  return tallies;
}

function texas(context: Context): ChamberInput[] {
  const report = "district-presidential-2024-tx-senate-report";
  return [{ stateCode: "TX", chamber: "upper", basis: "official_by_district", expectedDistricts: 31, sourceIds: [report], linesNote: null, tallies: parseTexasPresident(bytesOf(context, `${report}-text`).toString("utf8")) }];
}

// ---------------------------------------------------------------- Colorado

/**
 * A Colorado precinct number carries its districts: by statute its second and
 * third digits are the senate district and its fourth and fifth the house
 * district. Every legislative row in the precinct file is checked against them.
 */
function colorado(context: Context): ChamberInput[] {
  const id = "district-presidential-2024-co-precinct-numbering";
  const statute = textOf(context, id).replace(/\s+/g, " ");
  if (!/The second and third digits of the precinct number shall consist of the number of the state senatorial district/.test(statute)) fail("CO_STATUTE");
  const records = medslRecords(context, "CO");
  const code = (precinct: string, from: number): string => /^\d{10}$/.test(precinct) ? districtKey(precinct.slice(from, from + 2)) : fail(`CO_PRECINCT:${precinct}`);
  for (const row of records) {
    const from = row.office === "STATE SENATE" ? 1 : row.office === "STATE HOUSE" ? 3 : null;
    if (from !== null && code(row.precinct!, from) !== districtKey(row.district!)) fail(`CO_DISTRICT_CODE:${row.precinct}:${row.office}:${row.district}`);
  }
  const tallies = allocate(medslUnits(records), (unit) => new Map([[code(unit.precinct, 1), 1]]), () => new Map());
  return [{ stateCode: "CO", chamber: "upper", basis: "official_precinct_district_table", expectedDistricts: 35, sourceIds: [id, "medsl-2024-house-state-co"], linesNote: null, tallies }];
}

// ---------------------------------------------------------------- Hawaii

/** Each precinct's senate district, from the table on the Office of Elections' page. */
export function parseHawaiiPrecincts(page: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const [row] of page.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) => cell[1]!.replace(/<[^>]+>/g, "").trim());
    // County, representative district, precinct, U.S. representative, senate, representative, council.
    if (cells.length !== 7 || !/^\d\d$/.test(cells[1]!) || !/^\d\d$/.test(cells[2]!)) continue;
    const precinct = `${cells[1]}-${cells[2]}`;
    if (out.has(precinct)) fail(`HI_PRECINCT_DUPLICATE:${precinct}`);
    out.set(precinct, districtKey(cells[4]!));
  }
  return out;
}

/**
 * Hawaii's certified precinct results joined to the precinct table. The table
 * predates the 2024 election, so every senate race on a 2024 precinct's ballot
 * is checked against the district it gives that precinct.
 */
function hawaii(context: Context): ChamberInput[] {
  const results = "district-presidential-2024-hi-precinct-results", table = "district-presidential-2024-hi-precinct-districts";
  const districts = parseHawaiiPrecincts(textOf(context, table));
  const units: Unit[] = [];
  for (const row of readRecords(textOf(context, results))) {
    const votes = { harris: count(row.harris, "HI"), trump: count(row.trump, "HI"), total: count(row.total, "HI") };
    // The overseas and presidential-only lines hold no votes; allocate() passes over them.
    units.push({ county: "", precinct: row.precinct!, votes });
    if (row.senate_race_district && districts.get(row.precinct!) !== districtKey(row.senate_race_district)) fail(`HI_SENATE_CHECK:${row.precinct}`);
  }
  const tallies = allocate(units, (unit) => new Map([[districts.get(unit.precinct) ?? fail(`HI_PRECINCT_UNMATCHED:${unit.precinct}`), 1]]), () => new Map());
  return [{ stateCode: "HI", chamber: "upper", basis: "official_precinct_district_table", expectedDistricts: 25, sourceIds: [results, table], linesNote: null, tallies }];
}

// ---------------------------------------------------------------- Delaware

/**
 * Delaware's report by election district joined to the Department of Elections'
 * district structure. A few lines in the report belong to a representative
 * district but to no senate district; each is shared among that representative
 * district's senate districts by registrants.
 */
function delaware(context: Context): ChamberInput[] {
  const results = "district-presidential-2024-de-results", structure = "district-presidential-2024-de-structure", registration = "district-presidential-2024-de-registration";
  const sheet = readWorkbookSheet(bytesOf(context, structure), "Sheet1");
  if (sheet.at(2, 1) !== "Election District" || sheet.at(4, 1) !== "Sen District") fail("DE_STRUCTURE_HEADER");
  const districts = new Map<string, string>();
  for (let row = 2; row <= sheet.maxRow; row++) if (sheet.at(4, row) !== "") districts.set(sheet.at(2, row), districtKey(sheet.at(4, row)));
  const representative = new Map<string, Map<string, number>>();
  for (const row of readRecords(textOf(context, registration))) {
    const house = row.RepresentativeDistrict ?? row.RespresentativeDistrict ?? fail("DE_REGISTRATION_HEADER");
    const election = `${house.replace(/^RD/, "")}-${row.ElectionDistrict!.replace(/^ED/, "")}`, senate = districtKey(row.SenateDistrict!.replace(/^SS/, ""));
    if (districts.get(election) !== senate) fail(`DE_STRUCTURE_DISAGREES:${election}`);
    addWeight(representative, house.replace(/^RD/, ""), senate, count(row.DEMOCRATIC, election) + count(row.OTHERS, election) + count(row.REPUBLICAN, election));
  }
  const units = readRecords(textOf(context, results)).map((row): Unit => ({ county: row.election_district!.slice(0, 2), precinct: row.election_district!, votes: { harris: count(row.harris, "DE"), trump: count(row.trump, "DE"), total: count(row.total, "DE") } }));
  const tallies = allocate(units, (unit) => { const senate = districts.get(unit.precinct); return senate ? new Map([[senate, 1]]) : null; }, (house) => representative.get(house) ?? fail(`DE_REPRESENTATIVE_UNMATCHED:${house}`));
  return [{ stateCode: "DE", chamber: "upper", basis: "official_precinct_district_table", expectedDistricts: 21, sourceIds: [results, structure, registration], linesNote: null, tallies }];
}

// ---------------------------------------------------------------- District of Columbia

/** The Board of Elections' certified results name each precinct's ward. The chair and the at-large members are elected by the whole District. */
function districtOfColumbia(context: Context): ChamberInput[] {
  const id = "dc-2024-general-certified-results-csv", precincts = new Map<string, Unit & { ward: string }>();
  for (const row of readRecords(bytesOf(context, id).toString("utf8"))) {
    if (!row.ContestName!.startsWith("ELECTORS OF PRESIDENT") || NOT_A_VOTE.test(row.Candidate!.trim())) continue;
    const { votes } = precincts.get(row.PrecinctNumber!) ?? precincts.set(row.PrecinctNumber!, { county: "", precinct: row.PrecinctNumber!, ward: `ward ${row.WardNumber}`, votes: { harris: 0, trump: 0, total: 0 } }).get(row.PrecinctNumber!)!;
    const cast = count(row.Votes, row.PrecinctNumber!);
    votes.total += cast;
    if (row.Candidate!.includes("Harris")) votes.harris += cast; else if (row.Candidate!.includes("Trump")) votes.trump += cast;
  }
  const tallies = allocate([...precincts.values()], (unit) => new Map([[precincts.get(unit.precinct)!.ward, 1]]), () => new Map());
  return [{ stateCode: "DC", chamber: "unicameral", basis: "official_precinct_district_table", expectedDistricts: 10, sourceIds: [id], linesNote: null, tallies, statewide: ["at large", "chairman"] }];
}

// ---------------------------------------------------------------- shared checks

const STATES: readonly ((context: Context) => ChamberInput[])[] = [virginia, newJersey, california, washington, maryland, pennsylvania, texas, colorado, hawaii, delaware, districtOfColumbia];

const percent = (share: number): string => `${(share * 100).toFixed(1)}%`;

export function checkOfficialDistrictPresidential(root = process.cwd(), lock: SourceLock = readSourceLock(root)): { rows: OfficialDistrictPresidentialRow[]; chambers: OfficialDistrictPresidentialChamber[] } {
  const context: Context = { root, lock };
  const clerk = new Map(readStatewidePresidential2024Pinned(root, lock).rows.map((row) => [row.stateCode, row]));
  const roster = readStateLegislativeRoster(root, lock).rows;
  const rows: OfficialDistrictPresidentialRow[] = [], chambers: OfficialDistrictPresidentialChamber[] = [];
  const seen = new Set<string>();
  for (const input of STATES.flatMap((parse) => parse(context))) {
    const name = `${input.stateCode}:${input.chamber}`;
    if (seen.has(name)) fail(`CHAMBER_DUPLICATE:${name}`);
    seen.add(name);

    const official = clerk.get(input.stateCode) ?? fail(`CLERK_MISSING:${input.stateCode}`);
    const whole = [...input.tallies.values()].reduce((sum, tally) => ({ harris: sum.harris + tally.harris, trump: sum.trump + tally.trump, total: sum.total + tally.total, allocated: sum.allocated + tally.allocated }), { harris: 0, trump: 0, total: 0, allocated: 0 });
    const harrisMinusClerk = Math.round(whole.harris) - official.democraticVotes, trumpMinusClerk = Math.round(whole.trump) - official.republicanVotes;
    const clerkGapShare = Math.max(Math.abs(harrisMinusClerk) / official.democraticVotes, Math.abs(trumpMinusClerk) / official.republicanVotes);
    if (clerkGapShare > CLERK_TOLERANCE) fail(`CLERK_MISMATCH:${name}:${harrisMinusClerk}:${trumpMinusClerk}`);
    if (input.tallies.size > input.expectedDistricts) fail(`DISTRICT_COUNT:${name}:${input.tallies.size}`);

    const excluded = new Map(input.excluded ?? []);
    const published: OfficialDistrictPresidentialRow[] = [];
    const everyone = (input.statewide ?? []).map((district): [string, Tally] => [district, whole]);
    for (const [district, tally] of [...input.tallies, ...everyone].sort(([left], [right]) => left.localeCompare(right, "en", { numeric: true }))) {
      const splitShare = tally.total > 0 ? tally.allocated / tally.total : 0;
      if (!excluded.has(district) && splitShare > MAX_SPLIT_SHARE) excluded.set(district, `${percent(splitShare)} of its vote had to be allocated from precincts or lines that are not wholly in it`);
      if (excluded.has(district)) continue;
      const harrisVotes = Math.round(tally.harris), trumpVotes = Math.round(tally.trump), totalVotes = Math.round(tally.total);
      if (totalVotes <= 0 || harrisVotes + trumpVotes > totalVotes + 1) fail(`VOTES_INVALID:${name}:${district}`);
      published.push({ stateCode: input.stateCode, chamber: input.chamber, districtKey: district, harrisVotes, trumpVotes, totalVotes, basis: input.basis, splitShare: Math.round(splitShare * 10_000) / 10_000, sourceIds: input.sourceIds, linesNote: input.linesNote });
    }
    if (published.length + excluded.size !== input.expectedDistricts) fail(`DISTRICTS_UNACCOUNTED:${name}:${published.length}+${excluded.size}/${input.expectedDistricts}`);
    const present = new Set(published.map((row) => row.districtKey));
    for (const seat of roster) if (seat.stateCode === input.stateCode && seat.chamber === input.chamber && !present.has(seat.districtKey) && !excluded.has(seat.districtKey)) fail(`ROSTER_DISTRICT_MISSING:${name}:${seat.districtKey}`);

    rows.push(...published);
    chambers.push({ stateCode: input.stateCode, chamber: input.chamber, basis: input.basis, expectedDistricts: input.expectedDistricts, districts: published.length, excluded: [...excluded].map(([district, reason]) => ({ districtKey: district, reason })), harrisMinusClerk, trumpMinusClerk, clerkGapShare, splitShare: whole.allocated / whole.total });
  }
  return { rows, chambers };
}

export const parseOfficialDistrictPresidential = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): OfficialDistrictPresidentialRow[] => checkOfficialDistrictPresidential(root, lock).rows;
