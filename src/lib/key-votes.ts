import file from "@/rapid-acquisition/key-votes.json";

import { holderId } from "./congress-record";
import { middleOf } from "./member-money";
import { seatFacts, type SeatFacts } from "./seat-facts";

/** How members of Congress voted: a hand-picked list of votes, and how often each votes with the other party. */
export type Cast = "y" | "n" | "p" | "a" | "-";
export const CAST_WORDS: Readonly<Record<Cast, string>> = { y: "Yes", n: "No", p: "Present", a: "Did not vote", "-": "Not in office" };
type Counts = readonly [yes: number, no: number, present: number, absent: number];
export interface KeyVote {
  readonly id: string; readonly chamber: "house" | "senate"; /** The party this vote split, or whose members it tells apart. */ readonly of: "D" | "R";
  readonly topic: keyof typeof VOTE_TOPICS; readonly date: string; readonly congress: number; readonly bill: string; readonly url: string; readonly name: string; readonly did: string; readonly left: "y" | "n"; readonly counts: Readonly<Record<"D" | "R" | "O", Counts>>;
}
export const VOTE_TOPICS = { war: "War and Israel", immigration: "Immigration", money: "Business and trade", work: "Work", health: "Health care and budgets", police: "Police and surveillance", speech: "Politics and speech" } as const;
export const KEY_VOTES = file.votes as unknown as readonly KeyVote[];
export const VOTES_THROUGH = file.through;
export const LEFT_MEMBERS: Readonly<Record<"house" | "senate", readonly string[]>> = file.left;

const MEMBERS = file.members as unknown as Readonly<Record<string, Readonly<{ v: string; with: readonly [number, number] }>>>;
export interface VoteCast { readonly vote: KeyVote; readonly cast: Cast; /** Null when they did not vote yes or no. */ readonly left: boolean | null }
export interface MemberVotes {
  readonly id: string; readonly seat: SeatFacts; readonly side: "D" | "R";
  /** The votes that tell this member's party and chamber apart, the latest first. */ readonly list: readonly VoteCast[];
  /** Votes against the left's side, out of those where they voted yes or no. */ readonly against: number; readonly counted: number;
  /** Party votes in the current Congress: with most of the other party, of all they voted in. */ readonly crossed: number; readonly partyVotes: number; readonly crossedShare: number | null;
}

/** Senators who are independents sit with the Democrats. The House's one independent has no side here. */
const sideOf = (seat: SeatFacts): "D" | "R" | null => seat.party === "Republican" ? "R" : seat.party === "Democratic" || seat.chamber === "senate" ? "D" : null;
const castBy = (id: string, vote: KeyVote): Cast => (MEMBERS[id]?.v[KEY_VOTES.indexOf(vote)] ?? "-") as Cast;
function read(seat: SeatFacts): MemberVotes | null {
  const id = holderId(seat), row = id === null ? undefined : MEMBERS[id], side = sideOf(seat);
  if (id === null || !row || side === null) return null;
  const list = KEY_VOTES.filter(({ chamber, of }) => chamber === seat.chamber && of === side).map((vote): VoteCast => { const cast = castBy(id, vote); return { vote, cast, left: cast === "y" || cast === "n" ? cast === vote.left : null }; }).sort((one, two) => two.vote.date.localeCompare(one.vote.date));
  const [crossed, partyVotes] = row.with;
  return { id, seat, side, list, against: list.filter(({ left }) => left === false).length, counted: list.filter(({ left }) => left !== null).length, crossed, partyVotes, crossedShare: partyVotes > 0 ? (100 * crossed) / partyVotes : null };
}

let all: readonly MemberVotes[] | undefined, bySeat: ReadonlyMap<string, MemberVotes> | undefined;
export const membersVotes = (): readonly MemberVotes[] => (all ??= seatFacts().flatMap((seat) => seat.chamber === "house" || seat.chamber === "senate" ? read(seat) ?? [] : []));
export const votesForSeat = (seat: SeatFacts): MemberVotes | undefined => (bySeat ??= new Map(membersVotes().map((row) => [row.seat.id, row]))).get(seat.id);
export const castOn = (row: MemberVotes, voteId: string): VoteCast | undefined => row.list.find(({ vote }) => vote.id === voteId);

const first3 = (name: string): string => name.slice(0, 3), last = (name: string): string => name.split(" ").at(-1)!;
/** One of the few whose votes are what "the left" means here. That they voted with the left is the definition and no finding. */
export const setsTheLeft = ({ chamber, holder }: SeatFacts): boolean => (chamber === "house" || chamber === "senate") && LEFT_MEMBERS[chamber].some((name) => last(name) === last(holder) && first3(name) === first3(holder));
const COUNTS = ["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const leftSetters = (seat: SeatFacts): string => seat.chamber === "senate" ? `the ${COUNTS[LEFT_MEMBERS.senate.length] ?? LEFT_MEMBERS.senate.length} senators` : `the ${COUNTS[LEFT_MEMBERS.house.length] ?? LEFT_MEMBERS.house.length} House members`;

/** Enough votes to say something: someone sworn in this fall has too few. */
export const enoughVotes = (row: MemberVotes): boolean => row.counted >= 5;
export interface VotePeers { readonly chamber: "house" | "senate"; readonly side: "D" | "R"; readonly name: string; readonly members: number; readonly votes: number; /** The middle member's votes against the left's side. */ readonly against: number; readonly crossedShare: number }
let groups: readonly VotePeers[] | undefined;
export function votePeers(): readonly VotePeers[] {
  return (groups ??= ([["house", "D", "House Democrats"], ["senate", "D", "Senate Democrats"], ["house", "R", "House Republicans"], ["senate", "R", "Senate Republicans"]] as const).map(([chamber, side, name]) => {
    const rows = membersVotes().filter((row) => row.seat.chamber === chamber && row.side === side && enoughVotes(row));
    return { chamber, side, name, members: rows.length, votes: KEY_VOTES.filter((vote) => vote.chamber === chamber && vote.of === side).length, against: middleOf(rows.map(({ against }) => against)), crossedShare: middleOf(rows.flatMap(({ crossedShare }) => crossedShare ?? [])) };
  }));
}
export const votePeersOf = (row: MemberVotes): VotePeers => votePeers().find(({ chamber, side }) => chamber === row.seat.chamber && side === row.side)!;

const sharePoints = (share: number): string => share > 0 && share < 1 ? "under 1%" : `${Math.round(share)}%`;
/** For a seat's page and brief. A Republican's list holds the votes where every Democrat stood on the other side, so it is told another way. */
export function voteFindings(row: MemberVotes | undefined): string[] {
  if (!row || !enoughVotes(row)) return [];
  const peers = votePeersOf(row), { holder } = row.seat;
  if (row.side === "R") return row.against === row.counted ? [`${holder} voted the Republican line on all ${row.counted} of the votes on health care, wages, tariffs and Iran that Left Field follows.`] : [];
  const middle = `the middle ${row.seat.chamber === "house" ? "House" : "Senate"} Democrat did on ${peers.against} of ${peers.votes}`;
  return [
    setsTheLeft(row.seat) ? `${holder} is one of ${leftSetters(row.seat)} whose votes are what Left Field calls the left’s side; ${middle.replace("did on", "went against it on")}.`
      : row.against === 0 ? `${holder} took the left’s side on all ${row.counted} of the votes that split ${peers.name}; ${middle.replace("did on", "went against it on")}.`
      : `${holder} voted against the left’s side on ${row.against} of ${row.counted} votes that split ${peers.name}; ${middle}.`,
    ...(row.crossedShare !== null && row.crossedShare >= Math.max(2 * peers.crossedShare, 5) ? [`${holder} sided with most Republicans on ${sharePoints(row.crossedShare)} of this Congress’s party-line votes; the middle ${row.seat.chamber === "house" ? "House" : "Senate"} Democrat did on ${sharePoints(peers.crossedShare)}.`] : []),
  ];
}
