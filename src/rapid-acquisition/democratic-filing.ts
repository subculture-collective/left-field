import type { PrimaryOffice, StatePrimaryContest, StatePrimaryResults2026 } from "./state-primary-results-2026";

/**
 * Whether a Democrat filed for a seat, read from the retained party primaries.
 *
 * In partisan states every adapter keeps the filers the state printed or its unopposed-nominee list, so a district
 * with no named Democratic line had no Democratic filer. Write-in lines do not count, nor does a Democratic line
 * whose person drew more votes in the same district's Republican primary: a Republican written in on the Democratic
 * ballot, as in Vermont. A Democrat written in on the Republican ballot still counts.
 * A party can still nominate after the primary in some states (Iowa, Pennsylvania, Vermont, Wisconsin, Wyoming),
 * so "no Democrat filed" means none was on the primary ballot, not that none can reach the general.
 *
 * Unknown, never guessed: states with no retained primary or only part of one (New Hampshire), all-party ballots,
 * offices whose Democratic primaries are not retained, and districts absent from a state that retains both parties.
 */
export type DemocraticFiling = "democrat_filed" | "no_democrat_filed" | "unknown";

/** States whose primary layer covers only part of an office: New Hampshire retains only the CD2 Democratic workbook. */
const PARTIAL_STATES = new Set(["NH"]);

export interface DemocraticFilingIndex {
  readonly byDistrict: ReadonlyMap<string, readonly StatePrimaryContest[]>;
  /** `${state}|${office}` for which a regular primary of that party is retained. */
  readonly democraticOffices: ReadonlySet<string>;
  readonly republicanOffices: ReadonlySet<string>;
  readonly partisanStates: ReadonlySet<string>;
  readonly states: ReadonlySet<string>;
}

export function democraticFilingIndex(results: Pick<StatePrimaryResults2026, "states" | "contests">): DemocraticFilingIndex {
  const byDistrict = new Map<string, StatePrimaryContest[]>(), democraticOffices = new Set<string>(), republicanOffices = new Set<string>();
  for (const contest of results.contests) {
    if (contest.special) continue;
    const key = `${contest.stateCode}|${contest.office}|${contest.district ?? ""}`;
    byDistrict.set(key, [...(byDistrict.get(key) ?? []), contest]);
    if (contest.party === "Democratic") democraticOffices.add(`${contest.stateCode}|${contest.office}`);
    if (contest.party === "Republican") republicanOffices.add(`${contest.stateCode}|${contest.office}`);
  }
  return {
    byDistrict, democraticOffices, republicanOffices,
    partisanStates: new Set(results.states.filter((state) => state.system === "partisan").map((state) => state.stateCode)),
    states: new Set(results.states.map((state) => state.stateCode)),
  };
}

/** First initial and last name token, so "Robert Smith" on one ballot matches "Robert J. Smith Jr." on the other. */
const person = (name: string): string => {
  const tokens = name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, " ").split(/\s+/).filter((token) => token && !["jr", "sr", "ii", "iii", "iv"].includes(token));
  return `${tokens[0]?.[0] ?? ""}|${tokens.at(-1) ?? ""}`;
};

export function democraticFiling(index: DemocraticFilingIndex, seat: Readonly<{ stateCode: string; office: PrimaryOffice; district: string }>): DemocraticFiling {
  const office = `${seat.stateCode}|${seat.office}`;
  if (!index.states.has(seat.stateCode) || PARTIAL_STATES.has(seat.stateCode) || !index.partisanStates.has(seat.stateCode)) return "unknown";
  const contests = index.byDistrict.get(`${office}|${seat.district}`) ?? [];
  if (contests.some((contest) => contest.system !== "partisan")) return "unknown";
  // A nominee the state named without a count was unopposed on that ballot, which outweighs any count on the other.
  const weight = (contest: StatePrimaryContest, votes: number): number => contest.unopposedWithoutCount ? Number.POSITIVE_INFINITY : votes;
  const republicanVotes = new Map<string, number>();
  for (const contest of contests.filter((each) => each.party === "Republican")) {
    for (const candidate of contest.candidates.filter((each) => !each.writeIn)) republicanVotes.set(person(candidate.name), Math.max(republicanVotes.get(person(candidate.name)) ?? -1, weight(contest, candidate.votes)));
  }
  const filed = contests.some((contest) => contest.party === "Democratic" && contest.candidates.some((candidate) => !candidate.writeIn && weight(contest, candidate.votes) >= (republicanVotes.get(person(candidate.name)) ?? -1)));
  if (filed) return "democrat_filed";
  if (!index.democraticOffices.has(office)) return "unknown";
  // Where both parties' primaries are retained, a district with no contest at all is a gap, not evidence.
  if (contests.length === 0 && index.republicanOffices.has(office)) return "unknown";
  return "no_democrat_filed";
}
