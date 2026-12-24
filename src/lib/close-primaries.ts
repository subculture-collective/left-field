import file from "@/rapid-acquisition/close-primaries-checked.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { ballotName } from "./ballot-name";
import { toCsv } from "./polling/csv";
import { seatFacts, type SeatFacts } from "./seat-facts";
import { stateLegislativeSeatRecord, type SeatElection } from "./state-legislative-seat-record";

/**
 * Democrats in safe legislative seats who won their 2026 primary with under 60% of the vote.
 *
 * The rule picks the seats from the retained counts: a Democrat holds it, one seat was filled, the 2026 Democratic
 * primary had more than one candidate, the holder won it with less than 60% of the first round, and the last general was
 * won by 20 points or more. Where that general had no Republican it says little about the district, so a district Harris
 * lost or won by under 10 points is left off the list. What people found by reading about each race is kept apart, in
 * close-primaries-checked.json.
 */
export const CLOSE_BELOW = 60, SAFE_LEAD = 20, SAFE_FOR_HARRIS = 10;

/** One of six organizations that publish endorsements in a form that can be cited; see docs/data/close-primaries.md. */
export interface RunnerUpBacker { readonly name: string; readonly unit?: string; readonly kind: "endorsed" | "listed"; readonly quote: string; readonly url: string; readonly date?: string }
export interface Checked {
  readonly id: string; readonly checkedOn: string; /** The runner-up as reports name them, where the ballot differs. */ readonly called?: string;
  /** Whether the holder was already the member on primary day. */
  readonly member: boolean; readonly since?: string; readonly how?: "election" | "special election" | "appointment"; readonly note?: string; readonly sinceUrl?: string;
  readonly before?: Readonly<{ name: string; what: string }>;
  readonly backers: readonly RunnerUpBacker[]; readonly others?: readonly Readonly<{ name: string; url: string }>[];
  readonly about?: Readonly<{ text: string; url: string }>; readonly later?: Readonly<{ text: string; url: string; date?: string }>;
}
const CHECKED: ReadonlyMap<string, Checked> = new Map((file.seats as unknown as readonly Checked[]).map((one) => [one.id, one]));

export interface Runner { readonly name: string; readonly votes: number }
export interface ClosePrimary {
  readonly seat: SeatFacts; readonly date: string; readonly share: number; readonly votes: number; readonly running: number; readonly holder: Runner; readonly next: Runner; readonly nextShare: number;
  /** Votes between them in the round that settled it. */
  readonly lead: number;
  readonly runoff: Readonly<{ date: string; holder: Runner; next: Runner }> | null;
  readonly checked: Checked | null;
}
const standing = (election: SeatElection): readonly Runner[] => election.candidates.filter(({ writeIn }) => !writeIn).map(({ name, votes }) => ({ name: ballotName(name), votes: votes.value ?? 0 })).sort((left, right) => right.votes - left.votes);

const chosen = (seat: SeatFacts): boolean => (seat.chamber === "state_house" || seat.chamber === "state_senate") && seat.party === "Democratic" && seat.primary?.kind === "party_primary" && seat.primary.year === 2026 && seat.primary.contested && seat.primary.places === 1 && seat.primary.won === true
  && seat.primary.share !== null && seat.primary.share < CLOSE_BELOW && seat.general !== null && (seat.general.republicans === 0 || (seat.general.democraticMargin ?? -1) >= SAFE_LEAD);

const swing = ({ general, president }: SeatFacts): boolean => general?.republicans === 0 && president !== null && president.margin < SAFE_FOR_HARRIS;

let all: readonly ClosePrimary[] | undefined, safe: readonly ClosePrimary[] | undefined;
/** The same primaries with those in swing districts kept in: a seat's page has notes on either kind. */
function everyClosePrimary(): readonly ClosePrimary[] {
  return (all ??= seatFacts().filter(chosen).flatMap((seat) => {
    const primary = stateLegislativeSeatRecord(seat.id)?.lastPrimary.value; if (!primary) return [];
    const mine = primary.holder.value?.ballotName, runners = standing(primary), holder = runners.find(({ name }) => mine && name === ballotName(mine)) ?? runners[0]!, next = runners.find((one) => one !== holder); if (!next) return [];
    const known = CHECKED.get(seat.id), rival = known?.called ? { ...next, name: known.called } : next;
    const last = primary.runoff ? standing(primary.runoff) : null, first = last?.[0], second = last?.[1];
    const votes = runners.reduce((sum, one) => sum + one.votes, 0);
    return [{
      seat, date: primary.electionDate, share: seat.primary!.share!, votes, running: runners.length, holder, next: rival, nextShare: Math.round((1000 * next.votes) / votes) / 10,
      runoff: primary.runoff && first && second ? { date: primary.runoff.electionDate, holder: first, next: known?.called && second.name === next.name ? { ...second, name: known.called } : second } : null, lead: first && second ? first.votes - second.votes : holder.votes - next.votes, checked: known ?? null,
    }];
  }));
}
export const closePrimaries = (): readonly ClosePrimary[] => (safe ??= everyClosePrimary().filter(({ seat }) => !swing(seat)));
export const closePrimaryFor = (id: string): ClosePrimary | undefined => everyClosePrimary().find(({ seat }) => seat.id === id);

export const CLOSE_WHO = { member: "Already the member", new: "New to the seat" } as const;
export const CLOSE_SORTS = { votes: "Fewest votes apart", share: "Smallest share", harris: "Harris’s best districts", seat: "State and district" } as const;
export const closeStates = (): readonly (readonly [string, string])[] => [...new Set(closePrimaries().map(({ seat }) => seat.stateCode))].map((code) => [code, US_STATE_NAMES[code as keyof typeof US_STATE_NAMES]] as const).sort((left, right) => left[1].localeCompare(right[1]));
export interface CloseQuery { readonly state: string; readonly who: string; readonly sort: string }
export function parseCloseQuery(params: Readonly<Record<string, string | string[] | undefined>>): CloseQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "", state = one("state").toUpperCase(), who = one("who"), sort = one("sort");
  return { state: closeStates().some(([code]) => code === state) ? state : "", who: Object.keys(CLOSE_WHO).includes(who) ? who : "", sort: Object.keys(CLOSE_SORTS).includes(sort) ? sort : "votes" };
}
export function closeQuerySearch(query: Partial<CloseQuery>): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "sort" && value === "votes")) as [string, string][]);
  return params.size > 0 ? `?${params}` : "";
}
export function findClosePrimaries({ state, who, sort }: CloseQuery): readonly ClosePrimary[] {
  const names = new Intl.Collator("en-US", { numeric: true }), rank = (one: ClosePrimary): number => sort === "share" ? one.share : sort === "harris" ? -(one.seat.president?.margin ?? -999) : sort === "votes" ? one.lead : 0;
  return closePrimaries().filter(({ seat, checked }) => (state === "" || seat.stateCode === state) && (who === "" || checked !== null && checked.member === (who === "member"))).sort((left, right) => rank(left) - rank(right) || names.compare(left.seat.label, right.seat.label));
}
export const closeCsv = (rows: readonly ClosePrimary[]): string => toCsv([
  ["seat_id", "seat", "state", "holder", "member_on_primary_day", "in_office_since", "came_in_by", "primary_date", "candidates", "votes", "holder_votes", "holder_share_percent", "runner_up", "runner_up_votes", "runner_up_share_percent", "runoff_date", "runoff_holder_votes", "runoff_opponent", "runoff_opponent_votes", "votes_apart", "runner_up_backed_by", "last_general_democratic_margin", "republican_on_ballot", "harris_minus_trump_2024", "next_election", "about", "about_source", "since_then", "since_then_source"],
  ...rows.map(({ seat, checked, runoff, ...one }) => [seat.id, seat.label, seat.stateCode, seat.holder, checked ? checked.member ? "yes" : "no" : null, checked?.since ?? null, checked?.how ?? null, one.date, one.running, one.votes, one.holder.votes, one.share, one.next.name, one.next.votes, one.nextShare, runoff?.date ?? null, runoff?.holder.votes ?? null, runoff?.next.name ?? null, runoff?.next.votes ?? null, one.lead, checked?.backers.map(({ name }) => name).join("; ") ?? null, seat.general?.democraticMargin ?? null, seat.general?.republicans === 0 ? "no" : "yes", seat.president?.margin ?? null, seat.nextElection, checked?.about?.text ?? null, checked?.about?.url ?? null, checked?.later?.text ?? null, checked?.later?.url ?? null]),
]);
export const CLOSE_CHECKED_ON: string = file.checkedOn;
