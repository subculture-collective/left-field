import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { largestPlaces, type LargestPlace } from "./district-areas";
import { filingCalendar, type FilingEntry } from "./filing-calendar";
import type { PriorityChamber } from "./house-priority-index";
import { issueResults, type IssueResult } from "./issue-results";
import { nextHolder } from "./next-holder";
import { registeredFor, type RegisteredCandidate } from "./registered-candidates";
import { CHAMBER_NAMES, seatFacts, type SeatFacts } from "./seat-facts";
import { partyPrimaryShare } from "./seat-finder";

/** Everything the site knows about one state, gathered for a chapter or a client that works there. */
export const STATE_CODES: readonly string[] = Object.keys(US_STATE_NAMES).sort((left, right) => US_STATE_NAMES[left]!.localeCompare(US_STATE_NAMES[right]!));
const CHAMBERS: readonly PriorityChamber[] = ["senate", "house", "governor", "state_senate", "state_house"];

export interface OfficeSummary {
  readonly chamber: PriorityChamber;
  readonly name: string;
  readonly seats: number;
  readonly democratic: number;
  readonly republican: number;
  readonly other: number;
  /** Democratic holders with a retained primary, and how many of them had an opponent. */
  readonly primaries: number;
  readonly opposed: number;
  /** How many won a primary of their own party with under 60%. Null where every party's candidates share one primary ballot. */
  readonly under60: number | null;
  /** Republican-held seats in districts Harris carried. */
  readonly crossed: number;
  /** The middle contested Democratic primary's votes, halved and one more. Null below five of them. */
  readonly votesToWin: number | null;
  readonly contests: number;
}
const FEWEST_CONTESTS = 5;
const middle = (values: readonly number[]): number => [...values].sort((left, right) => left - right)[Math.floor(values.length / 2)]!;

export function summariseOffice(chamber: PriorityChamber, seats: readonly SeatFacts[]): OfficeSummary {
  const held = (party: SeatFacts["party"]) => seats.filter((seat) => seat.party === party), democrats = held("Democratic"), primaries = democrats.filter(({ primary }) => primary !== null);
  const sizes = democrats.flatMap(({ primary }) => primary?.kind === "party_primary" && primary.contested && primary.places === 1 && primary.totalVotes ? [primary.totalVotes] : []);
  return {
    chamber, name: CHAMBER_NAMES[chamber], seats: seats.length, democratic: democrats.length, republican: held("Republican").length, other: held("Other").length,
    primaries: primaries.length, opposed: primaries.filter(({ primary }) => primary!.contested).length, under60: primaries.length > 0 && !primaries.some(({ primary }) => primary!.kind === "party_primary") ? null : democrats.filter((seat) => (partyPrimaryShare(seat) ?? 100) < 60).length,
    crossed: held("Republican").filter(({ president }) => (president?.margin ?? 0) > 0).length, contests: sizes.length, votesToWin: sizes.length >= FEWEST_CONTESTS ? Math.floor(middle(sizes) / 2) + 1 : null,
  };
}

/** Ten points of the 2024 presidential margin, with the legislative seats inside it. */
export interface MarginBand { readonly from: number; readonly to: number; readonly democratic: number; readonly republican: number; readonly other: number }
const BAND = 10, WIDEST = 60;
export interface MarginBands { readonly bands: readonly MarginBand[]; readonly placed: number; readonly missing: number }
/** Bands run from Trump's best to Harris's; the first and last hold everything beyond 50 points. A tie counts with Harris. */
export function marginBands(seats: readonly SeatFacts[]): MarginBands {
  const rows = Array.from({ length: (2 * WIDEST) / BAND }, (_, index) => ({ from: -WIDEST + index * BAND, to: -WIDEST + (index + 1) * BAND, democratic: 0, republican: 0, other: 0 }));
  let placed = 0;
  for (const { president, party } of seats) {
    if (!president) continue;
    const row = rows[Math.min(rows.length - 1, Math.max(0, Math.floor((president.margin + WIDEST) / BAND)))]!;
    row[party === "Democratic" ? "democratic" : party === "Republican" ? "republican" : "other"]++; placed++;
  }
  return { bands: rows, placed, missing: seats.length - placed };
}

export interface StateOverview {
  readonly code: string;
  readonly name: string;
  readonly seats: readonly SeatFacts[];
  readonly offices: readonly OfficeSummary[];
  readonly legislature: MarginBands;
  /** The highest-ranked seats, best first, among those in the upper half of the country's scores. */
  readonly leads: readonly SeatFacts[];
  readonly unranked: number;
  /** Seats that would lead the list had somebody new not won them in 2026: the score describes whoever is leaving. */
  readonly replaced: number;
  readonly registered: readonly Readonly<{ seat: SeatFacts; people: readonly RegisteredCandidate[] }>[];
  readonly filings: readonly FilingEntry[];
  readonly issues: readonly IssueResult[];
  readonly counties: readonly LargestPlace[];
  readonly communities: readonly LargestPlace[];
}

let byState: ReadonlyMap<string, readonly SeatFacts[]> | undefined;
export function seatsOfState(code: string): readonly SeatFacts[] {
  if (!byState) { const out = new Map<string, SeatFacts[]>(); for (const seat of seatFacts()) { const list = out.get(seat.stateCode); if (list) list.push(seat); else out.set(seat.stateCode, [seat]); } byState = out; }
  return byState.get(code) ?? [];
}
export const officesOf = (code: string): OfficeSummary[] => CHAMBERS.flatMap((chamber) => { const seats = seatsOfState(code).filter((seat) => seat.chamber === chamber); return seats.length ? [summariseOffice(chamber, seats)] : []; });

const LEADS = 10, PLACES = 10;
let half: number | undefined;
/** The rank halfway down the country's list. A seat below it is not somewhere to look first, however thin its state's list. */
const upperHalf = (): number => (half ??= seatFacts().filter(({ rank }) => rank !== null).length / 2);
export function stateOverview(code: string): StateOverview | null {
  const name = Object.prototype.hasOwnProperty.call(US_STATE_NAMES, code) ? US_STATE_NAMES[code]! : null;
  if (!name) return null;
  const seats = seatsOfState(code), legislature = seats.filter(({ chamber }) => chamber === "state_house" || chamber === "state_senate"), high = seats.filter(({ rank }) => rank !== null && rank <= upperHalf());
  return {
    code, name, seats, offices: officesOf(code), legislature: marginBands(legislature),
    unranked: seats.filter(({ rank }) => rank === null).length, replaced: high.filter((seat) => nextHolder(seat).isNew).length, leads: high.filter((seat) => !nextHolder(seat).isNew).sort((left, right) => left.rank! - right.rank! || left.label.localeCompare(right.label)).slice(0, LEADS),
    registered: seats.flatMap((seat) => { const people = registeredFor(seat)?.candidates.filter(({ standing }) => standing === null) ?? []; return people.length ? [{ seat, people }] : []; }).sort((left, right) => right.people.filter(({ active }) => active).length - left.people.filter(({ active }) => active).length || left.seat.label.localeCompare(right.seat.label)),
    filings: filingCalendar().filter(({ stateCode }) => stateCode === code), issues: issueResults().filter(({ question }) => question.stateCode === code),
    counties: largestPlaces(code, "county", PLACES), communities: largestPlaces(code, "community", PLACES),
  };
}
