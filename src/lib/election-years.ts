import type { PriorityChamber } from "./house-priority-index";

/**
 * A year's election is held once the Tuesday after the first Monday of November has passed; polls in the last
 * state close early the next day, UTC.
 */
export function electionHeld(year: number, now = new Date()): boolean {
  const firstOfNovember = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  const electionDay = 2 + ((8 - firstOfNovember) % 7);
  return now.getTime() >= Date.UTC(year, 10, electionDay + 1, 12);
}

/**
 * The seat's next election still to come. A held year rolls forward only for the U.S. House, where every seat is
 * elected every two years; for other offices the index does not record the term after it, so the answer is null.
 */
export function comingElectionYear(row: Readonly<{ chamber: PriorityChamber; nextElectionYear: number }>, now = new Date()): number | null {
  let year = row.nextElectionYear;
  if (!electionHeld(year, now)) return year;
  if (row.chamber !== "house") return null;
  while (electionHeld(year, now)) year += 2;
  return year;
}

/** For generated summaries, which must not call a held election the next one. */
export const contestedClause = (subject: string, year: number, regularly = false, now = new Date()): string =>
  electionHeld(year, now) ? `the ${subject} was on the ${year} ballot` : `the ${subject} is next ${regularly ? "regularly " : ""}contested in ${year}`;
