import { readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import type { EvidenceParty } from "./evidence-party";
import { byteCompare, hash } from "./shared";
import { parsedParentIds, parsedSourceId, readStateLegislativeGeneralResults, STATE_LEGISLATIVE_GENERAL_RESULTS, type StateLegislativeGeneralResults } from "./state-legislative-general-results";
import { ALASKA_SENATE_2024_PRIMARY } from "./state-primary/alaska";
import { ARKANSAS_SENATE_2024_PRIMARY } from "./state-primary/arkansas";
import { CALIFORNIA_SENATE_2024_PRIMARY } from "./state-primary/california";
import { COLORADO_SENATE_2024_PRIMARY } from "./state-primary/colorado";
import { DELAWARE_SENATE_2024_PRIMARY } from "./state-primary/delaware";
import { DISTRICT_OF_COLUMBIA_COUNCIL_2024_PRIMARY } from "./state-primary/district-of-columbia";
import { FLORIDA_SENATE_2024_PRIMARY } from "./state-primary/florida";
import { HAWAII_SENATE_2024_PRIMARY } from "./state-primary/hawaii";
import { ILLINOIS_SENATE_2024_PRIMARY } from "./state-primary/illinois";
import { IOWA_SENATE_2024_PRIMARY } from "./state-primary/iowa";
import { KANSAS_SENATE_2024_PRIMARY } from "./state-primary/kansas";
import { KENTUCKY_SENATE_2024_PRIMARY } from "./state-primary/kentucky";
import { LOUISIANA_LEGISLATIVE_PRIMARY } from "./state-primary/louisiana";
import { MISSISSIPPI_LEGISLATIVE_PRIMARY } from "./state-primary/mississippi";
import { MONTANA_SENATE_2024_PRIMARY } from "./state-primary/montana";
import { NEBRASKA_LEGISLATURE_2024_PRIMARY } from "./state-primary/nebraska";
import { NEVADA_SENATE_2024_PRIMARY } from "./state-primary/nevada";
import { NEW_JERSEY_LEGISLATIVE_PRIMARY } from "./state-primary/new-jersey";
import { NEW_MEXICO_SENATE_2024_PRIMARY } from "./state-primary/new-mexico";
import { NORTH_DAKOTA_SENATE_2024_PRIMARY } from "./state-primary/north-dakota";
import { OKLAHOMA_SENATE_2024_PRIMARY } from "./state-primary/oklahoma";
import { OREGON_SENATE_2024_PRIMARY } from "./state-primary/oregon";
import { PENNSYLVANIA_SENATE_2024_PRIMARY } from "./state-primary/pennsylvania";
import { SOUTH_CAROLINA_SENATE_2024_PRIMARY } from "./state-primary/south-carolina";
import { TEXAS_SENATE_2024_PRIMARY } from "./state-primary/texas";
import { UTAH_SENATE_2024_PRIMARY } from "./state-primary/utah";
import { VIRGINIA_LEGISLATIVE_PRIMARY } from "./state-primary/virginia";
import { WASHINGTON_SENATE_2024_PRIMARY } from "./state-primary/washington";
import { WISCONSIN_SENATE_2024_PRIMARY } from "./state-primary/wisconsin";
import { parseStatePrimaryAdapter, type StatePrimaryAdapter, type StatePrimaryContest } from "./state-primary-results-2026";

/**
 * Official primary returns from before 2026, for state-legislative seats that
 * were not on the 2026 ballot: New Jersey's 2023 Senate and 2025 Assembly
 * primaries, Virginia's 2023 Senate and 2025 House of Delegates primaries,
 * Mississippi's and Louisiana's 2023 primaries for both chambers, and the 2024
 * state Senate primaries of states that elect half their senators at
 * a time. An adapter reads only the chamber whose members still serve that term.
 *
 * They are a package of their own so that they cannot count as a 2026 outcome:
 * the seat outcome ledger and the Democratic filing check read only
 * `state-primary-results-2026-v1`, and each builder refuses the other's
 * cycles. The state-legislative score reads both.
 *
 * Many states do not print a primary nobody ran in. For every district and major
 * party with no primary contest, `withoutPrimary` says what the certified
 * general election of the same year shows: the party's nominees, chosen
 * without a state-run primary (a sole filer, a convention, a committee or a
 * party-run "firehouse" primary; the returns do not say which), or no
 * candidate. Such a nomination is never recorded as an unopposed primary. A
 * primary with every party on one ballot nominates nobody, so it has no such rows.
 */
export interface PartyWithoutPrimary {
  readonly stateCode: string;
  readonly office: "state_lower" | "state_upper" | "state_unicameral";
  readonly district: string;
  readonly party: EvidenceParty;
  readonly cycleYear: number;
  readonly disposition: "nominated_without_primary" | "no_candidate";
  /** The party's candidates on the general-election ballot, as the certified returns print them. */
  readonly nominees: readonly string[];
  readonly generalContestId: string;
  readonly generalSourceId: string;
}

export interface EarlierStatePrimaryResults {
  readonly schema: "state-primary-results-2023-2025-v1";
  readonly version: 1;
  readonly methodology: Readonly<{ source: "official_state_election_authority_returns_per_state"; winnerInference: false; withoutPrimary: "party_candidates_in_the_certified_general_election_of_the_same_year" }>;
  readonly parents: readonly Readonly<{ id: string; packageSha256: string }>[];
  readonly sourceIds: readonly string[];
  readonly contests: readonly StatePrimaryContest[];
  readonly withoutPrimary: readonly PartyWithoutPrimary[];
  readonly summary: Readonly<{ states: number; contests: number; nominatedWithoutPrimary: number; noCandidate: number }>;
  readonly packageSha256: string;
}

export const EARLIER_STATE_PRIMARY_ADAPTERS: readonly StatePrimaryAdapter[] = [
  ALASKA_SENATE_2024_PRIMARY,
  ARKANSAS_SENATE_2024_PRIMARY,
  CALIFORNIA_SENATE_2024_PRIMARY,
  COLORADO_SENATE_2024_PRIMARY,
  DELAWARE_SENATE_2024_PRIMARY,
  DISTRICT_OF_COLUMBIA_COUNCIL_2024_PRIMARY,
  FLORIDA_SENATE_2024_PRIMARY,
  HAWAII_SENATE_2024_PRIMARY,
  ILLINOIS_SENATE_2024_PRIMARY,
  IOWA_SENATE_2024_PRIMARY,
  KANSAS_SENATE_2024_PRIMARY,
  KENTUCKY_SENATE_2024_PRIMARY,
  LOUISIANA_LEGISLATIVE_PRIMARY,
  MISSISSIPPI_LEGISLATIVE_PRIMARY,
  MONTANA_SENATE_2024_PRIMARY,
  NEBRASKA_LEGISLATURE_2024_PRIMARY,
  NEVADA_SENATE_2024_PRIMARY,
  NEW_JERSEY_LEGISLATIVE_PRIMARY,
  NEW_MEXICO_SENATE_2024_PRIMARY,
  NORTH_DAKOTA_SENATE_2024_PRIMARY,
  OKLAHOMA_SENATE_2024_PRIMARY,
  OREGON_SENATE_2024_PRIMARY,
  PENNSYLVANIA_SENATE_2024_PRIMARY,
  SOUTH_CAROLINA_SENATE_2024_PRIMARY,
  TEXAS_SENATE_2024_PRIMARY,
  UTAH_SENATE_2024_PRIMARY,
  VIRGINIA_LEGISLATIVE_PRIMARY,
  WASHINGTON_SENATE_2024_PRIMARY,
  WISCONSIN_SENATE_2024_PRIMARY,
];

export const EARLIER_STATE_PRIMARY_RESULTS = {
  id: "state-primary-results-2023-2025-v1",
  path: "data/metadata/state-primary-results-2023-2025-v1.json",
  url: "urn:dsa-seats:state-primary-results-2023-2025:v1",
  parentIds: (): string[] => [...EARLIER_STATE_PRIMARY_ADAPTERS.flatMap((adapter) => adapter.sources.flatMap(parsedParentIds)), STATE_LEGISLATIVE_GENERAL_RESULTS.id],
} as const;

const PACKAGE_DOMAIN = "dsa-seats:state-primary-results-2023-2025-package:v1";
const fail = (code: string): never => { throw new Error(`EARLIER_STATE_PRIMARY_${code}`); };

export function buildEarlierStatePrimaryResults(
  root = process.cwd(), lock: SourceLock = readSourceLock(root), general: StateLegislativeGeneralResults = readStateLegislativeGeneralResults(root, lock),
  adapters: readonly StatePrimaryAdapter[] = EARLIER_STATE_PRIMARY_ADAPTERS,
): EarlierStatePrimaryResults {
  const contests: StatePrimaryContest[] = [], withoutPrimary: PartyWithoutPrimary[] = [];
  for (const adapter of adapters) {
    if (adapter.sources.some((source) => source.cycleYear >= 2026)) fail(`CYCLE:${adapter.stateCode}`);
    const own = parseStatePrimaryAdapter(adapter, (source) => { if (!source.withoutAddresses) readRetainedSource(lock, source.id, root); return readRetainedSource(lock, parsedSourceId(source), root).bytes; });
    contests.push(...own);
    const regular = own.filter((contest) => !contest.special);
    const held = new Set(regular.map((contest) => `${contest.office}|${contest.district}|${contest.party}`));
    // Every district the same year's regular general filled, for each chamber whose primaries are read.
    for (const [office, year] of new Map(regular.map((contest) => [contest.office, contest.electionDate.slice(0, 4)]))) {
      if (office !== "state_lower" && office !== "state_upper" && office !== "state_unicameral") fail(`OFFICE:${adapter.stateCode}:${office}`);
      const generals = general.contests.filter((contest) => contest.stateCode === adapter.stateCode && `state_${contest.chamber}` === office && String(contest.cycleYear) === year && contest.electionKind === "general");
      if (regular.some((contest) => contest.office === office && !generals.some((candidate) => candidate.districtKey === contest.district))) fail(`GENERAL_MISSING:${adapter.stateCode}:${office}:${year}`);
      if (regular.some((contest) => contest.office === office && contest.system !== "partisan")) continue;
      for (const contest of generals) for (const party of ["Democratic", "Republican"] as const) {
        if (held.has(`${office}|${contest.districtKey}|${party}`)) continue;
        const nominees = contest.candidates.filter((candidate) => candidate.party === party && !candidate.writeIn).map((candidate) => candidate.name);
        withoutPrimary.push({
          stateCode: adapter.stateCode, office: office as PartyWithoutPrimary["office"], district: contest.districtKey, party, cycleYear: contest.cycleYear,
          disposition: nominees.length > 0 ? "nominated_without_primary" : "no_candidate", nominees, generalContestId: contest.contestId, generalSourceId: contest.sourceId,
        });
      }
    }
  }
  contests.sort((left, right) => byteCompare(left.contestId, right.contestId));
  withoutPrimary.sort((left, right) => byteCompare(`${left.generalContestId}|${left.party}`, `${right.generalContestId}|${right.party}`));
  const unsigned = {
    schema: "state-primary-results-2023-2025-v1" as const, version: 1 as const,
    methodology: { source: "official_state_election_authority_returns_per_state" as const, winnerInference: false as const, withoutPrimary: "party_candidates_in_the_certified_general_election_of_the_same_year" as const },
    parents: [{ id: STATE_LEGISLATIVE_GENERAL_RESULTS.id, packageSha256: general.packageSha256 }],
    sourceIds: adapters.flatMap((adapter) => adapter.sources.map((source) => source.id)), contests, withoutPrimary,
    summary: { states: adapters.length, contests: contests.length, nominatedWithoutPrimary: withoutPrimary.filter((row) => row.disposition === "nominated_without_primary").length, noCandidate: withoutPrimary.filter((row) => row.disposition === "no_candidate").length },
  };
  return { ...unsigned, packageSha256: hash(PACKAGE_DOMAIN, unsigned) };
}

export function readEarlierStatePrimaryResults(root = process.cwd(), lock: SourceLock = readSourceLock(root)): EarlierStatePrimaryResults {
  const { value } = readPinnedPackage<EarlierStatePrimaryResults>(lock, EARLIER_STATE_PRIMARY_RESULTS.id, PACKAGE_DOMAIN, root);
  if (value.schema !== "state-primary-results-2023-2025-v1" || value.methodology.winnerInference !== false || value.contests.length !== value.summary.contests) fail("PINNED_INVALID");
  return value;
}
