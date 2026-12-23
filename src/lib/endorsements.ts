import followed from "@/rapid-acquisition/endorsers.json";
import file from "@/rapid-acquisition/house-endorsements.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { toCsv } from "./polling/csv";
import { seatLabel } from "./outside-money";
import type { SeatFacts } from "./seat-facts";

/** Who endorsed whom in contested Democratic primaries for the US House since 2018, from the lists Wikipedia's editors keep, and how often those people won. */
export const FIELDS = { left: "Groups on the left", union: "Unions", party: "The party and its caucuses in Congress", israel: "Groups on Israel and Palestine", issue: "Issue groups and liberal groups", paper: "Newspapers", person: "Politicians" } as const;
export type Field = keyof typeof FIELDS;
export interface Endorser { readonly id: string; readonly name: string; readonly field: Field }
export const ENDORSERS: ReadonlyMap<string, Endorser> = new Map((followed.endorsers as readonly Endorser[]).map(({ id, name, field }) => [id, { id, name, field }]));
/** Sanders and Ocasio-Cortez endorse as often as a group does, and for the same people. */
const ALSO_LEFT = new Set(["sanders", "ocasio-cortez"]);
export const isLeft = ({ id, field }: Endorser): boolean => field === "left" || ALSO_LEFT.has(id);
const isUnion = ({ field }: Endorser): boolean => field === "union";
const PRO_ISRAEL = new Set(["aipac", "dmfi", "pro-israel-america"]);

interface FileRace {
  readonly year: number; readonly state: string; readonly district: string; readonly running: number; readonly runoff?: true; readonly held?: true; readonly page?: string;
  /** In order of finish. */
  readonly candidates?: readonly Readonly<{ name: string; share: number; holder?: true }>[];
  readonly listed?: readonly (readonly [endorser: string, candidate: number, source?: string])[];
}
const FILE = file.races as unknown as readonly FileRace[];
export const ENDORSEMENTS_READ_ON: string = file.readOn;

export interface Backer { readonly endorser: Endorser; readonly source: string | null }
/** Where someone stood when they ran: in office, against someone in office, or with nobody in office running. */
export type Standing = "open" | "against" | "member";
export interface BackedCandidate { readonly name: string; readonly share: number; readonly won: boolean; readonly standing: Standing; readonly backers: readonly Backer[] }
export interface EndorsedRace { readonly id: string; readonly year: number; readonly stateCode: string; readonly seat: string; readonly running: number; readonly runoff: boolean; readonly held: boolean; readonly page: string; readonly candidates: readonly BackedCandidate[] }

const ORDER = Object.keys(FIELDS) as readonly Field[];
const byField = (left: Backer, right: Backer): number => ORDER.indexOf(left.endorser.field) - ORDER.indexOf(right.endorser.field) || left.endorser.name.localeCompare(right.endorser.name);
/** Primaries whose list names at least one endorser we follow. */
export const ENDORSED_RACES: readonly EndorsedRace[] = FILE.flatMap(({ year, state, district, running, runoff, held, page, candidates, listed }) => !candidates || !listed || !page ? [] : [{
  id: `${year}-${state}${district}`, year, stateCode: state, seat: seatLabel(state, district), running, runoff: runoff === true, held: held === true, page,
  candidates: candidates.map(({ name, share, holder }, index) => ({ name, share, won: index === 0, standing: holder ? "member" as const : held ? "against" as const : "open" as const, backers: listed.filter((row) => row[1] === index).map(([id, , source]) => ({ endorser: ENDORSERS.get(id)!, source: source ?? null })).sort(byField) })),
}]);
export const CONTESTED = FILE.length;
/** How many of each year's contested primaries have a list. */
export const ENDORSED_YEARS = [...new Set(FILE.map(({ year }) => year))].sort().map((year) => ({ year, contested: FILE.filter((race) => race.year === year).length, listed: ENDORSED_RACES.filter((race) => race.year === year).length }));

export interface Tally { readonly backed: number; readonly won: number; /** What they would have won had everyone on each ballot had the same chance. */ readonly even: number }
const PEOPLE = ENDORSED_RACES.flatMap((race) => race.candidates.map((person) => ({ race, person })));
type Entry = (typeof PEOPLE)[number];
const tally = (entries: readonly Entry[]): Tally => ({ backed: entries.length, won: entries.filter(({ person }) => person.won).length, even: entries.reduce((sum, { race }) => sum + 1 / race.running, 0) });
const has = (person: BackedCandidate, test: (endorser: Endorser) => boolean): boolean => person.backers.some(({ endorser }) => test(endorser));

export type Backing = "both" | "left" | "union" | "other" | "none";
const backingOf = (person: BackedCandidate): Backing => { const left = has(person, isLeft), union = has(person, isUnion); return left && union ? "both" : left ? "left" : union ? "union" : person.backers.length > 0 ? "other" : "none"; };
/** Candidates by whether a group on the left, a union, both or neither backed them. */
export const backingRecords = (standing: Standing): Readonly<Record<Backing, Tally>> => Object.fromEntries((["both", "left", "union", "other", "none"] as const).map((backing) => [backing, tally(PEOPLE.filter(({ person }) => person.standing === standing && backingOf(person) === backing))])) as Record<Backing, Tally>;

export interface EndorserRecord { readonly endorser: Endorser; readonly open: Tally; readonly against: Tally; readonly member: Tally }
export const ENDORSER_RECORDS: readonly EndorserRecord[] = [...ENDORSERS.values()].map((endorser) => {
  const mine = PEOPLE.filter(({ person }) => person.backers.some((one) => one.endorser.id === endorser.id)), at = (standing: Standing) => tally(mine.filter(({ person }) => person.standing === standing));
  return { endorser, open: at("open"), against: at("against"), member: at("member") };
}).sort((left, right) => right.open.backed - left.open.backed || right.against.backed - left.against.backed || left.endorser.name.localeCompare(right.endorser.name));

export interface UnionRecord { readonly endorser: Endorser; readonly open: Tally; readonly against: Tally; /** Everyone it backed who was not in office. */ readonly all: number }
/** Unions by how often they backed someone a group on the left backed too. */
export const UNIONS_WITH_THE_LEFT: readonly UnionRecord[] = ENDORSER_RECORDS.filter(({ endorser }) => isUnion(endorser)).map(({ endorser, open, against }) => {
  const shared = PEOPLE.filter(({ person }) => has(person, ({ id }) => id === endorser.id) && has(person, isLeft));
  return { endorser, open: tally(shared.filter(({ person }) => person.standing === "open")), against: tally(shared.filter(({ person }) => person.standing === "against")), all: open.backed + against.backed };
}).filter(({ open, against }) => open.backed + against.backed > 0).sort((left, right) => right.open.backed + right.against.backed - left.open.backed - left.against.backed || left.endorser.name.localeCompare(right.endorser.name));

export interface Split { readonly names: readonly [string, string]; readonly held: boolean; readonly primaries: number; readonly first: number; readonly second: number }
const SIDES: readonly (readonly [readonly [string, string], (endorser: Endorser) => boolean, (endorser: Endorser) => boolean])[] = [
  [["The left", "unions"], isLeft, isUnion],
  [["The left", "AIPAC and its allies"], isLeft, ({ id }) => PRO_ISRAEL.has(id)],
  [["The Progressive Caucus", "the New Democrats"], ({ id }) => id === "cpc", ({ id }) => id === "new-dems"],
];
/** Primaries where two sides had no candidate in common, and whose candidate won. */
export const splits = (): readonly Split[] => [false, true].flatMap((held) => SIDES.flatMap(([names, first, second]) => {
  const apart = ENDORSED_RACES.filter((race) => race.held === held && race.candidates.some((one) => has(one, first)) && race.candidates.some((one) => has(one, second)) && !race.candidates.some((one) => has(one, first) && has(one, second)));
  return apart.length < 5 ? [] : [{ names, held, primaries: apart.length, first: apart.filter(({ candidates }) => has(candidates[0]!, first)).length, second: apart.filter(({ candidates }) => has(candidates[0]!, second)).length }];
}));

/** Everyone who beat a sitting Democrat, newest first, with whom they beat. */
export const WINNING_CHALLENGERS: readonly Readonly<{ race: EndorsedRace; winner: BackedCandidate; beaten: BackedCandidate }>[] = ENDORSED_RACES.flatMap((race) => { const winner = race.candidates[0]!, beaten = race.candidates.find(({ standing }) => standing === "member"); return winner.standing === "against" && beaten ? [{ race, winner, beaten }] : []; }).sort((left, right) => right.race.year - left.race.year || left.race.id.localeCompare(right.race.id));

/** The names in one field, or on one side, for a sentence or a cell. */
export const backersIn = (person: BackedCandidate, test: (endorser: Endorser) => boolean): readonly Backer[] => person.backers.filter(({ endorser }) => test(endorser));
export const leftBackers = (person: BackedCandidate): readonly Backer[] => backersIn(person, isLeft);
export const unionBackers = (person: BackedCandidate): readonly Backer[] => backersIn(person, isUnion);
export const otherBackers = (person: BackedCandidate): readonly Backer[] => backersIn(person, (endorser) => !isLeft(endorser) && !isUnion(endorser));

/** A House seat's last Democratic primary, if it was contested and its list names anyone we follow. */
export const endorsementsFor = (seat: SeatFacts, year = 2026): EndorsedRace | undefined => seat.chamber !== "house" ? undefined : ENDORSED_RACES.find((race) => race.year === year && race.stateCode === seat.stateCode && race.seat === seatLabel(seat.stateCode, seat.label.replace(/^\w+-/, "").replace("AL", "00")));

export const ENDORSEMENT_YEARS = ENDORSED_YEARS.map(({ year }) => year).reverse();
export const ENDORSEMENT_STATES = [...new Set(ENDORSED_RACES.map(({ stateCode }) => stateCode))].map((code) => [code, US_STATE_NAMES[code as keyof typeof US_STATE_NAMES]] as const).sort((left, right) => left[1].localeCompare(right[1]));
export const ENDORSEMENT_KINDS = { against: "Against a sitting Democrat", open: "No sitting Democrat running" } as const;
export interface EndorsementQuery { readonly state: string; readonly year: string; readonly by: string; readonly kind: string }
export function parseEndorsementQuery(params: Readonly<Record<string, string | string[] | undefined>>): EndorsementQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "", state = one("state").toUpperCase(), year = one("year"), by = one("by").toLowerCase(), kind = one("kind");
  return { state: ENDORSEMENT_STATES.some(([code]) => code === state) ? state : "", year: ENDORSEMENT_YEARS.some((value) => String(value) === year) ? year : "", by: ENDORSERS.has(by) ? by : "", kind: Object.keys(ENDORSEMENT_KINDS).includes(kind) ? kind : "" };
}
export function endorsementQuerySearch(query: Partial<EndorsementQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
export const findEndorsements = ({ state, year, by, kind }: EndorsementQuery): readonly EndorsedRace[] => ENDORSED_RACES.filter((race) => (state === "" || race.stateCode === state) && (year === "" || String(race.year) === year) && (kind === "" || race.held === (kind === "against")) && (by === "" || race.candidates.some((person) => has(person, ({ id }) => id === by))))
  .sort((left, right) => right.year - left.year || left.id.localeCompare(right.id));
export const endorsementsCsv = (races: readonly EndorsedRace[]): string => toCsv([
  ["year", "state", "seat", "sitting_member_on_ballot", "candidate", "candidate_stood", "candidate_share_percent", "candidate_won", "endorser", "endorser_kind", "source", "list_read_from"],
  ...races.flatMap((race) => race.candidates.flatMap((person) => person.backers.map(({ endorser, source }) => [race.year, race.stateCode, race.seat, race.held ? "yes" : "no", person.name, { open: "no sitting member running", against: "against a sitting member", member: "sitting member" }[person.standing], person.share, person.won ? "yes" : "no", endorser.name, FIELDS[endorser.field], source ?? "", race.page]))),
]);
