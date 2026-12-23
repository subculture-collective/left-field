import type { PublicPriorityBrief } from "./house-priority-index";

/** Rows per index page. The full list is never rendered in one response. */
export const PRIORITY_PAGE_SIZE = 50;
/** The default view lists seats scored on at least this many measured inputs. */
export const DEFAULT_MINIMUM_INPUTS = 2;

export type PriorityStanding = Readonly<{ rank: number; tiedWith: number }>;

/**
 * A state-legislative or U.S. House seat on a Democratic-held route with no primary value. Senate and governor models
 * use no primary, and the Republican-held House route lists the driver as not applicable.
 */
export const lacksPrimaryEvidence = (row: PublicPriorityBrief): boolean =>
  (row.chamber === "state_house" || row.chamber === "state_senate" || (row.chamber === "house" && row.qualifyingRoute !== "republican_fringe_general")) && row.scoreDrivers.some((driver) => driver.key === "primary_feasibility" && driver.score === null);

/** Inputs that carry a value for this seat; omitted and non-applicable inputs are not counted. */
export const measuredInputs = (row: PublicPriorityBrief): number =>
  row.scoreDrivers.filter((driver) => driver.score !== null).length;

/**
 * Competition ranking over a list already sorted by score: seats with the same
 * displayed score share the rank of the first of them.
 */
export function priorityStandings(briefs: readonly PublicPriorityBrief[]): ReadonlyMap<string, PriorityStanding> {
  const standings = new Map<string, PriorityStanding>();
  for (let start = 0; start < briefs.length; ) {
    const score = briefs[start]!.provisionalTargetScore.toFixed(1);
    let end = start;
    while (end < briefs.length && briefs[end]!.provisionalTargetScore.toFixed(1) === score) end++;
    for (let index = start; index < end; index++) standings.set(briefs[index]!.seatCycleId, { rank: start + 1, tiedWith: end - start });
    start = end;
  }
  return standings;
}

/** The holder's party as pages name it: an independent is not given the party they caucus with. */
export const holderPartyName = (row: Pick<PublicPriorityBrief, "incumbentParty" | "independent">): string =>
  row.independent ? `Independent (caucuses with ${row.incumbentParty === "Democratic" ? "Democrats" : "Republicans"})` : row.incumbentParty;

const longDate = (date: string): string => new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
const A_BREAK = 60 * 86_400_000;
/**
 * How long a member of Congress has been in their chamber, and from which districts. Null for a state office, whose
 * record has no terms. A new number is often only a new map, so the sentence names districts and claims no move.
 */
export function serviceSentence(row: Pick<PublicPriorityBrief, "chamber" | "officialHouseName" | "birthYear" | "serviceHistory">): string | null {
  if (row.chamber !== "house" && row.chamber !== "senate") return null;
  const terms = [...row.serviceHistory].sort((left, right) => left.start.localeCompare(right.start));
  if (terms.length === 0) return null;
  let first = terms.length - 1;
  while (first > 0 && Date.parse(terms[first]!.start) - Date.parse(terms[first - 1]!.end) <= A_BREAK) first--;
  const earlier = first === 0 ? "" : ` They also served from ${terms[0]!.start.slice(0, 4)} to ${terms[first - 1]!.end.slice(0, 4)}.`;
  const seats = row.chamber === "senate" ? [] : terms.map(({ stateCode, district }) => `${stateCode}-${Number(district) === 0 ? "AL" : String(district).padStart(2, "0")}`).filter((label, index, all) => label !== all[index - 1]);
  const elected = seats.length < 2 ? "" : ` Elected from ${seats.slice(0, -1).join(", then ")} and now ${seats[seats.length - 1]}.`;
  return `${row.officialHouseName}${row.birthYear ? `, born in ${row.birthYear},` : ""} has been in the U.S. ${row.chamber === "senate" ? "Senate" : "House"} since ${longDate(terms[first]!.start)}.${earlier}${elected}`;
}

/** Only the values the Evidence control offers; anything else falls back to the default. */
export function parseMinimumInputs(value: string): number {
  if (value === "any") return 1;
  return value === "3" ? 3 : DEFAULT_MINIMUM_INPUTS;
}

export function paginate<T>(rows: readonly T[], requestedPage: string, pageSize = PRIORITY_PAGE_SIZE): Readonly<{ page: number; pageCount: number; first: number; last: number; rows: readonly T[] }> {
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const parsed = Number(requestedPage);
  const page = Number.isInteger(parsed) && parsed >= 1 ? Math.min(parsed, pageCount) : 1;
  const start = (page - 1) * pageSize;
  const visible = rows.slice(start, start + pageSize);
  return { page, pageCount, first: visible.length ? start + 1 : 0, last: start + visible.length, rows: visible };
}
