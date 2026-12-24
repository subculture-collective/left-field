import { readDistrictPrecincts, type DistrictPrecinct } from "@/rapid-acquisition/district-precincts";
import { sideTotal, type SideVotes } from "@/rapid-acquisition/precinct-vote-allocation";
import { precinctNameKey, readPrecinctNames } from "@/rapid-acquisition/precinct-names";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { areaFor, areaName } from "./district-areas";
import { districtOf, HOUSE_LINES_CHANGED, type SeatFacts } from "./seat-facts";

/**
 * A district's precincts with their 2024 votes, for deciding where to knock
 * first. A precinct several districts share is given only this district's
 * part. Votes a county counted centrally, such as mail ballots under one
 * heading, are kept apart: they belong to the district but to no neighborhood.
 */
export interface SeatPrecinct {
  readonly name: string;
  /** The county, or the city or town where the state reports by town. */
  readonly area: string;
  readonly county: string;
  readonly published: string;
  readonly split: boolean;
  readonly central: boolean;
  readonly harris: number;
  readonly trump: number;
  readonly other: number;
  readonly votes: number;
  /** Harris's percent of the precinct's vote for president. */
  readonly share: number;
  /** Votes for the Democrats and Republicans running for the seat itself, where the file has them. */
  readonly race: SideVotes | null;
  /** Harris's votes less the seat's Democrats'; null where the race is not in the file or had no Democrat. */
  readonly behind: number | null;
  /** Percent of the district's Harris votes in this precinct and every one with more. */
  readonly runningTotal: number;
}
export interface PrecinctList {
  /** Neighborhood precincts, most Harris votes first. */
  readonly precincts: readonly SeatPrecinct[];
  readonly central: readonly SeatPrecinct[];
  readonly harris: number;
  readonly votes: number;
  /** Percent of the district's votes counted centrally. */
  readonly centralShare: number;
  /** How many precincts, taken in order, hold half of the Harris votes that can be placed. */
  readonly half: number;
  /** The seat's own race against Harris, over the precincts that have both. */
  readonly race: Readonly<{ democratic: number; harris: number; /** Every precinct has a count for the seat. */ all: boolean; /** A Republican ran too. */ opposed: boolean }> | null;
  /** The state's own total for Harris, where these precincts add up to something noticeably different. */
  readonly stateCount: number | null;
  /** The state counts early votes for whole parishes, so each precinct's are worked out. */
  readonly earlyEstimated: boolean;
}
/** A Democrat with less than this percent of the seat's vote was a write-in or a name on someone else's ballot line. */
const A_REAL_DEMOCRAT = 10;
/** Percent by which the precincts may differ from the state's count before the page says so. */
const NOTICEABLE = 2;
export type PrecinctAnswer = Readonly<{ list: PrecinctList; reason: null } | { list: null; reason: string }>;

const NYC: ReadonlySet<string> = new Set(["36005", "36047", "36061", "36081", "36085"]);
/** Initials that would read wrongly with only a first capital. */
const INITIALS: ReadonlySet<string> = new Set(["ED", "AD", "LD", "EV", "VFD", "FD", "VFW", "YMCA", "YWCA", "AME", "UAW", "IBEW", "LDS", "USA", "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII", "NE", "NW", "SE", "SW"]);
/**
 * "OLD HOPEWELL CHURCH" as "Old Hopewell Church". Words with a digit or no
 * vowel are codes and stay as they are, and so do short capitals in a name
 * that already mixes its letters.
 */
export function readable(text: string): string {
  const mixed = /[a-z]{2}/.test(text);
  return text
    .replace(/\bPCT\b/gi, "Precinct").replace(/\bTWP\b\.?/gi, "Township").replace(/\b(\d+)(ST|ND|RD|TH)\b/g, (_, number: string, end: string) => `${number}${end.toLowerCase()}`).replace(/\bST\b(?= [A-Z])/g, "St")
    .replace(/[A-Z][A-Z']*\d*/g, (word, at: number) => INITIALS.has(word) || !/[AEIOUY]/.test(word) || /\d/.test(word) || /\d/.test(text[at - 1] ?? "") || word.length === 1 || (mixed && word.length < 5) ? word : `${word[0]}${word.slice(1).toLowerCase()}`)
    .replace(/\b(Mc|O'|D')([a-z])/g, (_, start: string, letter: string) => `${start}${letter.toUpperCase()}`).replace(/(?<=\S )(Of|The|And|At|In|On|For)(?= )/g, (word) => word.toLowerCase());
}
let names: ReadonlyMap<string, string> | undefined;
/** The precinct's name as people write it. The file's own spelling stays in the download. */
export function precinctLabel({ county, place, precinct }: Pick<DistrictPrecinct, "county" | "place" | "precinct">, known: ReadonlyMap<string, string> = (names ??= readPrecinctNames())): string {
  const text = (known.get(precinctNameKey(county, precinct)) ?? precinct).replace(/(\d)\.0$/, "$1").trim();
  // Philadelphia: "38-17" is ward 38, division 17.
  const philadelphia = county === "42101" ? text.match(/^0*(\d+)-0*(\d+)$/) : null;
  if (philadelphia) return `Ward ${philadelphia[1]}, division ${philadelphia[2]}`;
  // Texas numbers every precinct in the state: the county's own number comes after the county's three digits.
  const texas = county.startsWith("48") ? text.match(/^(\d{1,3})(\d{4}\w*)$/) : null;
  if (texas && Number(texas[1]) === (Number(county.slice(2)) + 1) / 2) return `Precinct ${texas[2]!.replace(/^0+(?=\d)/, "")}`;
  // Massachusetts: "WALTHAM_ward9_precinct2"; ward 0 is a town without wards.
  const town = text.match(/^(.*)_ward(\w+?)_precinct(\w+)$/i);
  if (town) return `${readable(town[1]!)}${town[2] === "0" ? "" : `, ward ${town[2]}`}, precinct ${town[3]}`;
  // Michigan: "ANN ARBOR CITY 1 Ward 5" is precinct 1 of ward 5.
  const michigan = text.match(/^(.*?) (\d+\w*) Ward (\d+)$/);
  if (michigan) return `${readable(michigan[1]!)}${michigan[3] === "0" ? "" : `, ward ${michigan[3]}`}, precinct ${michigan[2]}`;
  // Louisiana: "2-7A" is precinct 7A of ward 2, and is written that way there.
  if (county.startsWith("22")) return `Precinct ${text}`;
  // New York City: "069/52" is election district 69 of Assembly District 52.
  const city = NYC.has(county) ? text.match(/^0*(\d+)\/0*(\d+)$/) : null;
  if (city) return `AD ${city[2]}, ED ${city[1]}`;
  // New York towns end each name with a legislative district the file left at 999.
  const name = readable(text.replace(/ LD 999$/, "").replace(/\s*_\s*/g, " "));
  return /^[\d.\-]+$/.test(name) ? `${readable(place)} ${name}` : name;
}

/** Connecticut's file uses the counties the Census has since replaced, and Alaska's has none. */
const countyLabel = (row: Pick<DistrictPrecinct, "county" | "place">): string => { const area = areaFor(`C${row.county}`); return area ? areaName(area) : readable(row.place); };
/** County names carry a note in New York City: "Kings County (Brooklyn)". */
const bare = (text: string): string => flat(text.replace(/\([^)]*\)/g, "")).replace(/ (county|parish|borough|city|census area)$/, "");
const flat = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The town is left out where the precinct's name already gives it. */
function areaOf(row: DistrictPrecinct, county: string, name: string): string {
  const place = readable(row.place);
  return row.place === "" || bare(place) === bare(county) || flat(name).startsWith(bare(place)) ? county : `${place}, ${county}`;
}

const MOST_STATES = 6;
const states = new Map<string, ReadonlyMap<string, readonly DistrictPrecinct[]>>();
/** The last few states read. California's file alone holds 33,000 precincts, so not every state is kept. */
function stateLists(stateCode: string): ReadonlyMap<string, readonly DistrictPrecinct[]> {
  const known = states.get(stateCode) ?? readDistrictPrecincts(stateCode);
  states.delete(stateCode); states.set(stateCode, known);
  if (states.size > MOST_STATES) states.delete(states.keys().next().value!);
  return known;
}

export function buildPrecinctList(rows: readonly DistrictPrecinct[], published: number | null = null): PrecinctList {
  const cast = { democratic: 0, republican: 0, all: 0 };
  for (const { race } of rows) if (race) { cast.democratic += race.democratic; cast.republican += race.republican; cast.all += sideTotal(race); }
  const democrats = cast.all > 0 && (cast.democratic / cast.all) * 100 >= A_REAL_DEMOCRAT, harris = rows.reduce((sum, row) => sum + row.president.democratic, 0), votes = rows.reduce((sum, row) => sum + sideTotal(row.president), 0);
  const all = rows.map((row): Omit<SeatPrecinct, "runningTotal"> => {
    const county = countyLabel(row), name = precinctLabel(row), total = sideTotal(row.president);
    return { name, area: areaOf(row, county, name), county, published: row.precinct, split: row.split, central: row.central, harris: row.president.democratic, trump: row.president.republican, other: row.president.other, votes: total, share: total > 0 ? (row.president.democratic / total) * 100 : 0, race: row.race, behind: democrats && row.race ? row.president.democratic - row.race.democratic : null };
  }).sort((left, right) => right.harris - left.harris || left.area.localeCompare(right.area) || left.name.localeCompare(right.name, "en", { numeric: true }));
  const placed = all.filter(({ central }) => !central), placedHarris = placed.reduce((sum, row) => sum + row.harris, 0), central = all.filter((row) => row.central);
  let sum = 0, half = 0;
  const precincts = placed.map((row, index): SeatPrecinct => { sum += row.harris; if (half === 0 && sum * 2 >= placedHarris) half = index + 1; return { ...row, runningTotal: harris > 0 ? (sum / harris) * 100 : 0 }; });
  const both = rows.filter(({ race }) => race !== null), raced = democrats ? { democratic: both.reduce((total, { race }) => total + race!.democratic, 0), harris: both.reduce((total, { president }) => total + president.democratic, 0), all: both.length === rows.length, opposed: cast.republican * 100 >= cast.all } : null;
  return { precincts, central: central.map((row) => ({ ...row, runningTotal: 0 })), harris, votes, centralShare: votes > 0 ? (central.reduce((total, row) => total + row.votes, 0) / votes) * 100 : 0, half, race: raced, stateCount: published !== null && Math.abs(harris / published - 1) * 100 > NOTICEABLE ? published : null, earlyEstimated: rows.some(({ county }) => county.startsWith("22")) };
}

export function precinctsFor(seat: SeatFacts): PrecinctAnswer {
  const none = (reason: string): PrecinctAnswer => ({ list: null, reason }), state = US_STATE_NAMES[seat.stateCode] ?? seat.stateCode, own = districtOf(seat);
  if (seat.chamber === "senate" || seat.chamber === "governor") return none(`Everyone in ${state} votes for this office, so there is no district to list. Open one of the state’s U.S. House or legislative seats for its precincts.`);
  if (seat.stateCode === "DC") return none("Left Field has no precinct list for the District of Columbia.");
  if (seat.chamber === "house" && HOUSE_LINES_CHANGED[seat.stateCode]) return none(`${state} has drawn new U.S. House districts since 2024, and the 2024 precincts are listed by the old ones.`);
  const rows = own && stateLists(seat.stateCode).get(`${own.chamber === "lower" || own.chamber === "house" ? own.chamber : "upper"}|${own.district}`);
  return rows && rows.length > 0 ? { list: buildPrecinctList(rows, seat.president?.harrisVotes ?? null), reason: null } : none(seat.presidentReason ?? "The state’s 2024 precinct returns do not say well enough which precincts vote in this district.");
}

/** Who published the counts behind a state's list. */
export const precinctSource = (stateCode: string): string => stateCode === "LA" ? "Election-day votes and voters by precinct from Louisiana’s Secretary of State. Left Field worked out the early votes." : stateCode === "MS" ? "2024 precinct returns collected by the MIT Election Data and Science Lab. Left Field placed them in the districts the Legislature drew in December 2026." : "2024 precinct returns collected by the MIT Election Data and Science Lab.";

export const PRECINCT_ORDERS = { harris: "Most Harris votes", behind: "Furthest behind Harris", share: "Highest share for Harris", close: "Closest result", name: "County and name" } as const;
export type PrecinctOrder = keyof typeof PRECINCT_ORDERS;
export const isOrder = (value: unknown): value is PrecinctOrder => typeof value === "string" && Object.keys(PRECINCT_ORDERS).includes(value);
/** A share or a margin over fewer votes than this is mostly chance, so those precincts come last. */
export const FEW_VOTES = 50;
export function orderPrecincts(rows: readonly SeatPrecinct[], order: PrecinctOrder, search = ""): SeatPrecinct[] {
  const words = flat(search).split(" ").filter(Boolean), few = (row: SeatPrecinct): number => Number(row.votes < FEW_VOTES), even = (row: SeatPrecinct): number => Math.abs(row.harris - row.trump) / row.votes;
  const found = rows.filter((row) => ((text) => words.every((word) => text.includes(word)))(flat(`${row.name} ${row.area} ${row.published}`)));
  // The rows arrive with the most Harris votes first, and sorting keeps that order between equals.
  if (order === "behind") return found.sort((left, right) => (right.behind ?? -Infinity) - (left.behind ?? -Infinity) || 0);
  if (order === "share") return found.sort((left, right) => few(left) - few(right) || right.share - left.share);
  if (order === "close") return found.sort((left, right) => few(left) - few(right) || even(left) - even(right));
  if (order === "name") return found.sort((left, right) => left.area.localeCompare(right.area) || left.name.localeCompare(right.name, "en", { numeric: true }));
  return found;
}

const cell = (value: string | number): string => { const text = String(value), safe = /^[=+\-@\t\r]/.test(text) && typeof value === "string" ? `'${text}` : text; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export const precinctsCsv = (list: PrecinctList): string => [
  ["precinct", "area", "county", "precinct_in_file", "shared_with_another_district", "counted_centrally", "harris", "trump", "other_president", "harris_share", "seat_democrats", "seat_republicans", "seat_others", "harris_minus_seat_democrats", ...(list.earlyEstimated ? ["early_votes"] : [])],
  ...[...list.precincts, ...list.central].map((row) => [row.name, row.area, row.county, row.published, row.split ? "yes" : "no", row.central ? "yes" : "no", row.harris, row.trump, row.other, row.share.toFixed(1), row.race?.democratic ?? "", row.race?.republican ?? "", row.race?.other ?? "", row.behind ?? "", ...(list.earlyEstimated ? ["estimated"] : [])]),
].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
