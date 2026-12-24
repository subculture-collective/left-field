import type { RawGeneralContest, StateGeneralSource } from "../state-legislative-general-results";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Seats a state filled without putting them on the November ballot.
 *
 * Hawaii and Oklahoma print no general-election race when only one candidate was nominated, so their November files
 * have no row for the seat, and for a long time it had no result here. The primary files say who the one nominee
 * was: the winner of the runoff, else the most votes in the party's primary, else the only candidate who filed. A
 * district gets a contest only when it is on no November ballot and exactly one party's nominee is left. Two nominees
 * and no November race would mean one withdrew; without a source that says so, the seat stays without a result.
 *
 * The contest carries no votes: nobody voted in it. It counts as uncontested, dated the day of that year's general.
 */
export interface Nominee { readonly chamber: "upper" | "lower"; readonly district: string; readonly rawParty: string; readonly name: string; readonly sourceId: string }

const keyOf = (chamber: string, district: string): string => `${chamber}|${district}`;
const CHAMBERS: Readonly<Record<string, Nominee["chamber"]>> = { state_upper: "upper", state_lower: "lower" };

/** One nominee per party and district, over every source of a primary adapter. Unexpired-term primaries are left out. */
export function legislativeNominees(primary: StatePrimaryAdapter, readSource: (sourceId: string) => Buffer): Nominee[] {
  const rounds = new Map<string, { contest: RawPrimaryContest; sourceId: string }[]>();
  for (const source of primary.sources) for (const contest of primary.parse(readSource(source.id), source, readSource)) {
    if (!CHAMBERS[contest.office] || contest.special || contest.rawParty === null) continue;
    const key = `${contest.office}|${contest.district}|${contest.rawParty}`;
    rounds.set(key, [...(rounds.get(key) ?? []), { contest, sourceId: source.id }]);
  }
  return [...rounds.values()].map((own) => {
    const { contest, sourceId } = own.find((round) => round.contest.stage === "runoff") ?? own[0]!;
    const named = contest.candidates.filter((candidate) => !candidate.writeIn), marked = named.filter((candidate) => candidate.winner);
    const most = Math.max(...named.map((candidate) => candidate.votes ?? 0)), leaders = marked.length > 0 ? marked : named.filter((candidate) => (candidate.votes ?? 0) === most);
    if (leaders.length !== 1) throw new Error(`LEFT_OFF_BALLOT_NOMINEE:${primary.stateCode}:${contest.office}:${contest.district}:${contest.rawParty}`);
    return { chamber: CHAMBERS[contest.office]!, district: contest.district!, rawParty: contest.rawParty!, name: leaders[0]!.name, sourceId };
  });
}

/** The contests `source` settles: districts with one nominee and no race in `onBallot`. */
export function leftOffBallot(nominees: readonly Nominee[], onBallot: readonly RawGeneralContest[], source: StateGeneralSource, generalDate: string): RawGeneralContest[] {
  const held = new Set(onBallot.filter((contest) => (contest.electionKind ?? "general") === "general").map((contest) => keyOf(contest.chamber, contest.district)));
  return nominees.filter((nominee) => nominee.sourceId === source.id && !held.has(keyOf(nominee.chamber, nominee.district))
    && nominees.filter((other) => other.chamber === nominee.chamber && other.district === nominee.district).length === 1)
    .map(({ chamber, district, rawParty, name }) => ({ chamber, district, electionDate: generalDate, candidates: [{ name, rawParty, votes: null }] }));
}
