import { answersForSeat, type SeatAnswer, type SeatFacts } from "@/lib/seat-facts";
import { QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";

/** Votes the seat's own voters already cast, written as a question a poll can ask and the share the count gave. */
export interface KnownResult {
  readonly id: string;
  readonly ask: string;
  readonly result: string;
  readonly from: string;
}
const percent = (value: number): string => `${value.toFixed(1)}%`;

export function knownResults(seat: SeatFacts, answers: readonly SeatAnswer[] = answersForSeat(seat)): KnownResult[] {
  const rows: KnownResult[] = [], { president, general } = seat;
  if (president) {
    const two = president.harrisVotes && president.trumpVotes ? (100 * president.harrisVotes) / (president.harrisVotes + president.trumpVotes) : 50 + president.margin / 2;
    rows.push({ id: "president-2024", ask: "In the 2024 election for president, did you vote for Kamala Harris, Donald Trump, someone else, or did you not vote?", result: `Harris ${percent(two)}, Trump ${percent(100 - two)}`, from: `Of the votes for the two of them${president.quality === "estimate" ? ". An estimate from precinct returns" : ""}` });
  }
  if (general?.democraticVotes && general.totalVotes && general.democraticMargin !== null && general.places === 1) rows.push({ id: "last-general", ask: `In the ${general.year} election for this seat, did you vote for the Democrat, the Republican, someone else, or did you not vote?`, result: `Democrat ${percent((100 * general.democraticVotes) / general.totalVotes)}`, from: `Of ${new Intl.NumberFormat("en-US").format(general.totalVotes)} votes for the seat${general.note ? `. ${general.note.replace(/\.$/, "")}` : ""}` });
  for (const { question, share, quality } of answers) rows.push({ id: question.id, ask: `In ${question.year}, ${question.name} asked voters to ${question.yesMeant.charAt(0).toLowerCase()}${question.yesMeant.slice(1)}. Did you vote yes, vote no, or not vote on it?`, result: `${percent(share)} ${question.counted === "yes" ? "yes" : "no"}`, from: `${QUESTION_TOPICS[question.topic]}. ${percent(share)} voted ${question.stand}${quality === "estimate" ? ". An estimate from precinct returns" : ""}` });
  return rows;
}
