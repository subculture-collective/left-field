import file from "@/rapid-acquisition/mid-term-entries.json";

import { fmtDay } from "./dates";
import type { SeatFacts } from "./seat-facts";

/**
 * How members who took their seat between regular elections won it. The last primary on file says nothing about them,
 * and the contest that chose them was often small: a "firehouse primary" is run by the party at a few places on one day.
 */
export type EntryKind = "firehouse" | "committee" | "open" | "runoff" | "special";
export interface EntryContest {
  readonly kind: EntryKind;
  readonly date: string;
  /** How many ran. */
  readonly running: number;
  /** The holder's votes and all votes; null where nobody printed a count. */
  readonly votes: number | null;
  readonly total: number | null;
  readonly next?: Readonly<{ name: string; votes: number | null }>;
  readonly source: Readonly<{ publisher: string; url: string }>;
  /** No other Democrat was on the ballot. */
  readonly alone?: boolean;
  readonly note?: string;
}
export interface MidTermEntry { readonly seat: string; readonly holder: string; readonly contests: readonly EntryContest[] }

const bySeat = new Map((file.entries as readonly MidTermEntry[]).map((entry) => [entry.seat, entry]));
export const MID_TERM_ENTRIES = file.entries as readonly MidTermEntry[];
/** Gone as soon as somebody else holds the seat. */
export const entryFor = (seat: Pick<SeatFacts, "id" | "holder">): MidTermEntry | null => { const found = bySeat.get(seat.id); return found?.holder === seat.holder ? found : null; };

/** Whether the party picked the holder itself, by meeting or by a primary of its own. */
export const chosenByParty = (seat: Pick<SeatFacts, "id" | "holder">): boolean => entryFor(seat)?.contests.some(({ kind }) => kind === "firehouse" || kind === "committee") ?? false;

const count = (value: number): string => value.toLocaleString("en-US");
const field = (running: number): string => running === 2 ? "" : ` in a field of ${["", "", "", "three", "four", "five", "six", "seven", "eight"][running] ?? running}`;
const result = ({ running, votes, total, next }: EntryContest): string => {
  if (votes === null || total === null) return `${field(running)}${total === null ? "" : `, ${count(total)} votes cast`}`;
  const ahead = next?.votes == null ? "" : votes >= next.votes ? `, ${count(votes - next.votes)} ahead of ${next.name}` : `, second to ${next.name}’s ${count(next.votes)}`;
  return ` with ${count(votes)} of ${count(total)} votes${ahead}${field(running)}`;
};
/** "won the Democratic firehouse primary on Dec 28, 2025 with 801 of 2,356 votes, 54 ahead of Joy McManus in a field of four". */
export function contestWords(contest: EntryContest): string {
  const { kind, date, votes, next } = contest, day = fmtDay(date);
  if (kind === "committee") return `was picked by a party meeting on ${day}${contest.running > 1 ? `, from ${["", "", "two", "three", "four", "five", "six"][contest.running] ?? contest.running} people` : ""}`;
  const name = { firehouse: "the Democratic firehouse primary", open: "the special election, open to every party,", runoff: "the runoff", special: "the special election" }[kind], through = kind === "open" && votes !== null && next?.votes != null && votes < next.votes;
  return `${through ? "reached the runoff of" : "won"} ${name} on ${day}${result(contest)}`;
}

/** The lead over the next one, in points, in the contest that chose the holder. */
const leadOf = ({ votes, total, next }: EntryContest): number | null => votes === null || !total || next?.votes == null ? null : (100 * (votes - next.votes)) / total;
/** Under ten points: the same line as for a member who won an open primary. */
const CLOSE_LEAD = 10;
export interface EntryTest { readonly test: "close" | "won" | "alone"; readonly text: string }
/**
 * What that contest says about how the holder stands with Democratic voters. A close one is an opening. One run by the
 * party, or without another Democrat, tested nothing, however large the lead.
 */
export function entryTest(seat: Pick<SeatFacts, "id" | "holder">): EntryTest | null {
  const entry = entryFor(seat);
  if (!entry) return null;
  const deciding = entry.contests.find(({ kind }) => kind === "runoff") ?? entry.contests[0]!, lead = leadOf(deciding), text = `${entry.holder} ${contestWords(deciding)}.`;
  if (deciding.kind === "committee" || deciding.alone) return { test: "alone", text: `${text} No other Democrat has run against them on a ballot.` };
  if (lead !== null && lead < CLOSE_LEAD) return { test: "close", text };
  return deciding.kind === "firehouse" ? { test: "alone", text: `${text} The party ran it at a few places, and no regular primary has tested them.` } : { test: "won", text };
}
