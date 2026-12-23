import file from "@/rapid-acquisition/new-members-2027.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { backersIn, endorsementsFor, leftBackers, unionBackers, type Backer } from "./endorsements";
import { raceForSeat } from "./outside-money";
import { toCsv } from "./polling/csv";
import { HOUSE_LINES_CHANGED, seatFacts, type SeatFacts } from "./seat-facts";

/** Everyone who won a seat in Congress or a governorship in November 2026 that somebody else held: whom they replaced, how they won their primary and who paid for it. */
type Party = SeatFacts["party"];
/** How a primary went. `share` is of the first round; `oneBallot` is a ballot for every party, `ranked` a count after ranked choices were moved. */
export interface NewPrimary { readonly running: number; readonly share?: number; readonly next?: string; readonly nextShare?: number; readonly runoff?: number; readonly oneBallot?: true; readonly ranked?: true }
interface FileMember { readonly seat: string; readonly name: string; readonly party: Party; readonly share: number | null; readonly from: string; readonly fromParty: Party; readonly lost?: "general" | "primary"; /** The seat the last holder won instead. */ readonly won?: string; readonly primary: NewPrimary | Readonly<{ note: string }> }

export const NEW_KINDS = {
  beat: "Democrats who beat a sitting Democrat", open: "Democrats who followed one", flip: "Democrats who took a Republican’s seat", lost: "Republicans who took a Democrat’s seat", red: "Republicans who followed one",
} as const;
export type NewKind = keyof typeof NEW_KINDS;
export interface NewMember {
  readonly seat: SeatFacts; readonly name: string; readonly party: Party; readonly share: number | null; readonly from: string; readonly fromParty: Party; readonly lost: "general" | "primary" | null; readonly moved: string | null; readonly kind: NewKind;
  readonly primary: NewPrimary | null; readonly note: string | null;
  /** Outside money for and against them in a House primary; null where there was no contested Democratic primary to count. */
  readonly outside: Readonly<{ forThem: number; against: number; race: string }> | null;
  readonly left: readonly Backer[]; readonly unions: readonly Backer[]; readonly proIsrael: readonly Backer[];
}
const PRO_ISRAEL = new Set(["aipac", "dmfi", "pro-israel-america"]);
const kindOf = ({ party, fromParty, lost }: FileMember): NewKind => party === "Democratic" ? fromParty === "Democratic" ? lost ? "beat" : "open" : "flip" : fromParty === "Democratic" ? "lost" : "red";

let all: readonly NewMember[] | undefined;
export function newMembers(): readonly NewMember[] {
  if (all) return all;
  const seats = new Map(seatFacts().map((seat) => [seat.id, seat]));
  return (all = (file.members as unknown as readonly FileMember[]).flatMap((row) => {
    const seat = seats.get(row.seat); if (!seat) return [];
    const race = row.party === "Democratic" ? raceForSeat(seat) : undefined, money = race?.candidates[0], person = row.party === "Democratic" ? endorsementsFor(seat)?.candidates[0] : undefined, note = "note" in row.primary ? row.primary.note : null;
    return [{
      seat, name: row.name, party: row.party, share: row.share, from: row.from, fromParty: row.fromParty, lost: row.lost ?? null, moved: row.won ?? null, kind: kindOf(row), primary: note === null ? row.primary as NewPrimary : null, note,
      outside: race ? { forThem: money?.forThem ?? 0, against: money?.against ?? 0, race: race.id } : null, left: person ? leftBackers(person) : [], unions: person ? unionBackers(person) : [], proIsrael: person ? backersIn(person, ({ id }) => PRO_ISRAEL.has(id)) : [],
    }];
  }));
}
export const newMemberFor = (id: string): NewMember | undefined => newMembers().find(({ seat }) => seat.id === id);

/** What became of the one before: "lost the primary", "won TX-37 instead". */
export const fateWords = ({ lost, moved }: Pick<NewMember, "lost" | "moved">): string => moved ? `won ${/-S\d$/.test(moved) ? "a Senate seat" : moved.endsWith("-Gov") ? "the governorship" : moved} instead` : lost === "primary" ? "lost the primary" : lost === "general" ? "lost in November" : "did not run for it again";
/** "32.7% of 24 candidates", "Nobody else ran". */
export function primaryWords({ primary, note }: Pick<NewMember, "primary" | "note">): string {
  if (!primary) return note ?? "No count";
  if (primary.running === 1 || primary.share === undefined) return "Nobody else ran";
  return `${primary.share.toFixed(1)}%${primary.oneBallot ? " on one ballot for every party" : primary.running === 2 ? " against one other" : ` of ${primary.running} candidates`}${primary.ranked ? ", after ranked choices were moved" : ""}${primary.runoff ? `, then ${primary.runoff.toFixed(1)}% in the runoff` : ""}`;
}

const SAFE = 20;
/** New House Democrats in districts Harris carried by 20 points or more, those with the smallest share of their primary first. */
export const safeNewcomers = (): readonly NewMember[] => newMembers().filter(({ seat, party }) => seat.chamber === "house" && party === "Democratic" && (seat.president?.margin ?? -100) >= SAFE)
  .sort((left, right) => (left.primary?.share ?? 100) - (right.primary?.share ?? 100) || left.seat.label.localeCompare(right.seat.label));
export const oldLines = (seat: SeatFacts): boolean => seat.chamber === "house" && seat.stateCode in HOUSE_LINES_CHANGED;

export const NEW_OFFICES = { house: "U.S. House", senate: "U.S. Senate", governor: "Governor" } as const;
export const NEW_SORTS = { seat: "State and district", primary: "Smallest share of their primary", outside: "Most outside money for them" } as const;
export const NEW_STATES = [...new Set((file.members as unknown as readonly FileMember[]).map(({ seat }) => seat.split("_")[2]!.toUpperCase()))].map((code) => [code, US_STATE_NAMES[code as keyof typeof US_STATE_NAMES]] as const).sort((left, right) => left[1].localeCompare(right[1]));
export interface NewQuery { readonly kind: string; readonly office: string; readonly state: string; readonly sort: string }
export function parseNewQuery(params: Readonly<Record<string, string | string[] | undefined>>): NewQuery {
  const one = (key: string, known: object): string => { const value = params[key]; return typeof value === "string" && Object.hasOwnProperty.call(known, value) ? value : ""; }, state = typeof params.state === "string" ? params.state.toUpperCase() : "";
  return { kind: one("kind", NEW_KINDS), office: one("office", NEW_OFFICES), state: NEW_STATES.some(([code]) => code === state) ? state : "", sort: one("sort", NEW_SORTS) || "seat" };
}
export function newQuerySearch(query: Partial<NewQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "sort" && value === "seat")) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
const OFFICE_ORDER = Object.keys(NEW_OFFICES);
export function findNewMembers({ kind, office, state, sort }: NewQuery): readonly NewMember[] {
  const names = new Intl.Collator("en-US", { numeric: true });
  const rank = (one: NewMember): number => sort === "primary" ? one.primary?.share ?? 101 : sort === "outside" ? -(one.outside?.forThem ?? -1) : 0;
  return newMembers().filter((one) => (kind === "" || one.kind === kind) && (office === "" || one.seat.chamber === office) && (state === "" || one.seat.stateCode === state))
    .sort((left, right) => rank(left) - rank(right) || OFFICE_ORDER.indexOf(left.seat.chamber) - OFFICE_ORDER.indexOf(right.seat.chamber) || names.compare(left.seat.label, right.seat.label));
}
export const newMembersCsv = (rows: readonly NewMember[]): string => toCsv([
  ["seat_id", "seat", "state", "office", "name", "party", "general_share_percent", "replaces", "replaces_party", "what_became_of_them", "primary_candidates", "primary_share_percent", "primary_runner_up", "runner_up_share_percent", "runoff_share_percent", "primary_note", "outside_money_for", "outside_money_against", "left_endorsers", "union_endorsers", "harris_minus_trump_2024"],
  ...rows.map((one) => [one.seat.id, one.seat.label, one.seat.stateCode, NEW_OFFICES[one.seat.chamber as keyof typeof NEW_OFFICES], one.name, one.party, one.share, one.from, one.fromParty, fateWords(one), one.primary?.running ?? null, one.primary?.share ?? null, one.primary?.next ?? null, one.primary?.nextShare ?? null, one.primary?.runoff ?? null, one.note ?? (one.primary?.oneBallot ? "One ballot for every party" : one.primary?.ranked ? "After ranked choices were moved" : null), one.outside?.forThem ?? null, one.outside?.against ?? null, one.left.map(({ endorser }) => endorser.name).join("; "), one.unions.map(({ endorser }) => endorser.name).join("; "), one.seat.president?.margin ?? null]),
]);
