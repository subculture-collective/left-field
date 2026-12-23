import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { castOn, CAST_WORDS, KEY_VOTES, membersVotes, type KeyVote, type MemberVotes } from "./key-votes";
import { toCsv } from "./polling/csv";

/** The list on /votes: who it shows, in what order, and as a file. */
export const VOTE_SORTS = { against: "Most often against the left", with: "Most often with the left", crossed: "Most often with the other party", safe: "Safest seats first" } as const;
export type VoteSort = keyof typeof VOTE_SORTS;
export const VOTE_PARTIES = { D: "Democrats", R: "Republicans" } as const;
export const VOTE_SEATS = { harris30: "Harris by 30 or more", harris20: "Harris by 20 or more", harris10: "Harris by 10 or more", close: "Within 10 points", trump: "Trump carried it" } as const;
export const VOTE_SIDES = { against: "Voted against the left", with: "Voted with the left", none: "Did not vote yes or no" } as const;
export interface VoteQuery { readonly party: keyof typeof VOTE_PARTIES; readonly chamber: "" | "house" | "senate"; readonly state: string; readonly seats: "" | keyof typeof VOTE_SEATS; readonly vote: string; readonly side: "" | keyof typeof VOTE_SIDES; readonly sort: "" | VoteSort }
type Params = Readonly<Record<string, string | string[] | undefined>>;

const has = <T extends object>(names: T, key: string): key is Extract<keyof T, string> => Object.keys(names).includes(key);
export const VOTE_STATES: readonly (readonly [string, string])[] = [...new Set(membersVotes().map(({ seat }) => seat.stateCode))].map((code) => [code, US_STATE_NAMES[code]!] as const).sort((left, right) => left[1].localeCompare(right[1]));
export const voteFor = (id: string): KeyVote | undefined => KEY_VOTES.find((vote) => vote.id === id);

export function parseVoteQuery(params: Params): VoteQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "";
  const party = one("party"), chamber = one("chamber"), state = one("state").toUpperCase(), seats = one("seats"), side = one("side"), sort = one("sort"), vote = voteFor(one("vote"));
  // A chosen vote settles whose vote it was and where it was held.
  return {
    party: vote ? vote.of : has(VOTE_PARTIES, party) ? party : "D", chamber: vote ? vote.chamber : chamber === "house" || chamber === "senate" ? chamber : "", state: VOTE_STATES.some(([code]) => code === state) ? state : "",
    seats: has(VOTE_SEATS, seats) ? seats : "", vote: vote?.id ?? "", side: vote && has(VOTE_SIDES, side) ? side : "", sort: has(VOTE_SORTS, sort) ? sort : "",
  };
}
export function voteQuerySearch(query: Partial<VoteQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "party" && (value === "D" || query.vote)) && !(key === "chamber" && query.vote)) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}

const lead = ({ seat }: MemberVotes): number | null => seat.president?.margin ?? null;
const SEATS: Readonly<Record<keyof typeof VOTE_SEATS, (margin: number) => boolean>> = { harris30: (margin) => margin >= 30, harris20: (margin) => margin >= 20, harris10: (margin) => margin >= 10, close: (margin) => Math.abs(margin) <= 10, trump: (margin) => margin < 0 };
const part = (row: MemberVotes, count: number): number => row.counted > 0 ? count / row.counted : -Infinity;
export function findVotes(query: VoteQuery): readonly MemberVotes[] {
  const value: (row: MemberVotes) => number = { against: (row: MemberVotes) => part(row, row.against), with: (row: MemberVotes) => part(row, row.counted - row.against), crossed: (row: MemberVotes) => row.crossedShare ?? -Infinity, safe: (row: MemberVotes) => { const margin = lead(row); return margin === null ? -Infinity : Math.abs(margin); } }[query.sort || (query.party === "R" ? "with" : "against")];
  return membersVotes().filter((row) => {
    const { seat } = row, margin = lead(row), cast = query.vote ? castOn(row, query.vote) : undefined;
    return row.side === query.party && (query.chamber === "" || seat.chamber === query.chamber) && (query.state === "" || seat.stateCode === query.state) && (query.seats === "" || (margin !== null && SEATS[query.seats](margin)))
      && (query.vote === "" || (cast !== undefined && cast.cast !== "-" && (query.side === "" || (query.side === "none" ? cast.left === null : cast.left === (query.side === "with")))));
  }).map((row) => ({ row, by: value(row) })).sort((left, right) => (left.by === right.by ? 0 : right.by - left.by) || right.row.counted - left.row.counted || left.row.seat.holder.localeCompare(right.row.seat.holder)).map(({ row }) => row);
}

export function votesCsv(rows: readonly MemberVotes[], query: VoteQuery): string {
  const votes = KEY_VOTES.filter(({ of, chamber }) => of === query.party && (query.chamber === "" || chamber === query.chamber));
  const header = ["seat_id", "seat", "member", "party", "harris_margin", "against_the_left", "votes_counted", "party_votes_with_the_other_party", "party_votes_cast", "with_the_other_party_percent", ...votes.map(({ date, bill, name, chamber, left }) => `${date} ${chamber} ${bill}: ${name} (left voted ${left === "y" ? "yes" : "no"})`)];
  return toCsv([header, ...rows.map((row) => [row.seat.id, row.seat.label, row.seat.holder, row.seat.party, lead(row)?.toFixed(1) ?? "", row.against, row.counted, row.crossed, row.partyVotes, row.crossedShare?.toFixed(1) ?? "", ...votes.map((vote) => { const cast = castOn(row, vote.id); return cast ? CAST_WORDS[cast.cast] : ""; })])]);
}
