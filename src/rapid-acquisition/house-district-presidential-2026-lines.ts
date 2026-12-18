import { parseDelimited } from "./intake/table";
import { readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { hash } from "./shared";
import { readStatewidePresidential2024Pinned, STATEWIDE_PRESIDENTIAL_2024 } from "./statewide-presidential-2024";

/**
 * The 2024 presidential vote in each US House district on the lines used in
 * the November 2026 general election, from The Downballot's calculations.
 *
 * Nine states elected their 2026 delegations on new lines. Missouri's August
 * primary used a map drawn in 2025, but its general election went back to the
 * 2022 map, so its districts are unchanged here.
 *
 * Two checks run on every build. In each redrawn state The Downballot's own
 * workbook splits every district by county; the county parts must add up to
 * the district. In every redrawn state the districts must add up to the House
 * Clerk's official statewide vote for the two candidates.
 */
export interface HouseDistrictPresidentialRow {
  readonly districtLabel: string;
  readonly stateCode: string;
  readonly harrisVotes: number;
  readonly trumpVotes: number;
  readonly totalVotes: number;
  /** Harris minus Trump as a share of the total, in points; recomputed from the votes. */
  readonly democraticMarginPercentagePoints: number;
  /** The same figure on the lines the 119th Congress was elected on. */
  readonly previousMarginPercentagePoints: number;
  readonly linesChanged: boolean;
  readonly sourceIds: readonly string[];
  readonly rowSha256: string;
}

export interface RedrawnState {
  readonly stateCode: string;
  readonly districts: number;
  readonly changedDistricts: number;
  readonly countySourceId: string;
  readonly counties: number;
  readonly countyParts: number;
  /** District sum minus the Clerk's statewide count. */
  readonly harrisMinusClerk: number;
  readonly trumpMinusClerk: number;
}

export interface HouseDistrictPresidential2026Lines {
  readonly schema: "house-district-presidential-2026-lines-v1";
  readonly version: 1;
  readonly sourceIds: readonly string[];
  readonly methodology: Readonly<{
    lines: "november_2026_general_election";
    marginDefinition: "harris_minus_trump_share_of_total_vote_recomputed_from_district_votes";
    linesChangedDefinition: "district_vote_differs_from_the_119th_congress_sheet";
    missouri: "unchanged_general_election_used_the_2022_map";
  }>;
  readonly redrawnStates: readonly RedrawnState[];
  readonly rows: readonly HouseDistrictPresidentialRow[];
  readonly summary: Readonly<{ districts: 435; redrawnStates: 9; changedDistricts: number; harrisDistricts: number; trumpDistricts: number; medianMarginPercentagePoints: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

/** States whose November 2026 House lines differ from the 119th Congress's. */
export const REDRAWN_2026 = ["AL", "CA", "FL", "LA", "NC", "OH", "TN", "TX", "UT"] as const;
export const DISTRICT_SOURCE_ID = "downballot-presidential-2024-by-cd-2026-lines-csv";
const PREVIOUS_SOURCE_ID = "downballot-presidential-cd-2024-csv";
export const countySourceId = (stateCode: string): string => `downballot-${stateCode.toLowerCase()}-presidential-2024-by-2026-cd-by-county-csv`;

const PACKAGE_DOMAIN = "dsa-seats:house-district-presidential-2026-lines:v1";
export const HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES = {
  id: "house-district-presidential-2026-lines-v1",
  path: "data/metadata/house-district-presidential-2026-lines-v1.json",
  url: "urn:dsa-seats:house-district-presidential-2026-lines:v1",
  parentIds: [DISTRICT_SOURCE_ID, PREVIOUS_SOURCE_ID, STATEWIDE_PRESIDENTIAL_2024.id, ...REDRAWN_2026.map(countySourceId)],
} as const;

const fail = (code: string): never => { throw new Error(`HOUSE_DISTRICT_PRESIDENTIAL_${code}`); };
const two = (value: number): number => Math.round(value * 100) / 100;
type Votes = Readonly<{ harris: number; trump: number; total: number }>;
/** The county tabs are display values: thousands separators, and stray spaces in some states. */
const count = (value: string | undefined, where: string): number => {
  const text = (value ?? "").replace(/[\s,]/g, "");
  return /^\d+$/.test(text) ? Number(text) : fail(`COUNT_INVALID:${where}`);
};
const margin = (votes: Votes): number => two(((votes.harris - votes.trump) / votes.total) * 100);
/** County parts are rounded one by one, so a district may miss its parts' sum by a vote or two. */
const ROUNDING_VOTES = 2;
/** The largest accepted gap to the Clerk's statewide count, as a share of the state's vote. */
const STATEWIDE_TOLERANCE = 0.0001;

/** Reads a national sheet by its header, so an inserted column cannot shift the fields. */
export function parseDistrictSheet(text: string): Map<string, Votes> {
  const rows = parseDelimited(text);
  const header = rows.findIndex((row) => row[0] === "District" && row.includes("2024"));
  if (header < 0) fail("HEADER_MISSING");
  const start = rows[header]!.indexOf("2024"), names = rows[header + 1]!;
  for (const [offset, name] of ["Harris", "Trump", "Total", "Harris %", "Trump %", "Margin"].entries()) if (names[start + offset] !== name) fail(`COLUMN_MISSING:${name}`);
  const out = new Map<string, Votes>();
  for (const row of rows.slice(header + 2)) {
    const label = row[0]!;
    if (!/^[A-Z]{2}-(?:AL|\d{2})$/.test(label)) continue;
    if (out.has(label)) fail(`DISTRICT_DUPLICATE:${label}`);
    const votes = { harris: count(row[start], label), trump: count(row[start + 1], label), total: count(row[start + 2], label) };
    const printed = Number((row[start + 5] ?? "").replace("%", ""));
    if (votes.total <= 0 || votes.harris + votes.trump > votes.total || Math.abs(margin(votes) - printed) > 0.011) fail(`MARGIN_MISMATCH:${label}`);
    out.set(label, votes);
  }
  if (out.size !== 435) fail(`DISTRICT_COUNT:${out.size}`);
  return out;
}

/** One state's county-by-district tab: a district number on its first county row, then a total row per district. */
export function parseCountySheet(stateCode: string, text: string): Map<string, { parts: { county: string; votes: Votes }[]; total: Votes }> {
  const rows = parseDelimited(text);
  if (!["County", "Parish"].includes(rows[1]?.[1] ?? "") || rows[1]?.[2] !== "Harris" || rows[1]?.[3] !== "Trump" || rows[1]?.[4] !== "Total") fail(`COUNTY_HEADER_INVALID:${stateCode}`);
  const out = new Map<string, { parts: { county: string; votes: Votes }[]; total: Votes }>();
  let parts: { county: string; votes: Votes }[] = [];
  for (const row of rows.slice(2)) {
    const first = row[0]!.trim(), votes = { harris: count(row[2], `${stateCode}:${first}:${row[1]}`), trump: count(row[3], `${stateCode}:${first}:${row[1]}`), total: count(row[4], `${stateCode}:${first}:${row[1]}`) };
    if (first === "Grand Total") continue;
    const total = first.match(/^(\d+) Total$/);
    if (!total) { parts.push({ county: row[1]!.trim(), votes }); continue; }
    const label = `${stateCode}-${total[1]!.padStart(2, "0")}`;
    if (out.has(label) || parts.length === 0) fail(`COUNTY_DISTRICT_INVALID:${label}`);
    out.set(label, { parts, total: votes });
    parts = [];
  }
  if (parts.length) fail(`COUNTY_PARTS_UNCLOSED:${stateCode}`);
  return out;
}

const sum = (values: readonly Votes[]): Votes => values.reduce((left, right) => ({ harris: left.harris + right.harris, trump: left.trump + right.trump, total: left.total + right.total }), { harris: 0, trump: 0, total: 0 });
const keys = ["harris", "trump", "total"] as const;

export function buildHouseDistrictPresidential2026Lines(root = process.cwd(), lock: SourceLock = readSourceLock(root)): HouseDistrictPresidential2026Lines {
  const text = (id: string): string => readRetainedSource(lock, id, root).bytes.toString("utf8");
  const current = parseDistrictSheet(text(DISTRICT_SOURCE_ID)), previous = parseDistrictSheet(text(PREVIOUS_SOURCE_ID));
  const clerk = new Map(readStatewidePresidential2024Pinned(root, lock).rows.map((row) => [row.stateCode, row]));
  const changed = (label: string): boolean => keys.some((key) => current.get(label)![key] !== (previous.get(label) ?? fail(`DISTRICT_UNMATCHED:${label}`))[key]);
  const changedStates = [...new Set([...current.keys()].filter(changed).map((label) => label.slice(0, 2)))].sort();
  if (changedStates.join() !== REDRAWN_2026.join()) fail(`REDRAWN_STATES:${changedStates.join()}`);

  const redrawnStates = REDRAWN_2026.map((stateCode): RedrawnState => {
    const districts = [...current].filter(([label]) => label.startsWith(`${stateCode}-`));
    const counties = parseCountySheet(stateCode, text(countySourceId(stateCode)));
    if (counties.size !== districts.length) fail(`COUNTY_DISTRICT_COUNT:${stateCode}`);
    for (const [label, votes] of districts) {
      const detail = counties.get(label) ?? fail(`COUNTY_DISTRICT_MISSING:${label}`), parts = sum(detail.parts.map((part) => part.votes));
      for (const key of keys) if (detail.total[key] !== votes[key] || Math.abs(parts[key] - votes[key]) > ROUNDING_VOTES) fail(`COUNTY_SUM_MISMATCH:${label}:${key}`);
    }
    const state = sum(districts.map(([, votes]) => votes)), official = clerk.get(stateCode) ?? fail(`CLERK_MISSING:${stateCode}`);
    const harrisMinusClerk = state.harris - official.democraticVotes, trumpMinusClerk = state.trump - official.republicanVotes;
    if (Math.max(Math.abs(harrisMinusClerk), Math.abs(trumpMinusClerk)) / official.totalVotes > STATEWIDE_TOLERANCE) fail(`CLERK_MISMATCH:${stateCode}`);
    const parts = [...counties.values()].flatMap((detail) => detail.parts.map((part) => part.county.replace(/ \(pt\.\)$/, "")));
    return { stateCode, districts: districts.length, changedDistricts: districts.filter(([label]) => changed(label)).length, countySourceId: countySourceId(stateCode), counties: new Set(parts).size, countyParts: parts.length, harrisMinusClerk, trumpMinusClerk };
  });

  const redrawn = new Set<string>(REDRAWN_2026);
  const rows = [...current].sort(([left], [right]) => left.localeCompare(right)).map(([districtLabel, votes]): HouseDistrictPresidentialRow => {
    const stateCode = districtLabel.slice(0, 2);
    const unsigned = { districtLabel, stateCode, harrisVotes: votes.harris, trumpVotes: votes.trump, totalVotes: votes.total, democraticMarginPercentagePoints: margin(votes), previousMarginPercentagePoints: margin(previous.get(districtLabel)!), linesChanged: changed(districtLabel), sourceIds: redrawn.has(stateCode) ? [DISTRICT_SOURCE_ID, countySourceId(stateCode)] : [DISTRICT_SOURCE_ID] };
    return { ...unsigned, rowSha256: hash(`${PACKAGE_DOMAIN}:row`, unsigned) };
  });
  const margins = rows.map((row) => row.democraticMarginPercentagePoints).sort((left, right) => left - right);
  const unsigned = {
    schema: "house-district-presidential-2026-lines-v1" as const,
    version: 1 as const,
    sourceIds: HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES.parentIds,
    methodology: {
      lines: "november_2026_general_election" as const,
      marginDefinition: "harris_minus_trump_share_of_total_vote_recomputed_from_district_votes" as const,
      linesChangedDefinition: "district_vote_differs_from_the_119th_congress_sheet" as const,
      missouri: "unchanged_general_election_used_the_2022_map" as const,
    },
    redrawnStates,
    rows,
    summary: {
      districts: 435 as const,
      redrawnStates: 9 as const,
      changedDistricts: rows.filter((row) => row.linesChanged).length,
      harrisDistricts: rows.filter((row) => row.harrisVotes > row.trumpVotes).length,
      trumpDistricts: rows.filter((row) => row.trumpVotes > row.harrisVotes).length,
      medianMarginPercentagePoints: margins[217]!,
    },
    rowSetSha256: hash(`${PACKAGE_DOMAIN}:rows`, rows),
  };
  return { ...unsigned, packageSha256: hash(PACKAGE_DOMAIN, unsigned) };
}

export const readHouseDistrictPresidential2026Lines = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): HouseDistrictPresidential2026Lines =>
  readPinnedPackage<HouseDistrictPresidential2026Lines>(lock, HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES.id, PACKAGE_DOMAIN, root).value;
