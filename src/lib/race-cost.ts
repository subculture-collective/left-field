import { COST_CHAMBERS, votePrices } from "./legislative-costs";
import { openSeatFor } from "./open-seats";
import { CLOSE_SHARE, strongChallengerPrices } from "./primary-challenges";
import type { SeatFacts } from "./seat-facts";
import type { VotePrice } from "./vote-price";

/** A quarter in from each end, and the middle. */
export function spread(values: readonly number[]): Readonly<{ low: number; middle: number; high: number }> {
  const sorted = [...values].sort((left, right) => left - right), at = (share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]!;
  return { low: at(0.25), middle: at(0.5), high: at(0.75) };
}

/** Whether a Democratic member is expected to run again, which decides what a primary costs. */
export const memberRuns = (seat: SeatFacts): boolean => seat.party === "Democratic" && !openSeatFor(seat.id);

/** Null where no public record says what campaigns for this kind of seat paid: statewide races, open House seats and Republican ones. */
export function votePriceFor(seat: SeatFacts): VotePrice | null {
  if (seat.chamber === "house") {
    const prices = memberRuns(seat) ? strongChallengerPrices() : [];
    return prices.length < 5 ? null : { ...spread(prices), campaigns: prices.length, who: `challengers since 2018 who beat a sitting House Democrat or got ${CLOSE_SHARE}% or more` };
  }
  if (seat.chamber !== "state_house" && seat.chamber !== "state_senate") return null;
  const held = memberRuns(seat), prices = votePrices(seat.chamber, held);
  return prices.length < 5 ? null : { ...spread(prices), campaigns: prices.length, who: `winners of ${COST_CHAMBERS[seat.chamber].toLowerCase()} primaries in Massachusetts since 2020 ${held ? "with a member running" : "with no Democratic member running"}` };
}
