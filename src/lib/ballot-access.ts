import file from "@/rapid-acquisition/ballot-access.json";
import { filingFor } from "@/rapid-acquisition/filing-deadlines";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { daysUntil, filingEntryFor, type FilingEntry } from "./filing-calendar";
import type { PriorityChamber } from "./house-priority-index";
import { toCsv } from "./polling/csv";
import { CHAMBER_NAMES, seatFacts } from "./seat-facts";

/** What a Democrat has to hand in to be on a state's primary ballot, read from state laws and guides by hand. */
export type BallotRoute = "signatures" | "fee" | "either" | "both" | "convention" | "declaration";
export const ROUTE_NAMES: Readonly<Record<BallotRoute, string>> = {
  declaration: "A form and nothing else", fee: "A fee", either: "A fee or signatures", signatures: "Signatures", both: "Signatures and a fee", convention: "A party convention or signatures",
};
export interface Signatures {
  /** The fewest that count. Null when the law gives a share and not a number. */ readonly min?: number; readonly max?: number;
  /** The most the law can ask for, where it says "a number or a share, whichever is less". */ readonly cap?: number;
  /** How the number is worked out, or where the signatures have to come from. */ readonly rule?: string; readonly who: string;
}
export interface BallotFee { readonly dollars?: number; readonly rule?: string }
export interface BallotPage { readonly url: string; readonly quotes: readonly string[] }
interface Said { readonly text: string; readonly sources: readonly number[] }
interface OfficeFile { readonly route: BallotRoute; readonly signatures: Signatures | null; readonly fee: BallotFee | null; readonly note: string | null; readonly from: string; readonly sources: readonly number[] }
interface StateFile {
  readonly offices: Readonly<Partial<Record<PriorityChamber, OfficeFile>>>; readonly collect: Said | null; readonly party: Said | null;
  readonly live: Readonly<Partial<Record<PriorityChamber, Said>>>; readonly gaps: readonly string[]; readonly pages: readonly BallotPage[];
}
const STATES = file.states as unknown as Readonly<Record<string, StateFile>>;
export const BALLOT_CHECKED_ON = file.checkedOn;

export interface BallotRule extends Omit<OfficeFile, "sources"> {
  readonly stateCode: string; readonly chamber: PriorityChamber;
  /** The first day signatures count. */ readonly collect: string | null;
  /** How long a candidate has to have been a Democrat. */ readonly party: string | null;
  /** Age and residence. */ readonly who: string; readonly gaps: readonly string[]; readonly pages: readonly BallotPage[];
}
/** The Constitution sets these and a state may not add to them. */
const CONGRESS = { house: "At least 25, a citizen for seven years, and living in the state on election day. A member of the House does not have to live in the district.", senate: "At least 30, a citizen for nine years, and living in the state on election day." } as const;
export function ballotRule(stateCode: string, chamber: PriorityChamber): BallotRule | null {
  const state = STATES[stateCode], office = state?.offices[chamber];
  if (!state || !office) return null;
  const { sources, ...rest } = office, live = state.live[chamber], uses = office.signatures !== null, cited = new Set([...sources, ...(uses ? state.collect?.sources ?? [] : []), ...(state.party?.sources ?? []), ...(live?.sources ?? [])]);
  return {
    ...rest, stateCode, chamber, collect: uses ? state.collect?.text ?? null : null, party: state.party?.text ?? null, gaps: state.gaps, pages: state.pages.filter((_, index) => cited.has(index)),
    who: chamber === "house" || chamber === "senate" ? CONGRESS[chamber] : live?.text ?? "The state constitution sets the age and residence. Left Field has not read it for this office.",
  };
}
export const BALLOT_STATES = Object.keys(STATES);

/* ---------- in words ---------- */
const whole = (value: number): string => value.toLocaleString("en-US");
export const feeAmount = (dollars: number): string => dollars.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(dollars) ? 0 : 2 });
/** "1,000 to 1,250", "up to 1,250", or null when the law gives only a share. */
export const signatureCount = ({ min, max, cap }: Signatures): string | null => min !== undefined ? max !== undefined ? `${whole(min)} to ${whole(max)}` : whole(min) : cap !== undefined ? `up to ${whole(cap)}` : null;
const signed = (signatures: Signatures): string => {
  const { min, rule, who } = signatures, count = signatureCount(signatures);
  return `${count === null ? "" : `${count} `}signatures from ${who}${min !== undefined && rule ? ` (${rule})` : ""}`;
};
const fee = ({ dollars, rule }: BallotFee): string => dollars !== undefined ? `a fee of ${feeAmount(dollars)}` : `a fee: ${rule ?? "the amount is not published"}`;
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const stop = (text: string): string => text.endsWith(".") ? text : `${text}.`;
/** What to hand in, in a sentence or two. */
export function ballotWords({ route, signatures, fee: due }: Pick<BallotRule, "route" | "signatures" | "fee">): string {
  const names = signatures ? signed(signatures) : "", pay = due ? fee(due) : "", number = signatures?.rule && signatures.min === undefined ? ` How many: ${stop(signatures.rule)}` : "";
  if (route === "declaration") return "A declaration of candidacy. There is no fee and no petition.";
  if (route === "fee") return stop(capital(pay));
  if (route === "signatures") return `${stop(capital(names))}${number}`;
  if (route === "convention") return `Enough of the vote at the party’s convention, or ${stop(names)}${number}${pay && ` Either way, ${stop(pay)}`}`;
  if (route === "both") return `${capital(names)}, and ${stop(pay)}${number}`;
  // A fee without a set amount is described at length, so it goes last.
  return due?.dollars === undefined ? `${capital(names)}, or ${stop(pay)}${number}` : `${capital(pay)}, or ${stop(names)}${number}`;
}

/** Signatures to plan for. Both the cushion and the pace are guesses, and are shown as guesses. */
export const CUSHION = 1.5, SIGNATURES_AN_HOUR = 10;
export interface PetitionGoal { readonly needed: number; /** True when `needed` is the most the law can ask for. */ readonly atMost: boolean; readonly collect: number; readonly hours: number }
export function petitionGoal(rule: Pick<BallotRule, "signatures"> | null): PetitionGoal | null {
  const needed = rule?.signatures?.min ?? rule?.signatures?.cap;
  if (needed === undefined || needed < 20) return null;
  const collect = Math.min(rule!.signatures!.max ?? Infinity, Math.ceil((needed * CUSHION) / 10) * 10);
  return { needed, atMost: rule!.signatures!.min === undefined, collect, hours: Math.ceil(collect / SIGNATURES_AN_HOUR) };
}

/* ---------- for a seat ---------- */
type Seat = Readonly<{ stateCode: string; chamber: PriorityChamber; nextElection: number | null }>;
export const ballotRuleFor = ({ stateCode, chamber }: Seat): BallotRule | null => ballotRule(stateCode, chamber);
/** Whether the seat's own filing guide already says what to hand in for its next election. */
export const guideCovers = ({ stateCode, chamber, nextElection }: Seat): boolean => nextElection !== null && filingFor(stateCode, chamber, nextElection) !== null;
export const ballotHref = (stateCode: string, chamber: PriorityChamber): string => `/ballot-access?office=${chamber}#${stateCode}`;

/* ---------- the list ---------- */
export const BALLOT_SORTS = { name: "State", signatures: "Most signatures", fee: "Largest fee", soon: "Filing closes soonest" } as const;
export type BallotSort = keyof typeof BALLOT_SORTS;
export interface BallotQuery { readonly office: PriorityChamber; readonly route: "" | BallotRoute; readonly sort: BallotSort }
const has = <T extends object>(names: T, key: unknown): key is Extract<keyof T, string> => typeof key === "string" && Object.keys(names).includes(key);
export const parseBallotQuery = ({ office, route, sort }: Readonly<Record<string, string | string[] | undefined>>): BallotQuery => ({ office: has(CHAMBER_NAMES, office) ? office : "house", route: has(ROUTE_NAMES, route) ? route : "", sort: has(BALLOT_SORTS, sort) ? sort : "name" });
export function ballotQuerySearch({ office, route, sort }: Partial<BallotQuery>): string {
  const params = new URLSearchParams(Object.entries({ office: office === "house" ? "" : office, route, sort: sort === "name" ? "" : sort }).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return params.size > 0 ? `?${params}` : "";
}

export interface BallotRow { readonly rule: BallotRule; readonly stateName: string; /** The next time the office is on the ballot, as far as its seats say. */ readonly year: number | null; readonly filing: FilingEntry | null }
/** The first election for this office in the state that candidates can still file for. */
function nextRace(stateCode: string, chamber: PriorityChamber, now: Date): Pick<BallotRow, "year" | "filing"> {
  const years = [...new Set(seatFacts().filter((seat) => seat.stateCode === stateCode && seat.chamber === chamber).flatMap(({ nextElection }) => nextElection ?? []))].sort();
  for (const year of years) {
    const filing = filingEntryFor({ stateCode, chamber, nextElection: year });
    if (!filing?.deadline.date || daysUntil(filing.deadline.date, now) >= 0) return { year, filing };
  }
  return { year: null, filing: null };
}
const largest = (rule: BallotRule): number => rule.signatures?.min ?? rule.signatures?.cap ?? -1;
export function findBallot({ office, route, sort }: BallotQuery, now: Date): readonly BallotRow[] {
  const rows = BALLOT_STATES.flatMap((code): BallotRow[] => { const rule = ballotRule(code, office); return rule && (route === "" || rule.route === route) ? [{ rule, stateName: US_STATE_NAMES[code]!, ...nextRace(code, office, now) }] : []; });
  const value: Readonly<Record<BallotSort, (row: BallotRow) => number>> = { name: () => 0, signatures: ({ rule }) => -largest(rule), fee: ({ rule }) => -(rule.fee?.dollars ?? -1), soon: ({ filing }) => filing?.deadline.date ? Date.parse(filing.deadline.date) : Number.MAX_SAFE_INTEGER };
  return rows.sort((left, right) => value[sort](left) - value[sort](right) || left.stateName.localeCompare(right.stateName));
}
export const routeCounts = (office: PriorityChamber): Readonly<Record<BallotRoute, number>> => {
  const counts: Record<BallotRoute, number> = { declaration: 0, fee: 0, either: 0, signatures: 0, both: 0, convention: 0 };
  for (const code of BALLOT_STATES) { const rule = ballotRule(code, office); if (rule) counts[rule.route] += 1; }
  return counts;
};

/** Every state and office, one row each. */
export function ballotCsv(): string {
  const offices = Object.keys(CHAMBER_NAMES) as PriorityChamber[], header = ["state", "office", "what_it_takes", "signatures_minimum", "signatures_maximum", "signatures_at_most_when_a_share_applies", "signatures_rule", "who_may_sign", "first_day_to_collect", "fee_dollars", "fee_rule", "notes", "party_rule", "age_and_residence", "not_settled", "taken_from", "sources", "checked_on"];
  return toCsv([header, ...BALLOT_STATES.flatMap((code) => offices.flatMap((office) => {
    const rule = ballotRule(code, office);
    return rule ? [[code, CHAMBER_NAMES[office], ROUTE_NAMES[rule.route], rule.signatures?.min ?? null, rule.signatures?.max ?? null, rule.signatures?.cap ?? null, rule.signatures?.rule ?? null, rule.signatures?.who ?? null, rule.collect, rule.fee?.dollars ?? null, rule.fee?.rule ?? null, rule.note, rule.party, rule.who, rule.gaps.join(" "), rule.from, rule.pages.map(({ url }) => url).join(" "), BALLOT_CHECKED_ON]] : [];
  }))]);
}
