import massachusetts from "@/rapid-acquisition/primary-precincts/ma.json";
import maryland from "@/rapid-acquisition/primary-precincts/md.json";
import maine from "@/rapid-acquisition/primary-precincts/me.json";
import minnesota from "@/rapid-acquisition/primary-precincts/mn.json";
import northCarolina from "@/rapid-acquisition/primary-precincts/nc.json";
import newYork from "@/rapid-acquisition/primary-precincts/ny.json";
import pennsylvania from "@/rapid-acquisition/primary-precincts/pa.json";
import rhodeIsland from "@/rapid-acquisition/primary-precincts/ri.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { fmtDay } from "./dates";
import { toCsv } from "./polling/csv";
import { CHAMBER_NAMES, districtOf, seatFacts, type SeatFacts } from "./seat-facts";
import { readable } from "./seat-precincts";

/**
 * How each precinct voted in Democratic primaries: the seat's own, and one
 * the whole state or city voted in. Built by scripts/build-primary-precincts.py
 * from the election offices' own files, so it covers only the places that
 * publish one.
 */
interface RawContest { readonly day: string; readonly people: readonly string[]; readonly rows: string; /** How many people each voter could choose, where it is more than one. */ readonly seats?: number }
interface RawState {
  readonly readOn: string;
  readonly state: string;
  readonly sources: readonly (readonly string[])[];
  readonly precincts: readonly string[];
  readonly districts: Readonly<Record<string, string>>;
  readonly partial: Readonly<Record<string, number>>;
  readonly statewide: readonly (RawContest & Readonly<{ id: string }>)[];
  readonly contests: Readonly<Record<string, readonly RawContest[]>>;
}
const FILES: readonly RawState[] = [maine, maryland, massachusetts, minnesota, newYork, northCarolina, pennsylvania, rhodeIsland] as unknown as readonly RawState[];
const states: ReadonlyMap<string, RawState> = new Map(FILES.map((file) => [file.state, file]));

/**
 * The primaries everyone in a state or city voted in, in the order a page offers them. `sanders` is the candidate Bernie
 * Sanders endorsed, one test for all of them of who ran on the left, with a report of it; none where he endorsed nobody
 * Left Field knows of. `since` is what a reader must know about what happened after the vote.
 */
interface Statewide { readonly office: string; readonly area: string; readonly choices?: string; readonly last?: string; readonly sanders?: Readonly<{ name: string; url: string }>; readonly since?: Readonly<{ text: string; url: string }> }
const STATEWIDE: Readonly<Record<string, Statewide>> = {
  "ny-mayor-2025": { office: "mayor of New York City", area: "New York City", choices: "first choices", last: "ny-mayor-2025-final", sanders: { name: "Zohran Mamdani", url: "https://www.cbsnews.com/newyork/news/bernie-sanders-endorses-zohran-mamdani-nyc-mayor-election" } },
  "ma-senate-2026": { office: "U.S. Senate", area: "Massachusetts", sanders: { name: "Ed Markey", url: "https://www.wbur.org/news/2026/06/29/bernie-sanders-endorses-markey-senate-moulton" } },
  "mn-senate-2026": { office: "U.S. Senate", area: "Minnesota", sanders: { name: "Peggy Flanagan", url: "https://minnesotareformer.com/briefs/sen-bernie-sanders-endorses-lt-gov-peggy-flanagan-for-senate/" } },
  "me-senate-2026": { office: "U.S. Senate", area: "Maine", sanders: { name: "Graham Platner", url: "https://www.aol.com/news/bernie-sanders-breaks-democrats-endorses-031346869.html" }, since: { text: "Graham Platner withdrew from the race in July, a month after winning this primary.", url: "https://www.pbs.org/newshour/politics/graham-platner-submits-notice-to-formally-withdraw-from-maine-senate-race" } },
  "ri-senate-2026": { office: "U.S. Senate", area: "Rhode Island" },
  "ri-governor-2026": { office: "governor", area: "Rhode Island" },
  "pa-philadelphia-mayor-2023": { office: "mayor of Philadelphia", area: "Philadelphia", sanders: { name: "Helen Gym", url: "https://www.inquirer.com/politics/election/bernie-sanders-helen-gym-2023-philadelphia-mayor-20230503.html" } },
};
/** Names as people know them, where the ballot had a longer one. */
const KNOWN_AS: Readonly<Record<string, string>> = {
  "Zohran Kwame Mamdani": "Zohran Mamdani", "Andrew M. Cuomo": "Andrew Cuomo", "Adrienne E. Adams": "Adrienne Adams", "Edward J. Markey": "Ed Markey", "Seth W. Moulton": "Seth Moulton",
  "John F. Reed": "Jack Reed", "Connor F. Burbridge": "Connor Burbridge", "Helena Buonanno Foulkes": "Helena Foulkes", "Daniel J. McKee": "Dan McKee", "Graham C. Platner": "Graham Platner", "Janet T. Mills": "Janet Mills", "David A. Costello": "David Costello", "Cherelle L. Parker": "Cherelle Parker",
};
export const PLACES = "Massachusetts, Minnesota, Maryland, North Carolina, Rhode Island, New York City and Philadelphia, and by town for Maine";
/** What each place calls the smallest area it counts. */
const UNITS: Readonly<Record<string, readonly [string, string]>> = { ME: ["town", "towns"], NY: ["election district", "election districts"], PA: ["division", "divisions"] };
export const unitsOf = (stateCode: string): readonly [string, string] => UNITS[stateCode] ?? ["precinct", "precincts"];

export interface PrimaryPrecinct {
  readonly name: string;
  readonly area: string;
  /** Votes for each person, in the order of the contest's people. */
  readonly votes: readonly number[];
  readonly others: number;
  readonly cast: number;
  /** Counted for a wider area under one heading, such as an early voting site. */
  readonly central: boolean;
  /** Percent of the contest's votes in this precinct and every one with more; null for a central count. */
  readonly runningTotal: number | null;
}
export interface PrimaryContest {
  /** Its name in a link: "own-2026" or "ny-mayor-2025". */
  readonly id: string;
  readonly own: boolean;
  readonly office: string;
  readonly day: string;
  /** "first choices", where voters ranked several. */
  readonly choices: string | null;
  /** How many people each voter could choose; the figures count votes, not voters, where it is more than one. */
  readonly seats: number;
  /** "precinct" and "precincts", or what the place calls them. */
  readonly units: readonly [string, string];
  readonly people: readonly string[];
  readonly totals: readonly number[];
  readonly others: number;
  readonly cast: number;
  /** Most votes first; central counts last. */
  readonly precincts: readonly PrimaryPrecinct[];
  /** How many precincts, taken in order, hold half of the votes that can be placed. */
  readonly half: number;
  /** Percent of the votes that belong to no precinct. */
  readonly centralShare: number;
  /** How many precincts each person led; a tie counts for nobody. */
  readonly led: readonly number[];
  /** The same contest over the whole state or city. */
  readonly whole: Readonly<{ area: string; totals: readonly number[]; cast: number; /** Each person's place among the chamber's districts by their share, highest first. */ ranks: readonly number[]; of: number }> | null;
  /** The vote between the last two standing in a ranked primary. */
  readonly last: Readonly<{ people: readonly string[]; here: readonly number[]; whole: readonly number[] }> | null;
  /** Percent of the district's voters these precincts cover, where it reaches outside the city. */
  readonly partial: number | null;
}
/** `gap` says when the seat's own last primary is not among the contests, though somebody ran against its holder. */
export type PrimaryAnswer = Readonly<{ contests: readonly PrimaryContest[]; reason: null; gap: string | null } | { contests: null; reason: string }>;

const numbers = (text: string): readonly (readonly number[])[] => text.split(";").map((row) => row.split(" ").map(Number));
const spread = (text: string): ReadonlySet<number> => new Set(text.split(" ").flatMap((part) => { const [first, last = first] = part.split("-").map(Number) as [number, number?]; return Array.from({ length: last - first + 1 }, (_, index) => first + index); }));
export const percent = (votes: number, cast: number): number => cast > 0 ? (votes / cast) * 100 : 0;
export const person = (name: string): string => KNOWN_AS[name] ?? name;
const CENTRAL = " (counted for the whole county)";

/** "MINNEAPOLIS W-6 P-04" as "Minneapolis, ward 6, precinct 4", and a bare number as "Precinct 01". */
export function primaryPrecinctName(state: string, text: string): string {
  if (state === "MN") return readable(text).replace(/ W-0*(\d+)\b/, ", ward $1").replace(/ P-?0*(\d+\w*)$/, ", precinct $1");
  if (state === "NC") return /^[\d.\-]+\w?$/.test(text) ? `Precinct ${text}` : readable(text);
  return text;
}
const areaWords = (state: string, area: string): string => state === "MN" || state === "NC" || (state === "ME" && area !== "Maine") ? `${area} County` : area;

function contestOf(file: RawState, raw: RawContest, inside: ReadonlySet<number> | null, about: Pick<PrimaryContest, "id" | "own" | "office" | "choices" | "partial" | "whole" | "last">): PrimaryContest {
  const rows = numbers(raw.rows).filter(([at]) => inside === null || inside.has(at!)).map(([at, ...votes]) => {
    const [area, name] = file.precincts[at!]!.split("|") as [string, string], central = name.endsWith(CENTRAL), plain = central ? name.slice(0, -CENTRAL.length) : name;
    return { name: primaryPrecinctName(file.state, plain), area: areaWords(file.state, area), votes: votes.slice(0, -1), others: votes.at(-1)!, cast: votes.reduce((sum, count) => sum + count, 0), central };
  }).sort((left, right) => Number(left.central) - Number(right.central) || right.cast - left.cast || left.name.localeCompare(right.name, "en", { numeric: true }));
  const cast = rows.reduce((sum, row) => sum + row.cast, 0), placed = rows.filter(({ central }) => !central), placedCast = placed.reduce((sum, row) => sum + row.cast, 0);
  let sum = 0, half = 0;
  const precincts = rows.map((row, index): PrimaryPrecinct => {
    if (row.central) return { ...row, runningTotal: null };
    sum += row.cast;
    if (half === 0 && sum * 2 >= placedCast) half = index + 1;
    return { ...row, runningTotal: percent(sum, cast) };
  });
  const led = raw.people.map((_, index) => placed.filter(({ votes }) => votes.every((count, other) => other === index || count < votes[index]!)).length);
  return { ...about, day: raw.day, seats: raw.seats ?? 1, units: unitsOf(file.state), people: raw.people.map(person), totals: raw.people.map((_, index) => rows.reduce((total, { votes }) => total + votes[index]!, 0)), others: rows.reduce((total, row) => total + row.others, 0), cast, precincts, half, centralShare: percent(cast - placedCast, cast), led };
}

// ---- one statewide primary, district by district ----
export interface ElectorateRow { readonly key: string; readonly totals: readonly number[]; readonly cast: number; readonly partial: number | null }
export interface Electorate {
  readonly id: string;
  readonly state: string;
  readonly office: string;
  readonly area: string;
  readonly choices: string | null;
  /** Whom Bernie Sanders endorsed, as a place among the people. */
  readonly sanders: Readonly<{ at: number; url: string }> | null;
  readonly since: Readonly<{ text: string; url: string }> | null;
  readonly day: string;
  readonly people: readonly string[];
  readonly totals: readonly number[];
  readonly cast: number;
  readonly rows: ReadonlyMap<string, ElectorateRow>;
}
let known: ReadonlyMap<string, Electorate> | undefined;
function electorates(): ReadonlyMap<string, Electorate> {
  return (known ??= new Map(FILES.flatMap((file) => {
    const districts = Object.entries(file.districts).map(([key, text]) => [key, spread(text)] as const);
    return file.statewide.map((raw): [string, Electorate] => {
      const votes = new Map(numbers(raw.rows).map(([at, ...counts]) => [at!, counts]));
      const add = (all: Iterable<readonly number[]>): number[] => { const out = [...raw.people.map(() => 0), 0]; for (const counts of all) counts.forEach((count, index) => { out[index]! += count; }); return out; };
      const row = (counts: readonly number[]): Readonly<{ totals: readonly number[]; cast: number }> => ({ totals: counts.slice(0, -1), cast: counts.reduce((sum, count) => sum + count, 0) });
      const about = STATEWIDE[raw.id] ?? STATEWIDE[raw.id.replace(/-final$/, "")]!;
      return [raw.id, { id: raw.id, state: file.state, office: about.office, area: about.area, choices: about.choices ?? null, sanders: about.sanders ? { at: raw.people.map(person).indexOf(about.sanders.name), url: about.sanders.url } : null, since: about.since ?? null, day: raw.day, people: raw.people.map(person), ...row(add(votes.values())), rows: new Map(districts.map(([key, inside]) => [key, { key, ...row(add([...inside].flatMap((at) => votes.get(at) ? [votes.get(at)!] : []))), partial: file.partial[key] ?? null }])) }];
    });
  })));
}
/** The statewide primaries a reader can compare districts by. */
export const ELECTORATES: readonly string[] = Object.keys(STATEWIDE);
export const electorateFor = (id: string): Electorate => electorates().get(id)!;

const keyOf = (seat: Pick<SeatFacts, "id" | "chamber" | "label">): string | null => { const own = districtOf(seat); return own && `${own.chamber}|${own.district}`; };
const shareIn = ({ totals, cast }: ElectorateRow, at: number): number => percent(totals[at]!, cast);
/** Where each person's share in this district stands among the same chamber's districts, highest first. */
function ranksOf({ people, rows }: Electorate, key: string): Readonly<{ ranks: readonly number[]; of: number }> {
  const chamber = key.split("|")[0]!, all = [...rows.values()].filter((row) => row.key.startsWith(`${chamber}|`) && row.cast > 0), own = rows.get(key)!;
  return { ranks: people.map((_, at) => 1 + all.filter((row) => shareIn(row, at) > shareIn(own, at)).length), of: all.length };
}
/** Offices whose own primary was contested, by the site's record, though the place's files leave it out. */
function missing(seat: SeatFacts, own: readonly PrimaryContest[]): string | null {
  const { primary } = seat;
  if (!primary?.contested || own.some(({ day }) => day.startsWith(String(primary.year)))) return null;
  return `This seat’s ${primary.year} primary was contested, but its votes by ${unitsOf(seat.stateCode)[0]} are not in the files this page reads.`;
}

export function primariesFor(seat: SeatFacts): PrimaryAnswer {
  const file = states.get(seat.stateCode), state = US_STATE_NAMES[seat.stateCode] ?? seat.stateCode, key = keyOf(seat);
  if (!file) return { contests: null, reason: `Left Field has primary votes by precinct only for ${PLACES}.` };
  if (!key) return { contests: null, reason: `Everyone in ${state} votes for this office, so there is no district to list. Open one of the state’s U.S. House or legislative seats for its precincts.` };
  const inside = file.districts[key] === undefined ? null : spread(file.districts[key]), partial = file.partial[key] ?? null;
  const own = (file.contests[key] ?? []).map((raw) => contestOf(file, raw, null, { id: `own-${raw.day.slice(0, 4)}`, own: true, office: seat.chamber === "house" ? seat.label : `${CHAMBER_NAMES[seat.chamber]}, this seat`, choices: null, partial, whole: null, last: null }));
  const wide = inside === null ? [] : file.statewide.flatMap((raw) => {
    const about = STATEWIDE[raw.id];
    if (!about) return [];
    const all = electorateFor(raw.id), final = about.last ? electorateFor(about.last) : null;
    return [contestOf(file, raw, inside, { id: raw.id, own: false, office: about.office, choices: about.choices ?? null, partial, whole: { area: about.area, totals: all.totals, cast: all.cast, ...ranksOf(all, key) }, last: final && { people: final.people, here: final.rows.get(key)!.totals, whole: final.totals } })];
  });
  const contests = [...own, ...wide].filter(({ cast }) => cast > 0), gap = missing(seat, own);
  if (contests.length > 0) return { contests, reason: null, gap };
  const outside = { NY: "Only New York City publishes its primary votes by election district in one place", PA: "Only Philadelphia’s primary votes are here" }[seat.stateCode as "NY" | "PA"];
  if (outside && inside === null) return { contests: null, reason: `${outside}. This seat is outside the city, or mostly so.` };
  if (gap) return { contests: null, reason: gap };
  if (seat.stateCode === "RI" && inside === null) return { contests: null, reason: "Rhode Island’s file shows which precincts are in a district only through the Democrats who ran there, and none ran for this seat in 2026." };
  if (seat.stateCode === "ME") return { contests: null, reason: "Maine counts by town, so Left Field has a statewide count only for districts made of whole towns where a Democrat ran. Nobody contested this seat’s own Democratic primary in 2026 either." };
  const years = [...new Set(Object.values(file.contests).flatMap((found) => found.map(({ day }) => day.slice(0, 4))))].sort();
  return { contests: null, reason: `Nobody contested the Democratic primary for this seat${years.length > 1 ? ` on its present lines in ${years.slice(0, -1).join(", ")} or ${years.at(-1)}` : ` in ${years[0]}`}, so there is nothing to list.` };
}

/** "Ed Markey 65%, Seth Moulton 35%", with a decimal where the first two would look tied. */
export function sharesInWords(people: readonly string[], totals: readonly number[], cast: number, most = 3): string {
  const shares = totals.map((votes) => percent(votes, cast)), digits = shares.length > 1 && Math.round(shares[0]!) === Math.round(shares[1]!) ? 1 : 0;
  return people.slice(0, most).map((name, index) => `${name} ${shares[index]!.toFixed(digits)}%`).join(", ");
}
/** What the contest was, for a heading or a list: "U.S. Senate, September 1, 2026". */
export const contestTitle = ({ own, office, day }: Pick<PrimaryContest, "own" | "office" | "day">): string => `${own ? "This seat" : `${office[0]!.toUpperCase()}${office.slice(1)}`}, ${fmtDay(day)}`;

export type PrimaryOrder = "votes" | "name" | "close" | `for-${number}` | `share-${number}`;
/** A share of fewer votes than this is mostly chance, so those precincts come last. */
export const FEW_VOTES = 20;
export const primaryOrders = ({ people }: Pick<PrimaryContest, "people">): readonly (readonly [PrimaryOrder, string])[] => [
  ["votes", "Most votes cast"],
  ...people.map((name, index) => [`for-${index}`, `Most votes for ${name}`] as const),
  ...people.map((name, index) => [`share-${index}`, `Highest share for ${name}`] as const),
  ["close", "Closest result"],
  ["name", "Name"],
];
export function orderPrimaryPrecincts(rows: readonly PrimaryPrecinct[], order: PrimaryOrder, search = ""): PrimaryPrecinct[] {
  const flat = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), words = flat(search).split(" ").filter(Boolean), found = rows.filter(({ name, area }) => ((text) => words.every((word) => text.includes(word)))(flat(`${name} ${area}`)));
  const few = (row: PrimaryPrecinct): number => Number(row.cast < FEW_VOTES), [kind, at] = order.split("-") as [string, string?], one = Number(at), margin = ({ votes, cast }: PrimaryPrecinct): number => { const [first = 0, second = 0] = [...votes].sort((left, right) => right - left); return (first - second) / cast; };
  // The rows arrive with the most votes first, and sorting keeps that order between equals.
  if (kind === "for") return found.sort((left, right) => right.votes[one]! - left.votes[one]!);
  if (kind === "share") return found.sort((left, right) => few(left) - few(right) || percent(right.votes[one]!, right.cast) - percent(left.votes[one]!, left.cast));
  if (kind === "close") return found.sort((left, right) => few(left) - few(right) || margin(left) - margin(right));
  if (kind === "name") return found.sort((left, right) => left.area.localeCompare(right.area) || left.name.localeCompare(right.name, "en", { numeric: true }));
  return found;
}
export const primaryCsv = (contest: PrimaryContest): string => toCsv([
  ["precinct", "area", "counted_for_a_wider_area", "votes_cast", ...contest.people, "others", ...contest.people.map((name) => `${name} %`)],
  ...contest.precincts.map((row) => [row.name, row.area, row.central ? "yes" : "no", row.cast, ...row.votes, row.others, ...row.votes.map((votes) => percent(votes, row.cast).toFixed(1))]),
]);

/** Each file's source, for the pages that use it. */
export const primarySources = (stateCode?: string): readonly Readonly<{ state: string; label: string; url: string; readOn: string }>[] => FILES.filter(({ state }) => stateCode === undefined || state === stateCode).flatMap(({ state, sources, readOn }) => sources.map(([label, url]) => ({ state, label: label!, url: url!, readOn })));

// ---- the list of districts by one primary ----
export interface ElectorateSeat { readonly seat: SeatFacts; readonly row: ElectorateRow; readonly ranks: readonly number[]; readonly of: number }
export function electorateSeats(id: string): readonly ElectorateSeat[] {
  const all = electorateFor(id);
  return seatFacts().filter(({ stateCode }) => stateCode === all.state).flatMap((seat) => { const key = keyOf(seat), row = key ? all.rows.get(key) : undefined; return row && row.cast > 0 ? [{ seat, row, ...ranksOf(all, row.key) }] : []; });
}

/** How the candidate Bernie Sanders endorsed did here and in the whole state or city, in the newest such primary. */
export interface LeftVote { readonly primary: Electorate; readonly name: string; readonly here: number; readonly whole: number; readonly rank: number; readonly of: number }
export function leftVoteFor(seat: Pick<SeatFacts, "id" | "chamber" | "label" | "stateCode">): LeftVote | null {
  const key = keyOf(seat);
  for (const id of key ? ELECTORATES : []) {
    const primary = electorateFor(id), row = primary.state === seat.stateCode ? primary.rows.get(key!) : undefined;
    if (!primary.sanders || !row || row.cast === 0) continue;
    const { at } = primary.sanders, { ranks, of } = ranksOf(primary, row.key);
    return { primary, name: primary.people[at]!, here: shareIn(row, at), whole: percent(primary.totals[at]!, primary.cast), rank: ranks[at]!, of };
  }
  return null;
}
const inAllOf = ({ office, area }: Electorate): string => office.includes(area) ? "in the whole city" : `in all of ${area}`;
/** The same for a table cell: "Zohran Mamdani for mayor, 2025. 44% in the whole city". */
export const leftVoteNote = ({ primary, name, whole }: LeftVote): string => `${name} for ${primary.office.replace(/ of .*/, "")}, ${primary.day.slice(0, 4)}. ${Math.round(whole)}% ${inAllOf(primary)}`;
export const leftVoteWords = ({ primary, name, here, whole }: LeftVote): string => `${name}, whom Bernie Sanders endorsed, got ${Math.round(here)}% of ${primary.choices ?? "the vote"} here in the ${primary.day.slice(0, 4)} Democratic primary for ${primary.office}, against ${Math.round(whole)}% ${inAllOf(primary)}.${primary.since ? ` ${primary.since.text}` : ""}`;
