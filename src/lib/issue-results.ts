import { answersForSeat, seatFacts, type SeatAnswer, type SeatFacts } from "@/lib/seat-facts";
import { BALLOT_QUESTIONS, type BallotQuestion } from "@/rapid-acquisition/ballot-questions";

/** One statewide question, set beside the 2024 presidential vote in the same legislative seats. */
export interface IssueResult {
  readonly question: BallotQuestion;
  readonly statewideShare: number;
  /** Null where few of the state's precincts, or none, can be placed in its legislative districts. */
  readonly placed: IssuePlacement | null;
}
export interface IssuePlacement {
  /** The office whose seats are counted: the lower house, or Nebraska's single chamber. */
  readonly chamber: "state_house" | "state_senate";
  /** Seats where both the question and the presidential vote are retained. */
  readonly seats: number;
  readonly wonBy: number;
  readonly harris: number;
  /** Trump carried the seat's district and the left's side of the question won there. */
  readonly crossover: number;
  readonly republicanHeld: number;
  /** The middle seat's share for the left's side, less Harris's share of the two-party vote. */
  readonly aheadOfHarris: number | null;
}

/** Washington's file has a legislative race in a few counties only, and four seats say nothing about the other 94. */
const FEWEST_PLACED = 0.1;

const middle = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right), half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
};
export const harrisShare = ({ margin, harrisVotes, trumpVotes }: NonNullable<SeatFacts["president"]>): number => harrisVotes && trumpVotes ? (100 * harrisVotes) / (harrisVotes + trumpVotes) : 50 + margin / 2;

export function summariseIssues(seats: readonly SeatFacts[], answersFor: (seat: SeatFacts) => readonly SeatAnswer[] = answersForSeat): IssueResult[] {
  const rows = new Map<string, { seat: SeatFacts; answer: SeatAnswer }[]>(), all = new Map<string, number>();
  for (const seat of seats) {
    if (seat.chamber !== "state_house" && !(seat.chamber === "state_senate" && seat.stateCode === "NE")) continue;
    all.set(seat.stateCode, (all.get(seat.stateCode) ?? 0) + 1);
    for (const answer of answersFor(seat)) rows.set(answer.question.id, [...(rows.get(answer.question.id) ?? []), { seat, answer }]);
  }
  return BALLOT_QUESTIONS.map((question): IssueResult => {
    const counted = (rows.get(question.id) ?? []).filter(({ seat }) => seat.president !== null), statewideShare = question.counted === "yes" ? question.statewideYes : 100 - question.statewideYes;
    if (counted.length === 0 || counted.length < FEWEST_PLACED * all.get(question.stateCode)!) return { question, statewideShare, placed: null };
    const won = counted.filter(({ answer }) => answer.share > 50), carried = ({ seat }: { seat: SeatFacts }): boolean => seat.president!.margin > 0;
    return { question, statewideShare, placed: {
      chamber: question.stateCode === "NE" ? "state_senate" : "state_house", seats: counted.length, wonBy: won.length, harris: counted.filter(carried).length,
      crossover: won.filter((row) => !carried(row)).length, republicanHeld: won.filter(({ seat }) => seat.party === "Republican").length, aheadOfHarris: middle(counted.map(({ seat, answer }) => answer.share - harrisShare(seat.president!))),
    } };
  });
}
let cache: readonly IssueResult[] | undefined;
export const issueResults = (): readonly IssueResult[] => (cache ??= summariseIssues(seatFacts()));
