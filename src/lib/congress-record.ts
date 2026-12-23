import { MEMBER_RECORD_ISSUES, MEMBER_RECORDS_AS_OF, memberRecordFor, type MemberRecordRow } from "@/rapid-acquisition/member-records";

import { outcomeFor } from "./outcome-ledger-view";
import { getDefaultPriorityRepository } from "./priority-index-store";
import { answersForSeat, seatFacts, type SeatAnswer, type SeatFacts } from "./seat-facts";

/**
 * What each member of Congress signed, read across members. The seat page
 * shows one member's list; the finder, the brief and /congress compare them.
 *
 * "Not signed" means the bill was open to the member and their name is not on
 * it now. It is not a vote against it.
 */
export type Signed = "yes" | "no";

export interface SeatRecord {
  readonly record: MemberRecordRow;
  /** Bills signed in either Congress, of those that were open to the member. */
  readonly signed: number;
  readonly open: number;
}

const isFederal = (seat: Pick<SeatFacts, "chamber">): boolean => seat.chamber === "house" || seat.chamber === "senate";
/** Congress's own id for the member who holds the seat. */
export const holderId = (seat: SeatFacts): string | null => isFederal(seat) ? getDefaultPriorityRepository().getBrief(seat.id)?.bioguideId ?? null : null;

/** Null where the bill was never open to the member: another chamber's bill, or one from before they were sworn in. */
export function signedOn(record: MemberRecordRow, issueId: string): Signed | null {
  const congresses = record.issues.find((row) => row.issueId === issueId)?.congresses ?? [];
  if (congresses.some(({ status }) => status === "sponsored" || status === "cosponsored")) return "yes";
  return congresses.some(({ status }) => status === "not_signed" || status === "withdrew") ? "no" : null;
}
/** The day the member's name went on, when one is recorded. */
export function signedSince(record: MemberRecordRow, issueId: string): string | null {
  const dates = (record.issues.find((row) => row.issueId === issueId)?.congresses ?? []).flatMap((row) => row.status === "cosponsored" ? [row.date] : row.status === "sponsored" ? row.signatures.map(({ date }) => date) : []);
  return dates.sort()[0] ?? null;
}

const records = new Map<string, SeatRecord | null>();
export function recordForSeat(seat: SeatFacts): SeatRecord | null {
  const id = holderId(seat);
  if (id === null) return null;
  const known = records.get(id);
  if (known !== undefined) return known;
  const record = memberRecordFor(id), marks = record ? MEMBER_RECORD_ISSUES.map((issue) => signedOn(record, issue.id)) : [];
  const found = record ? { record, signed: marks.filter((mark) => mark === "yes").length, open: marks.filter((mark) => mark !== null).length } : null;
  records.set(id, found);
  return found;
}
export const signedShare = (seat: SeatFacts): number | null => { const found = recordForSeat(seat); return found && found.open > 0 ? found.signed / found.open : null; };

/** The holder resigned or died: Congress's own list no longer has them, and the record still names them until the next member is seated. */
export const leftCongress = (seat: SeatFacts): string | null => {
  const id = holderId(seat);
  return id !== null && !memberRecordFor(id) ? MEMBER_RECORDS_AS_OF : null;
};

const LEAVING = new Set(["incumbent_lost_primary", "incumbent_lost_general", "incumbent_ran_for_other_office", "open_seat_held", "open_seat_flipped"]);
/**
 * The holder lost, or did not run for this seat, in 2026. False again as soon as the record names the new member.
 * Who lost in November is not known here until Congress lists its new members.
 */
export function leavingCongress(seat: SeatFacts): boolean {
  const id = holderId(seat), outcome = id === null ? undefined : outcomeFor(seat.id);
  return id !== null && (leftCongress(seat) !== null || (outcome !== undefined && outcome.holderId === id && (LEAVING.has(outcome.outcome) || outcome.candidacy === "not_on_primary_ballot" || outcome.candidacy === "filed_for_other_office")));
}

const median = (values: readonly number[]): number | null => { const sorted = [...values].sort((left, right) => left - right); return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)]! : null; };
export const SAFE_MARGIN = 30;
const safe = (seat: SeatFacts): boolean => (seat.president?.margin ?? -Infinity) >= SAFE_MARGIN;

export interface Standing { readonly signed: number; readonly open: number; readonly middle: number; readonly peers: number; readonly safe: boolean }
/** A House Democrat beside the other House Democrats in districts as safe, as a count out of the same number of bills. */
export function standingAmongPeers(seat: SeatFacts, seats: readonly SeatFacts[] = seatFacts()): Standing | null {
  const found = recordForSeat(seat);
  if (!found || found.open === 0 || seat.chamber !== "house" || seat.party !== "Democratic" || !seat.president) return null;
  const shares = seats.filter((other) => other.chamber === "house" && other.party === "Democratic" && safe(other) === safe(seat)).flatMap((other) => signedShare(other) ?? []), middle = median(shares);
  return middle === null || shares.length < 10 ? null : { signed: found.signed, open: found.open, middle: Math.round(middle * found.open), peers: shares.length, safe: safe(seat) };
}
export function standingWords({ signed, open, middle, safe: inSafe }: Standing, holder: string): string {
  return `${holder} has signed ${signed} of the ${open} bills Left Field follows. The middle House Democrat in ${inSafe ? `a district Harris carried by ${SAFE_MARGIN} or more` : `a district Harris carried by less than ${SAFE_MARGIN}, or lost,`} has signed ${middle}.`;
}

export interface BillCount { readonly issue: (typeof MEMBER_RECORD_ISSUES)[number]; readonly democrats: Tally; readonly republicans: Tally; /** Democrats who have not signed in seats Harris carried by SAFE_MARGIN or more. */ readonly safeUnsigned: number }
interface Tally { readonly signed: number; readonly unsigned: number }
export function billCounts(seats: readonly SeatFacts[] = seatFacts()): BillCount[] {
  const rows = seats.flatMap((seat) => { const found = recordForSeat(seat); return found ? [{ seat, record: found.record }] : []; });
  return MEMBER_RECORD_ISSUES.map((issue) => {
    const marks = rows.map(({ seat, record }) => ({ seat, mark: signedOn(record, issue.id) }));
    const tally = (party: SeatFacts["party"]): Tally => { const own = marks.filter(({ seat }) => seat.party === party); return { signed: own.filter(({ mark }) => mark === "yes").length, unsigned: own.filter(({ mark }) => mark === "no").length }; };
    return { issue, democrats: tally("Democratic"), republicans: tally("Republican"), safeUnsigned: marks.filter(({ seat, mark }) => mark === "no" && seat.party === "Democratic" && safe(seat)).length };
  });
}

export interface Gap { readonly seat: SeatFacts; readonly answer: SeatAnswer }
const WAGE_BILL = "raise-the-wage";
/** Members whose own voters backed a higher minimum wage and who have not signed the federal bill to raise it. */
export function wageGaps(seats: readonly SeatFacts[] = seatFacts()): Gap[] {
  return seats.flatMap((seat): Gap[] => {
    const found = recordForSeat(seat);
    if (!found || signedOn(found.record, WAGE_BILL) !== "no" || leavingCongress(seat)) return [];
    const answer = answersForSeat(seat).filter(({ question, share }) => share > 50 && WAGE_QUESTIONS.has(question.id)).sort((left, right) => right.share - left.share)[0];
    return answer ? [{ seat, answer }] : [];
  }).sort((left, right) => right.answer.share - left.answer.share || (left.seat.label < right.seat.label ? -1 : 1));
}
/** Ballot questions that set or defended a minimum wage. The others under "Wages and unions" are about unions. */
export const WAGE_QUESTIONS: ReadonlySet<string> = new Set(["AK-2024-1", "AZ-2024-138", "CA-2024-32", "MA-2024-5", "MO-2024-a", "NE-2022-433", "NV-2022-2"]);
