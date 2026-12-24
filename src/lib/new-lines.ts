import { NEW_DISTRICTS, newLinesFor, type NewLines } from "@/rapid-acquisition/mississippi-2027-districts";
import type { StateChamber } from "@/rapid-acquisition/state-legislative-roster";

import { toCsv } from "./polling/csv";
import { districtOf, districtPresident, seatFacts, type SeatFacts, type SeatPresident } from "./seat-facts";
import { listed, presidentWords } from "./seat-words";

/**
 * Seats whose next election is on other lines than their last. Only Mississippi has any: its Legislature drew new
 * districts on December 11, 2026 for the elections of 2027. The presidential vote, the precincts and the places of
 * those seats are for the new districts; their past elections and the Census Bureau's figures are for the old ones.
 */
export interface SeatLines extends NewLines {
  readonly district: string;
  /** The percent of its people who lived in the district of the same number before. */
  readonly kept: number;
}
export const NEW_LINES_PAGE = "/mississippi-districts";
/** Which lines a state's places and precincts are on, to follow "on". */
export const linesUsed = (stateCode: string): string => stateCode === "MS" ? "the district lines of 2027" : "the district lines used in November 2026";

const withKept = (lines: NewLines | null, district: string): SeatLines | null => lines && { ...lines, district, kept: (100 * (lines.from.find((part) => part.district === district)?.people ?? 0)) / lines.people };
export function linesFor(seat: Pick<SeatFacts, "id" | "chamber" | "label" | "stateCode">): SeatLines | null {
  const own = seat.stateCode === "MS" ? districtOf(seat) : null;
  return own && withKept(newLinesFor(seat.stateCode, own.chamber as StateChamber, own.district), own.district);
}

const whole = (share: number): string => share > 0 && share < 1 ? "Under 1%" : `${Math.round(share)}%`;
const lead = (margin: number): string => margin === 0 ? "was tied" : `voted for ${margin > 0 ? "Harris" : "Trump"} by ${Math.abs(margin).toFixed(1)} points`;
/** The other districts its people come from: "30% in 72" and "24% in 63". Districts that gave it under 1% are left out. */
function otherParts({ district, from, people }: SeatLines): string[] {
  const others = from.filter((part) => part.district !== district && part.people >= 0.01 * people), rest = others.slice(3).reduce((sum, part) => sum + part.people, 0);
  return [...others.slice(0, 3).map((part) => `${whole((100 * part.people) / people)} in ${part.district}`), ...(rest ? [`${whole((100 * rest) / people)} in others`] : [])];
}
/** "46% of its people lived in the old District 68, 30% in 72 and 24% in 63." */
export function cameFrom(lines: SeatLines): string {
  const others = otherParts(lines);
  return `${lines.kept === 0 ? "None" : whole(lines.kept)} of its people lived in the old District ${lines.district}${others.length ? `, ${listed(others)}` : ""}.`;
}
/** The same for a table: "46% in 68, 30% in 72, 24% in 63". */
export const oldParts = (lines: SeatLines): string => [...(lines.kept === 0 ? [] : [`${whole(lines.kept)} in ${lines.district}`]), ...otherParts(lines)].join(", ");
export const marginWords = (margin: number): string => presidentWords({ margin });
export const formerVote = ({ formerMargin }: SeatLines): string => `The old district ${lead(formerMargin)} in 2024`;
/** How the old district and the new one voted for president. */
export const voteBefore = (lines: SeatLines, seat: Pick<SeatFacts, "president">): string | null => !seat.president ? null
  : Math.abs(seat.president.margin - lines.formerMargin) < 0.5 && Math.sign(seat.president.margin) === Math.sign(lines.formerMargin) ? `Like the old district, it ${lead(seat.president.margin)} in 2024.`
    : `${formerVote(lines)}, the new one ${lead(seat.president.margin).replace(/^voted /, "")}.`;

export interface NewLinesRow {
  readonly chamber: StateChamber;
  readonly label: string;
  /** Null where nobody held the seat when the list of members was made. */
  readonly seat: SeatFacts | null;
  readonly lines: SeatLines;
  readonly president: SeatPresident;
  /** Harris's lead on the new lines less that on the old ones. */
  readonly shift: number;
}
let cache: readonly NewLinesRow[] | undefined;
/** Every district of the new maps, the largest changes in the presidential vote first. */
export function newLinesRows(): readonly NewLinesRow[] {
  if (cache) return cache;
  const keyOf = (chamber: string, district: string): string => `${chamber}|${district}`, seats = new Map(seatFacts().filter(({ stateCode }) => stateCode === "MS").flatMap((seat) => { const own = districtOf(seat); return own ? [[keyOf(own.chamber, own.district), seat] as const] : []; }));
  return (cache = NEW_DISTRICTS.map(({ chamber, district }): NewLinesRow => {
    const lines = withKept(newLinesFor("MS", chamber, district), district)!, president = districtPresident("MS", chamber, district).president!;
    return { chamber, label: `MS ${chamber === "lower" ? "House" : "Senate"} ${district}`, seat: seats.get(keyOf(chamber, district)) ?? null, lines, president, shift: Math.round(10 * (president.margin - lines.formerMargin)) / 10 };
  }).sort((left, right) => Math.abs(right.shift) - Math.abs(left.shift) || left.label.localeCompare(right.label, "en-US", { numeric: true })));
}
/** The districts that voted for one candidate on the old lines and the other on the new ones. One that kept its lines did not change sides, whatever two estimates of the same vote say. */
export const flippedByLines = (rows: readonly NewLinesRow[] = newLinesRows()): readonly NewLinesRow[] => rows.filter(({ president, lines }) => lines.changed && president.margin * lines.formerMargin < 0);
/** Under this many points either way, estimates like these cannot say who carried a district. */
export const TIED = 0.5;

export const newLinesCsv = (rows: readonly NewLinesRow[]): string => toCsv([
  ["seat_id", "seat", "holder", "party", "harris_margin_2024_old_lines", "harris_margin_2024_new_lines", "change", "harris_votes_new_lines", "trump_votes_new_lines", "people", "percent_from_same_number", "from_districts"],
  ...rows.map(({ label, seat, lines, president, shift }) => [seat?.id ?? "", label, seat?.holder ?? "", seat?.party ?? "", lines.formerMargin, president.margin, shift, president.harrisVotes, president.trumpVotes, lines.people, Math.round(10 * lines.kept) / 10, lines.from.map(({ district, people }) => `${district}:${people}`).join(" ")]),
]);
