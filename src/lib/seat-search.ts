import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { CHAMBER_NAMES, seatFacts, type SeatFacts } from "./seat-facts";

/** Letters without accents, with a break between letters and digits, so "ny14", "NY-14" and "ny 14" are one search. */
export const searchWords = (text: string): string[] => text.toLocaleLowerCase("en-US").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/([a-z])(\d)/g, "$1 $2").split(/[^a-z0-9]+/).filter(Boolean).map((word) => /^\d+$/.test(word) ? String(Number(word)) : word);

/** A number has to be the whole number: district 1 is not district 14. */
const has = (words: readonly string[], asked: string): boolean => words.some((word) => /^\d+$/.test(asked) ? word === asked : word.startsWith(asked));

/** Whether a seat's label, holder, state or office carries every word asked for. */
export const seatHasWords = (seat: SeatFacts, asked: readonly string[]): boolean => { const words = searchWords(`${seat.label} ${seat.holder} ${US_STATE_NAMES[seat.stateCode] ?? ""} ${CHAMBER_NAMES[seat.chamber]}`); return asked.every((word) => has(words, word)); };

/** The seats that have every word. The label itself comes first, then the higher ranks. */
export function searchSeats(text: string, limit: number, seats: readonly SeatFacts[] = seatFacts()): SeatFacts[] {
  const asked = searchWords(text);
  if (asked.length === 0) return [];
  const exact = asked.join(" ");
  return seats
    .filter((seat) => seatHasWords(seat, asked))
    .map((seat) => ({ seat, first: [seat.label, seat.label.replace(seat.stateCode, US_STATE_NAMES[seat.stateCode] ?? "")].some((label) => searchWords(label).join(" ") === exact) ? 0 : 1 }))
    .sort((left, right) => left.first - right.first || (left.seat.rank ?? Infinity) - (right.seat.rank ?? Infinity) || left.seat.label.localeCompare(right.seat.label, "en-US", { numeric: true }))
    .slice(0, limit)
    .map(({ seat }) => seat);
}
