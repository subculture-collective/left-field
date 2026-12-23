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

/** Both Florida's and Ohio's 2026 Senate races filled the rest of a term that ends with the 2028 election. */
const SENATE_TERMS_ENDING_2028 = new Set(["FL", "OH"]);
const TWO_YEAR_GOVERNORS = new Set(["NH", "VT"]);

/**
 * The seat's next regular election to a federal office or a governorship, rolled past an election already held by the
 * length of the term. The index records only the next election each frozen record was made for.
 */
export function nextRegularElectionYear(row: Readonly<{ chamber: PriorityChamber; nextElectionYear: number; stateCode: string }>, now = new Date()): number | null {
  const coming = comingElectionYear(row, now);
  if (coming !== null) return coming;
  if (row.chamber === "senate") return row.nextElectionYear === 2026 && SENATE_TERMS_ENDING_2028.has(row.stateCode) ? 2028 : row.nextElectionYear + 6;
  if (row.chamber === "governor") return row.nextElectionYear + (TWO_YEAR_GOVERNORS.has(row.stateCode) ? 2 : 4);
  return null;
}
