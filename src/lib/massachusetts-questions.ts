import held from "@/rapid-acquisition/massachusetts-question-votes.json";
import { ballotQuestion, type BallotQuestion, type QuestionTopic } from "@/rapid-acquisition/ballot-questions";

/** Massachusetts counts each ballot question by precinct and lets a district's voters instruct their own representative. */
export interface StateCount { readonly question: BallotQuestion; readonly yes: number; readonly no: number; readonly statewide: Readonly<{ yes: number; no: number }> }
export interface AdvisoryVote { readonly year: number; /** Null while the seat is vacant and has no page. */ readonly seat: string | null; readonly district: string; readonly topic: QuestionTopic; readonly stand: string; readonly yes: number; readonly no: number; readonly page: string }

const questions = held.questions as unknown as readonly Readonly<{ id: string; page: string; statewide: readonly [yes: number, no: number]; rows: readonly (readonly [seat: string, yes: number, no: number])[] }>[];
export const ADVISORY_VOTES = held.advisory as readonly AdvisoryVote[];
export const MASSACHUSETTS_READ_ON = held.readOn;
export const advisoryShare = ({ yes, no }: Pick<AdvisoryVote, "yes" | "no">): number => Math.round((1000 * yes) / (yes + no)) / 10;

let bySeat: ReadonlyMap<string, readonly StateCount[]> | undefined;
export function massachusettsCounts(seatId: string): readonly StateCount[] {
  if (!bySeat) {
    const map = new Map<string, StateCount[]>();
    for (const { id, statewide: [yes, no], rows } of questions) for (const [seat, own, against] of rows) map.set(seat, [...(map.get(seat) ?? []), { question: ballotQuestion(id), yes: own, no: against, statewide: { yes, no } }]);
    bySeat = map;
  }
  return bySeat.get(seatId) ?? [];
}
export const massachusettsStatewide = (): readonly StateCount[] => questions.map(({ id, statewide: [yes, no] }) => ({ question: ballotQuestion(id), yes, no, statewide: { yes, no } }));
export const advisoryFor = (seatId: string): readonly AdvisoryVote[] => ADVISORY_VOTES.filter(({ seat }) => seat === seatId);

/** Each demand put to single districts: how many were asked, how many said yes, and the lowest and highest yes. */
export interface AdvisoryDemand { readonly topic: QuestionTopic; readonly stand: string; readonly years: readonly number[]; readonly votes: readonly AdvisoryVote[]; readonly won: number; readonly low: number; readonly high: number }
export function advisoryDemands(votes: readonly AdvisoryVote[] = ADVISORY_VOTES): AdvisoryDemand[] {
  const byStand = new Map<string, AdvisoryVote[]>();
  for (const vote of votes) byStand.set(vote.stand, [...(byStand.get(vote.stand) ?? []), vote]);
  return [...byStand].map(([stand, list]): AdvisoryDemand => {
    const sorted = [...list].sort((left, right) => advisoryShare(right) - advisoryShare(left));
    return { topic: list[0]!.topic, stand, years: [...new Set(list.map(({ year }) => year))].sort(), votes: sorted, won: list.filter(({ yes, no }) => yes > no).length, low: advisoryShare(sorted[sorted.length - 1]!), high: advisoryShare(sorted[0]!) };
  }).sort((left, right) => right.votes.length - left.votes.length || right.high - left.high);
}
