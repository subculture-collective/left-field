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

/** Rolls a year past the elections already held, a term at a time. */
export const rolledYear = (year: number, termYears: number, now = new Date()): number => { let next = year; while (electionHeld(next, now)) next += termYears; return next; };

/**
 * When each legislative seat is next elected. A seat with no election on record takes the year every other seat in
 * its chamber has or, where half the chamber is elected at a time, the year its odd or even districts have. Where
 * neither rule holds for every seat that is on record, the answer stays null.
 */
export function legislativeYears(seats: readonly Readonly<{ id: string; chamberKey: string; district: string; last: Readonly<{ year: number; termYears: number }> | null }>[], now = new Date()): ReadonlyMap<string, number | null> {
  const own = new Map(seats.map(({ id, last }) => [id, last && rolledYear(last.year, last.termYears, now)])), known = new Map<string, Set<number>>();
  const keysOf = ({ chamberKey, district }: Readonly<{ chamberKey: string; district: string }>): readonly string[] => { const number = /^\d+$/.exec(district.replace(/^0+(?=\d)/, "")); return [chamberKey, ...(number ? [`${chamberKey}|${Number(number[0]) % 2}`] : [])]; };
  for (const seat of seats) { const year = own.get(seat.id); if (year) for (const key of keysOf(seat)) known.set(key, (known.get(key) ?? new Set()).add(year)); }
  const only = (seat: Readonly<{ chamberKey: string; district: string }>): number | null => { for (const key of keysOf(seat)) { const years = known.get(key); if (years?.size === 1) return [...years][0]!; } return null; };
  return new Map(seats.map((seat) => [seat.id, own.get(seat.id) ?? only(seat)]));
}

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
