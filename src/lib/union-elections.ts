import { readUnionElections, type UnionElection } from "@/rapid-acquisition/union-elections";
import { readDistrictAreas, TOWN_STATES, type Area } from "@/rapid-acquisition/district-areas";

import { coversState, placesOf } from "./district-areas";
import type { SeatFacts } from "./seat-facts";

/**
 * Union elections placed in the cities and towns the districts are counted by.
 *
 * The Labor Board's reports name the city of the workplace and nothing closer,
 * so an election belongs to a district only when the whole city does. In a
 * city that several districts share, only the city's own count can be given.
 */
export interface PlacedElection extends UnionElection { readonly place: Area | null; readonly family: string }
export const NO_FAMILY = "Independent or other union";
/** The national union behind each local's name, tried in this order. */
const FAMILIES: readonly (readonly [name: string, pattern: RegExp])[] = [
  ["Workers United (SEIU)", /workers united|regional joint board/],
  ["AFSCME", /afscme|state,? (?:county|cnty)|1199 ?(?:c|j|nm)\b|hospital and health ?care employees|union of american physicians/],
  ["Nurses’ unions", /nurses|\bnnoc\b|\bcna\b|enfermer/],
  ["UE", /united electrical,? radio|\bue\b/],
  ["SEIU", /service employees|\bs\.?e\.?i\.?u\b|1199|committee of interns|doctors council|united healthcare workers|32bj/],
  ["Teamsters", /teamster|\bibt\b|general drivers|\bgcc\b/],
  ["UFCW", /food (?:& |and )?commercial|\bufcw\b|\brwdsu\b|retail,? whole/],
  ["IBEW", /brotherhood of electrical|\bibew\b|electrical workers/],
  ["Machinists", /machinist|\biam(?:aw)?\b/],
  ["UAW", /united auto|auto workers|\bu\.?a\.?w\b/],
  ["CWA", /communications? workers|\bcwa\b|news ?guild|\bnabet\b|media guild/],
  ["Steelworkers", /steel,? (?:paper|workers)|steelworkers|\busw\b/],
  ["Operating Engineers", /operating engineers|\biuoe\b/],
  ["UNITE HERE", /unite[ -]?here|hotel and gaming trades|culinary/],
  ["OPEIU", /office (?:&|and) professional|\bopeiu\b/],
  ["AFT", /federation of teachers|\baft\b/],
  ["National Education Association", /education association|\bnea\b/],
  ["National Union of Healthcare Workers", /national union of health|\bnuhw\b/],
  ["Transit Workers (ATU, TWU)", /amalgamated transit|\batu\b|transport workers|\btwu\b/],
  ["Stage and screen unions", /theatrical|\biatse\b|screen actors|\bsag\b|actors.? equity|musicians|musical artists|variety artists|writers guild|directors guild|animation guild/],
  ["Plumbers and Pipefitters", /plumb|pipe ?fit|sprinkler fitters|united association of/],
  ["Sheet Metal and Rail (SMART)", /sheet metal|\bsmart\b/],
  ["Laborers", /laborer'?s|\bliuna\b/],
  ["Carpenters", /carpenters/],
  ["Ironworkers", /iron ?workers|ornamental/],
  ["Painters", /painters/],
  ["Boilermakers", /boilermakers/],
  ["Bakery Workers", /bakery|\bbctgm\b/],
  ["Longshore unions", /longshore|\bilwu\b|\bila\b/],
  ["Utility Workers", /utility workers|\buwua\b/],
  ["Mine Workers", /mine workers|\bumwa\b/],
  ["Air traffic controllers", /air traffic control/],
  ["Industrial Workers of the World", /industrial workers of the world|\biww\b/],
  ["Security officers’ unions", /security|police|guard|protective|\bleos\b|\bspfpa\b|patrol|special (?:and|&) superior/],
];
export const UNION_FAMILIES: readonly string[] = [...FAMILIES.map(([name]) => name).sort((left, right) => left.localeCompare(right)), NO_FAMILY];
export const unionFamily = (union: string): string => { const name = union.toLowerCase().replace(/[’]/g, "'"); return FAMILIES.find(([, pattern]) => pattern.test(name))?.[0] ?? NO_FAMILY; };

const plain = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’'.]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\bsaint\b/, "st").replace(/^mount /, "mt ").replace(/^fort /, "ft ");
const KIND_WORDS = / (?:town city|urban county|charter township|metropolitan government|consolidated government|unified government|metro government|city and borough|municipality|city|town|township|village|borough|cdp)$/;
const baseName = (area: Area): string => plain(area.fullName.replace(/, .*$/, "").replace(/\([^)]*\)/, "")).replace(KIND_WORDS, "");
/** Names the Census writes differently, and neighborhoods with a post office of their own. A "C" code is a borough: "New York, NY" on a mailing address is Manhattan. */
const ALIASES: Readonly<Record<string, string>> = {
  "NY|bronx": "C36005", "NY|the bronx": "C36005", "NY|brooklyn": "C36047", "NY|manhattan": "C36061", "NY|new york": "C36061", "NY|staten island": "C36085",
  ...Object.fromEntries(["queens", "long island city", "flushing", "astoria", "jamaica", "queens village", "whitestone", "springfield gardens", "little neck", "ridgewood", "forest hills", "far rockaway", "elmhurst", "arverne", "corona", "maspeth", "woodside", "bayside", "college point", "ozone park", "st albans", "kew gardens", "rego park", "sunnyside", "glendale", "rockaway park", "rockaway beach", "east elmhurst", "jackson heights", "fresh meadows", "howard beach", "hollis", "rosedale", "richmond hill", "woodhaven", "middle village"].map((name) => [`NY|${name}`, "C36081"])),
  ...Object.fromEntries(["sylmar", "san pedro", "van nuys", "wilmington", "chatsworth", "north hollywood", "woodland hills", "reseda", "century city", "venice", "pacoima", "hollywood", "canoga park", "northridge", "sun valley", "encino", "sherman oaks", "panorama city", "tarzana", "harbor city", "granada hills", "mission hills", "studio city", "westwood"].map((name) => [`CA|${name}`, "los angeles"])), "CA|la jolla": "san diego", "CA|ventura": "san buenaventura", "CA|valencia": "santa clarita", "CA|city of industry": "industry", "CA|san ysidro": "san diego",
  ...Object.fromEntries(["brighton", "allston", "charlestown", "dorchester", "east boston", "jamaica plain", "roxbury", "south boston", "hyde park", "mattapan", "roslindale", "west roxbury"].map((name) => [`MA|${name}`, "boston"])), "MA|newtonville": "newton", "MA|waban": "newton", "MA|hyannis": "barnstable", "MA|north dartmouth": "dartmouth", "MA|west wareham": "wareham",
  "HI|honolulu": "urban honolulu", "ID|boise": "boise city", "KY|lexington": "lexington fayette", "TN|nashville": "nashville davidson", "MT|butte": "butte silver bow", "MT|anaconda": "anaconda deer lodge county", "GA|augusta": "augusta richmond county", "GA|macon": "macon bibb county", "GA|athens": "athens clarke county", "MO|o fallon": "ofallon", "IL|o fallon": "ofallon", "PA|king of prussia": "upper merion", "PA|warrendale": "marshall", "NJ|parsippany": "parsippany troy hills", "NJ|avenel": "woodbridge", "NJ|keasbey": "woodbridge", "NH|west lebanon": "lebanon", "CT|willimantic": "windham", "CT|niantic": "east lyme", "RI|wakefield": "south kingstown", "TX|kingwood": "houston", "NY|hicksville": "oyster bay", "NY|bethpage": "oyster bay", "NY|plainview": "oyster bay", "NY|hauppauge": "islip", "NY|bay shore": "islip", "NY|east islip": "islip", "NY|melville": "huntington", "NY|commack": "huntington", "NY|oceanside": "hempstead", "NY|wantagh": "hempstead", "NY|elmont": "hempstead", "NY|franklin square": "hempstead", "NY|levittown": "hempstead", "NY|ronkonkoma": "islip", "NY|west nyack": "clarkstown", "NY|nanuet": "clarkstown", "NY|pearl river": "orangetown", "NY|orangeburg": "orangetown", "NY|cortlandt manor": "cortlandt", "NY|latham": "colonie", "NY|holtsville": "brookhaven", "NY|yaphank": "brookhaven", "NY|medford": "brookhaven", "NY|upton": "brookhaven", "NY|centereach": "brookhaven", "NY|farmingville": "brookhaven", "NY|nesconset": "smithtown",
};
let names: ReadonlyMap<string, readonly Area[]> | undefined;
function placeNames(): ReadonlyMap<string, readonly Area[]> {
  if (names) return names;
  const out = new Map<string, Area[]>();
  for (const area of readDistrictAreas().areas.values()) if (area.kind !== "county") { const key = `${area.stateCode}|${baseName(area)}`; out.set(key, [...(out.get(key) ?? []), area]); }
  return (names = out);
}
/** The one city or town a report's city can mean, or null. A city comes before a town of the same name, and an unincorporated place comes last. */
export function placeFor(city: string, stateCode: string): Area | null {
  const key = plain(city.replace(/,.*$/, "").replace(/ *\([^)]*\)/, "").replace(/ (?:charter )?(?:township|twp\.?|town)$/i, "")), alias = ALIASES[`${stateCode}|${key}`];
  if (alias && /^C\d{5}$/.test(alias)) return readDistrictAreas().areas.get(alias) ?? null;
  const found = placeNames().get(`${stateCode}|${alias ?? key}`) ?? [];
  // "Hopewell Township" is not the borough of Hopewell inside it.
  const incorporated = (area: Area) => area.kind === "place" && !/ CDP\b/.test(area.fullName), town = (area: Area) => area.kind === "town";
  for (const wanted of /\btown(?:ship)?\b|\btwp\b/i.test(city) && TOWN_STATES.has(stateCode) ? [town] : [incorporated, town, () => true]) { const fits = found.filter(wanted); if (fits.length > 0) return fits.length === 1 ? fits[0]! : null; }
  return null;
}

let placed: readonly PlacedElection[] | undefined;
export function unionElections(): readonly PlacedElection[] {
  if (placed) return placed;
  const known = new Map<string, Area | null>();
  return (placed = readUnionElections().map((row) => {
    const key = `${row.city}|${row.stateCode}`;
    if (!known.has(key)) known.set(key, placeFor(row.city, row.stateCode));
    return { ...row, place: known.get(key)!, family: unionFamily(row.union) };
  }));
}
/** The reports list cases in the month they closed. */
export const unionElectionSpan = (): Readonly<{ from: string; to: string }> => { const rows = unionElections(); return { from: rows[0]!.closed, to: rows.at(-1)!.closed }; };

export interface UnionTally {
  readonly elections: number; readonly won: number;
  /** Workers who could vote where the union won. */
  readonly workers: number;
  readonly unions: readonly Readonly<{ family: string; won: number }>[];
  /** Workplaces that voted a union in, largest first. */
  readonly largest: readonly PlacedElection[];
}
export function tally(rows: readonly PlacedElection[], most = 5): UnionTally {
  const wins = rows.filter(({ won }) => won), unions = new Map<string, number>();
  for (const { family } of wins) unions.set(family, (unions.get(family) ?? 0) + 1);
  return {
    elections: rows.length, won: wins.length, workers: wins.reduce((sum, { eligible }) => sum + eligible, 0),
    unions: [...unions].map(([family, won]) => ({ family, won })).sort((left, right) => Number(left.family === NO_FAMILY) - Number(right.family === NO_FAMILY) || right.won - left.won || left.family.localeCompare(right.family)),
    largest: wins.filter(({ kind }) => kind !== "RD").sort((left, right) => right.eligible - left.eligible || right.closed.localeCompare(left.closed)).slice(0, most),
  };
}

let byPlace: Map<string, PlacedElection[]> | undefined;
function electionsIn(code: string): readonly PlacedElection[] | undefined {
  if (!byPlace) {
    byPlace = new Map();
    for (const row of unionElections()) if (row.place) { const rows = byPlace.get(row.place.code); if (rows) rows.push(row); else byPlace.set(row.place.code, [row]); }
  }
  return byPlace.get(code);
}

/** A place counts as wholly in a district when at most this percent of its people live outside. */
const SLIVER = 5;
export interface SharedPlace { readonly area: Area; /** Percent of the place's people who live in the district. */ readonly ofArea: number; readonly tally: UnionTally }
export interface DistrictUnions { readonly inside: UnionTally; readonly shared: readonly SharedPlace[]; readonly statewide: boolean }
export function unionsFor(seat: SeatFacts, most = 5): DistrictUnions | null {
  if (coversState(seat)) return { inside: tally(unionElections().filter(({ stateCode }) => stateCode === seat.stateCode), most), shared: [], statewide: true };
  const places = placesOf(seat);
  if (!places) return null;
  const inside: PlacedElection[] = [], shared: SharedPlace[] = [];
  for (const { area, ofArea, ofDistrict } of [...places.communities, ...places.counties]) {
    const rows = electionsIn(area.code);
    if (!rows) continue;
    if (ofArea >= 100 - SLIVER) inside.push(...rows);
    else if (ofArea >= 1 || ofDistrict >= 1) shared.push({ area, ofArea, tally: tally(rows, most) });
  }
  return { inside: tally(inside, most), shared, statewide: false };
}

export const OUTCOMES = { won: "Union won", lost: "Union lost" } as const;
export const UNION_SORTS = { newest: "Newest first", largest: "Most workers first" } as const;
export interface UnionQuery { readonly q: string; readonly state: string; readonly union: string; readonly outcome: "" | keyof typeof OUTCOMES; readonly sort: keyof typeof UNION_SORTS }
export function parseUnionQuery(params: Readonly<Record<string, string | string[] | undefined>>): UnionQuery {
  const text = (name: string): string => { const value = params[name]; return typeof value === "string" ? value.trim().slice(0, 80) : ""; };
  const state = text("state").toUpperCase(), outcome = text("outcome"), sort = text("sort");
  return { q: text("q"), state: unionStates().includes(state) ? state : "", union: UNION_FAMILIES.includes(text("union")) ? text("union") : "", outcome: outcome === "won" || outcome === "lost" ? outcome : "", sort: sort === "largest" ? sort : "newest" };
}
export function unionQuerySearch(query: Partial<UnionQuery>, page = 1): string {
  const out = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value && !(name === "sort" && value === "newest")) out.set(name, value);
  if (page > 1) out.set("page", String(page));
  return out.size ? `?${out}` : "";
}
let stateList: readonly string[] | undefined;
export const unionStates = (): readonly string[] => (stateList ??= [...new Set(unionElections().map(({ stateCode }) => stateCode))].sort());
export function findUnionElections(query: UnionQuery): PlacedElection[] {
  const words = plain(query.q).split(" ").filter(Boolean);
  return unionElections().filter((row) => (!query.state || row.stateCode === query.state) && (!query.union || row.family === query.union) && (!query.outcome || row.won === (query.outcome === "won")) && (words.length === 0 || ((text) => words.every((word) => text.includes(word)))(plain(`${row.employer} ${row.union} ${row.city}`))))
    .sort((left, right) => (query.sort === "largest" ? right.eligible - left.eligible : 0) || right.closed.localeCompare(left.closed) || right.eligible - left.eligible || left.caseNumber.localeCompare(right.caseNumber));
}
const cell = (value: string | number): string => { const text = String(value), safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
const KINDS = { RC: "Workers asked for the vote", RM: "Employer asked for the vote", RD: "Vote on ending the union" } as const;
export const electionKind = (row: UnionElection): string => KINDS[row.kind];
export const unionElectionsCsv = (rows: readonly PlacedElection[]): string => [
  ["case", "kind", "vote_date", "closed", "state", "city", "employer", "union", "national_union", "eligible", "for", "against", "union_won"],
  ...rows.map((row) => [row.caseNumber, electionKind(row), row.held ?? "", row.closed, row.stateCode, row.city, row.employer, row.union, row.family, row.eligible, row.votesFor, row.votesAgainst, row.won ? "yes" : "no"]),
].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
