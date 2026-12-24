import departures from "@/rapid-acquisition/announced-departures.json";
import limits from "@/rapid-acquisition/open-seats.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { outcomeFor } from "./outcome-ledger-view";
import { seatAt, type RacePlace } from "./race-seats";
import { toCsv } from "./polling/csv";
import { holderPersonId, seatFacts, type SeatFacts } from "./seat-facts";
import { specialElections, type Successor } from "./special-elections";

/**
 * Seats whose next regular election will have no incumbent, because the
 * holder's term limit runs out or because they have said they are leaving.
 *
 * Term limits come from scripts/build-open-seats.py, which matches each limit
 * to the holder's own id: once someone else holds the seat, its line no longer
 * applies. Announced departures are entered by hand with the report they rest on.
 */
type Basis = "list" | "worked";
interface StateRule { readonly rule: string; readonly url: string; readonly note?: string; readonly lists: Readonly<Record<string, string>>; readonly pages: Readonly<Record<string, string>> }
export const LIMIT_RULES = limits.states as unknown as Readonly<Record<string, StateRule>>;
export const OPEN_SEATS_READ = limits.read;

export interface TermLimit { readonly since: number | null; readonly barredFrom: number; readonly basis: Basis }
export interface OpenSeat {
  readonly seat: SeatFacts;
  readonly year: number;
  readonly kind: "limit" | "leaving";
  readonly why: string;
  readonly source: Readonly<{ label: string; url: string }>;
  /** The day of the report that the holder is leaving; null for a term limit worked out from the rules. */
  readonly announced: string | null;
  /** True when the 2026 result for the seat is not in yet, so its holder may already be on the way out. */
  readonly resultPending: boolean;
}

const LOST = new Set(["incumbent_lost_primary", "incumbent_lost_general", "incumbent_ran_for_other_office", "open_seat_held", "open_seat_flipped", "seat_changed_hands"]);
const byId = new Map((limits.holders as unknown as readonly (readonly [string, string, number | null, number, Basis])[]).map(([id, ...rest]) => [id, rest] as const));

/** The holder's own term limit, while they still hold the seat and did not lose it or give it up in 2026. */
export function termLimitFor(seat: SeatFacts): TermLimit | null {
  const found = byId.get(seat.id), person = found && holderPersonId(seat.id);
  if (!found || person !== found[0]) return null;
  const outcome = outcomeFor(seat.id);
  if (outcome && outcome.holderId === person && LOST.has(outcome.outcome)) return null;
  return { since: found[1], barredFrom: found[2], basis: found[3] };
}

const chamberKey = (seat: SeatFacts): string => `${seat.stateCode}-${seat.chamber === "state_house" ? "H" : "S"}`;
/** Where a state publishes one list for both chambers, it is kept under the state's code. */
export const limitSource = (seat: SeatFacts, basis: Basis): Readonly<{ label: string; url: string }> => {
  const rule = LIMIT_RULES[seat.stateCode]!, own = rule.lists[chamberKey(seat)] ?? rule.lists[seat.stateCode];
  return basis === "list" && own ? { label: "The state’s list", url: own } : { label: "Worked out", url: rule.pages[chamberKey(seat)] ?? rule.url };
};

/** Both chambers count together here, so a member can run out of time soon after changing chambers. */
const COMBINED = new Set(["AR", "CA", "OK"]);
const limitWords = (seat: SeatFacts, { since, barredFrom }: TermLimit): string => since === null ? "Term limit." : `Term limit. ${COMBINED.has(seat.stateCode) && barredFrom - since < 12 ? `In this chamber since ${since}, and years in the other one count too.` : `In this chamber since ${since}.`}`;

type Departure = RacePlace & Readonly<{ why: string; limit?: boolean; /** Already chosen to serve the rest of the term. */ successor?: Successor; source: Readonly<{ publisher: string; title: string; date: string; url: string }> }>;
let saying: ReadonlyMap<string, Departure> | undefined;
function announced(): ReadonlyMap<string, Departure> {
  return (saying ??= new Map((departures.departures as readonly Departure[]).flatMap((one) => { const seat = seatAt(one); return seat ? [[seat.id, one] as const] : []; })));
}
export const successorFor = (seatId: string): Successor | null => announced().get(seatId)?.successor ?? null;

let all: readonly OpenSeat[] | undefined;
/** Every seat with no incumbent next time. A seat that a special election fills first is left out: whoever wins it can run again. */
export function openSeats(): readonly OpenSeat[] {
  if (all) return all;
  const said = announced(), filling = new Set(specialElections().flatMap(({ seat }) => seat ? [seat.id] : []));
  return (all = seatFacts().flatMap((seat): OpenSeat[] => {
    if (seat.nextElection === null || filling.has(seat.id)) return [];
    const left = said.get(seat.id), limit = termLimitFor(seat), barred = limit !== null && seat.nextElection >= limit.barredFrom;
    if (!left && !barred) return [];
    const base = { seat, year: seat.nextElection, announced: left?.source.date ?? null, resultPending: outcomeFor(seat.id)?.outcome === "unknown" };
    if (left) return [{ ...base, resultPending: false, kind: left.limit ? "limit" : "leaving", why: left.why, source: { label: left.source.publisher, url: left.source.url } }];
    return [{ ...base, kind: "limit", why: limitWords(seat, limit!), source: limitSource(seat, limit!.basis) }];
  }));
}
let bySeat: ReadonlyMap<string, OpenSeat> | undefined;
export const openSeatFor = (seatId: string): OpenSeat | null => (bySeat ??= new Map(openSeats().map((one) => [one.seat.id, one]))).get(seatId) ?? null;

export const OPEN_SORTS = { harris: "Harris’s largest leads", close: "Closest for president", soon: "Soonest election", state: "State and district" } as const;
export const OPEN_PARTIES = { D: "Democrats", R: "Republicans", all: "Anyone" } as const;
export const OPEN_LEANS = { harris30: "Harris by 30 or more", harris10: "Harris by 10 or more", harris: "Harris carried it", close: "Within 10 points", trump: "Trump carried it" } as const;
export const OPEN_CHAMBERS = { federal: "Congress", governor: "Governor", state_house: "State House", state_senate: "State Senate" } as const;
export interface OpenQuery { readonly year: string; readonly state: string; readonly chamber: "" | keyof typeof OPEN_CHAMBERS; readonly party: keyof typeof OPEN_PARTIES; readonly lean: "" | keyof typeof OPEN_LEANS; readonly sort: keyof typeof OPEN_SORTS }
type Params = Readonly<Record<string, string | string[] | undefined>>;

const has = <T extends object>(names: T, key: string): key is Extract<keyof T, string> => Object.keys(names).includes(key);
export const openYears = (): readonly number[] => [...new Set(openSeats().map(({ year }) => year))].sort();
export const openStates = (): readonly (readonly [string, string])[] => [...new Set(openSeats().map(({ seat }) => seat.stateCode))].map((code) => [code, US_STATE_NAMES[code]!] as const).sort((left, right) => left[1].localeCompare(right[1]));
/** With no year chosen the list stops at 2028. */
const THROUGH = 2028;

export function parseOpenQuery(params: Params): OpenQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "";
  const year = one("year"), state = one("state").toUpperCase(), chamber = one("chamber"), party = one("party"), lean = one("lean"), sort = one("sort");
  return { year: openYears().includes(Number(year)) ? year : "", state: openStates().some(([code]) => code === state) ? state : "", chamber: has(OPEN_CHAMBERS, chamber) ? chamber : "", party: has(OPEN_PARTIES, party) ? party : "D", lean: has(OPEN_LEANS, lean) ? lean : "", sort: has(OPEN_SORTS, sort) ? sort : "harris" };
}
export function openQuerySearch(query: Partial<OpenQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "party" && value === "D") && !(key === "sort" && value === "harris")) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}

const margin = ({ seat }: OpenSeat): number | null => seat.president?.margin ?? null;
const leans = (one: OpenSeat, lean: OpenQuery["lean"]): boolean => {
  const value = margin(one);
  if (lean === "") return true;
  return value !== null && { harris30: value >= 30, harris10: value >= 10, harris: value > 0, close: Math.abs(value) <= 10, trump: value < 0 }[lean];
};
export function findOpenSeats(query: OpenQuery, rows: readonly OpenSeat[] = openSeats()): readonly OpenSeat[] {
  const by = (one: OpenSeat): number => { const value = margin(one); return query.sort === "state" ? 0 : query.sort === "soon" ? one.year * 1000 - (value ?? -999) : value === null ? Infinity : query.sort === "close" ? Math.abs(value) : -value; };
  return rows.filter((one) => (query.year ? one.year === Number(query.year) : one.year <= THROUGH) && (query.state === "" || one.seat.stateCode === query.state)
    && (query.chamber === "" || (query.chamber === "federal" ? one.seat.chamber === "house" || one.seat.chamber === "senate" : one.seat.chamber === query.chamber))
    && (query.party === "all" || one.seat.party === (query.party === "D" ? "Democratic" : "Republican")) && leans(one, query.lean))
    .map((one) => ({ one, at: by(one) })).sort((left, right) => (left.at === right.at ? 0 : left.at - right.at) || left.one.seat.label.localeCompare(right.one.seat.label, "en", { numeric: true })).map(({ one }) => one);
}

export function openSeatsCsv(rows: readonly OpenSeat[]): string {
  const header = ["seat_id", "seat", "state", "chamber", "year", "holder", "party", "why", "basis", "result_2026_pending", "harris_margin_2024", "last_general_democratic_margin", "last_primary_votes", "priority_rank", "source"];
  const lines = rows.map((one) => [one.seat.id, one.seat.label, one.seat.stateCode, one.seat.chamber, one.year, one.seat.holder, one.seat.party, one.why, one.kind === "leaving" ? "announced" : one.source.label === "Worked out" ? "worked out from the year first elected" : "the state’s own list or law", one.resultPending ? "yes" : "no", margin(one)?.toFixed(1) ?? "", one.seat.general?.democraticMargin?.toFixed(1) ?? "", one.seat.primary?.totalVotes ?? "", one.seat.rank ?? "", one.source.url]);
  return toCsv([header, ...lines]);
}
