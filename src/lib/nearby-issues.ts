import { ballotQuestion, type BallotQuestion } from "@/rapid-acquisition/ballot-questions";

import { answersForSeat, seatFacts, type SeatAnswer, type SeatFacts } from "./seat-facts";

/**
 * How districts that vote like this one answered a question its own state has not
 * asked. These are results from other places, not an estimate for this district.
 *
 * A model was tried first. Left out one state at a time, the best one missed a
 * district's abortion vote by 4.5 points on average and its minimum-wage vote by
 * 9, and adding income, education, age or race made it worse. The spread between
 * states is therefore shown instead of a single number.
 */
export const NEARBY_GROUPS = [
  { id: "abortion", name: "A constitutional right to abortion", questions: ["AZ-2024-139", "CA-2022-1", "CO-2024-79", "FL-2024-4", "KY-2022-2", "MO-2024-3", "MT-2024-128", "SD-2024-g"] },
  { id: "minimum-wage", name: "A higher minimum wage", questions: ["AK-2024-1", "CA-2024-32", "MO-2024-a", "NE-2022-433", "NV-2022-2"] },
  { id: "marijuana", name: "Legal marijuana", questions: ["AR-2022-4", "FL-2024-3", "MA-2026-8", "MO-2022-3", "ND-2024-5", "SD-2024-29"] },
] as const satisfies readonly Readonly<{ id: string; name: string; questions: readonly string[] }>[];

/** How close the presidential margin has to be, in points: the wider band only where the narrow one finds too few places. */
export const NEARBY_BANDS = [5, 10] as const;
/** The fewest districts in a state, and the fewest states, that make a comparison. */
export const NEARBY_MIN_DISTRICTS = 5;
export const NEARBY_MIN_STATES = 3;

export interface NearbyState { readonly question: BallotQuestion; readonly districts: number; readonly won: number; readonly median: number }
export interface NearbyIssue { readonly id: string; readonly name: string; readonly within: number; readonly states: readonly NearbyState[]; readonly districts: number; readonly won: number }

interface Row { readonly margin: number; readonly share: number }
export type NearbyRows = ReadonlyMap<string, readonly Row[]>;
const GROUPED: ReadonlySet<string> = new Set(NEARBY_GROUPS.flatMap((group) => group.questions));

/** Each question's answers in state-house districts, or in Nebraska's only chamber, beside the presidential margin. */
export function nearbyRows(seats: readonly SeatFacts[], answersFor: (seat: SeatFacts) => readonly SeatAnswer[] = answersForSeat): NearbyRows {
  const rows = new Map<string, Row[]>(), seen = new Set<string>();
  for (const seat of seats) {
    if (!seat.president || !(seat.chamber === "state_house" || (seat.chamber === "state_senate" && seat.stateCode === "NE"))) continue;
    for (const { question, share } of answersFor(seat)) {
      // A district with several members has one row for each of them.
      const key = `${question.id}|${seat.label}`;
      if (!GROUPED.has(question.id) || seen.has(key)) continue;
      seen.add(key);
      rows.set(question.id, [...(rows.get(question.id) ?? []), { margin: seat.president.margin, share }]);
    }
  }
  return rows;
}

const middle = (values: readonly number[]): number => {
  const sorted = [...values].sort((left, right) => left - right), half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
};

let cache: NearbyRows | undefined;
/** Only the groups the seat's own voters have not answered, and only where enough places are alike. */
export function nearbyIssues(seat: SeatFacts, rows: NearbyRows = (cache ??= nearbyRows(seatFacts())), own: readonly SeatAnswer[] = answersForSeat(seat)): NearbyIssue[] {
  // A whole state is not like a district, so statewide offices are left out.
  if (!seat.president || seat.chamber === "senate" || seat.chamber === "governor") return [];
  const { margin } = seat.president, answered = new Set(own.map((answer) => answer.question.id));
  return NEARBY_GROUPS.flatMap((group): NearbyIssue[] => {
    if (group.questions.some((id) => answered.has(id))) return [];
    for (const within of NEARBY_BANDS) {
      const states = group.questions.flatMap((id): NearbyState[] => {
        const question = ballotQuestion(id), alike = (rows.get(id) ?? []).filter((row) => Math.abs(row.margin - margin) <= within);
        return question.stateCode === seat.stateCode || alike.length < NEARBY_MIN_DISTRICTS ? [] : [{ question, districts: alike.length, won: alike.filter((row) => row.share > 50).length, median: Math.round(middle(alike.map((row) => row.share)) * 10) / 10 }];
      }).sort((left, right) => right.median - left.median);
      if (states.length >= NEARBY_MIN_STATES) return [{ id: group.id, name: group.name, within, states, districts: states.reduce((sum, state) => sum + state.districts, 0), won: states.reduce((sum, state) => sum + state.won, 0) }];
    }
    return [];
  });
}
