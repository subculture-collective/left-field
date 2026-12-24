import type { PriorityChamber, PriorityRoute } from "@/lib/house-priority-index";

import { GOVERNOR_SCORE_V01 } from "./governor-score-v01";
import { congressHolderName, holderMatches, knownNamesOf, type HolderName } from "./holder-name-match";
import { readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { PRE_ELECTION_SNAPSHOT_2026, readPreElectionSnapshot2026, type PreElectionSeatRow, type PreElectionSnapshot2026 } from "./pre-election-snapshot-2026";
import { CONGRESS_LEGISLATORS_BASELINE_ID, readRefreshInputs } from "./refresh-inputs";
import {
  buildPrimaryEvidenceIndex, congressRosterIdsSince2026, CERTIFIED_COUNT_STATUSES, HOUSE_INCUMBENT_CANDIDACY_ID, HOUSE_PRIMARY_2026_ARTIFACT_IDS, houseLabelEntries, primaryEvidenceForSeat, readHouseCandidacyEvidence, readHousePrimaryEvidence2026,
  readReviewedHousePrimaryEvidence2026, readStateLegislativePrimaryEvidence2026, readSuccessors, REVIEWED_HOUSE_PRIMARY_2026_IDS, STATE_LEGISLATIVE_PRIMARY_CONTEXT_ID, stateDistrictEntries, stateLegislativePrimaryCatalogIds2026,
  GENERAL_ELECTION_DATE_2026, seatPrimaryKey, stateLegislativeGeneralEntries, statePrimaryEntries, type Legislator, type PrimaryEvidence, type PrimaryEvidenceIndex, type SuccessorRosters,
} from "./seat-outcome-evidence";
import { OUTCOMES, RESOLUTION_ORDER, resolveOutcome, type Outcome, type Resolution } from "./seat-outcome-resolver";
import { byteCompare, hash } from "./shared";
import { readStateLegislativeGeneralResults, STATE_LEGISLATIVE_GENERAL_RESULTS } from "./state-legislative-general-results";
import { readRosterMembers, STATE_LEGISLATIVE_ROSTER } from "./state-legislative-roster";
import { readStatePrimaryResults2026, STATE_PRIMARY_RESULTS_2026, type PrimaryOffice } from "./state-primary-results-2026";

/**
 * The seat outcome ledger: every seat the pre-election index carried, joined
 * to the 2026 evidence retained at the refresh snapshot and resolved to an
 * outcome with its grade. Rebuilt by every `rapid:publish`; the frozen
 * snapshot it joins to never changes, so the comparison block always reads
 * the same pre-election scores against the latest evidence.
 */
/** Every state's roster on election day. They name each state legislator in the frozen index, whoever has left since. */
const electionDayRosterIds = (lock: SourceLock): string[] => lock.entries.map((entry) => entry.id).filter((id) => /^openstates-people-[a-z]{2}-/.test(id) && id.endsWith(GENERAL_ELECTION_DATE_2026.replace(/-/g, "")));

export const SEAT_OUTCOME_LEDGER = {
  id: "seat-outcome-ledger-v1",
  path: "data/metadata/seat-outcome-ledger-v1.json",
  url: "urn:dsa-seats:seat-outcome-ledger:v1",
  parentIds: (root: string, lock: SourceLock): readonly string[] => [
    PRE_ELECTION_SNAPSHOT_2026.id, HOUSE_INCUMBENT_CANDIDACY_ID, ...HOUSE_PRIMARY_2026_ARTIFACT_IDS, ...REVIEWED_HOUSE_PRIMARY_2026_IDS, STATE_PRIMARY_RESULTS_2026.id,
    STATE_LEGISLATIVE_PRIMARY_CONTEXT_ID, ...stateLegislativePrimaryCatalogIds2026(root, lock),
    STATE_LEGISLATIVE_GENERAL_RESULTS.id, STATE_LEGISLATIVE_ROSTER.id, GOVERNOR_SCORE_V01.id, CONGRESS_LEGISLATORS_BASELINE_ID, ...congressRosterIdsSince2026(root, lock), ...electionDayRosterIds(lock),
  ],
} as const;

const PACKAGE_DOMAIN = "dsa-seats:seat-outcome-ledger-package:v1";
export type ScoreBand = "70+" | "50-69.9" | "<50";
export const SCORE_BANDS: readonly ScoreBand[] = ["70+", "50-69.9", "<50"];
export const scoreBandOf = (score: number): ScoreBand => score >= 70 ? "70+" : score >= 50 ? "50-69.9" : "<50";
const CHAMBERS: readonly PriorityChamber[] = ["house", "senate", "governor", "state_house", "state_senate"];
const ROUTES: readonly PriorityRoute[] = ["deep_blue", "aipac_supported_blue", "republican_fringe_general", "democratic_incumbent_primary"];

export type OutcomeCounts = Readonly<Record<Outcome, number>>;

/**
 * Where the holder's 2026 primary stands, for seats on the 2026 ballot. A won primary settles no outcome, so the
 * outcome comparison counts it as unknown; this record keeps it, which gives each band a settled denominator.
 */
export type PrimaryStage = "won" | "lost" | "pending" | "not_on_ballot" | "other_office" | "unknown";
export const PRIMARY_STAGES: readonly PrimaryStage[] = ["unknown", "won", "lost", "pending", "not_on_ballot", "other_office"];
export type PrimaryStageCounts = Readonly<Record<PrimaryStage, number>>;

export interface SeatOutcomeRow extends Omit<PreElectionSeatRow, "rowSha256">, Resolution {
  readonly observedAt: string;
  readonly rowSha256: string;
}

export interface SeatOutcomeLedger {
  readonly schema: "seat-outcome-ledger-v1";
  readonly version: 1;
  readonly snapshotId: string;
  readonly observedAt: string;
  readonly methodology: Readonly<{ winnerInference: false; resolutionOrder: readonly string[]; certifiedCountStatuses: readonly string[]; holderMatch: string; successorPairing: string }>;
  readonly rows: readonly SeatOutcomeRow[];
  readonly summary: Readonly<{ seats: number; upIn2026: number; byOutcome: OutcomeCounts; byChamber: Readonly<Record<PriorityChamber, OutcomeCounts>> }>;
  readonly comparison: Readonly<{
    bands: readonly ScoreBand[];
    byChamberRoute: readonly Readonly<{ chamber: PriorityChamber; route: PriorityRoute; band: ScoreBand; counts: OutcomeCounts }>[];
    byRankQuartile: readonly Readonly<{ quartile: 1 | 2 | 3 | 4; counts: OutcomeCounts }>[];
  }>;
  readonly primaryComparison: Readonly<{
    stages: readonly PrimaryStage[];
    byChamberRoute: readonly Readonly<{ chamber: PriorityChamber; route: PriorityRoute; band: ScoreBand; counts: PrimaryStageCounts }>[];
  }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

const fail = (code: string): never => { throw new Error(`SEAT_OUTCOME_LEDGER_${code}`); };
const countOutcomes = (rows: readonly SeatOutcomeRow[]): OutcomeCounts => Object.fromEntries(OUTCOMES.map((outcome) => [outcome, rows.filter((row) => row.outcome === outcome).length])) as Record<Outcome, number>;

export function primaryStageOf(row: Pick<SeatOutcomeRow, "seatId" | "stage" | "candidacy" | "primary">): PrimaryStage {
  if (row.stage !== "up_in_2026") return fail(`PRIMARY_STAGE_NOT_UP:${row.seatId}`);
  if (row.candidacy === "filed_for_other_office") return "other_office";
  if (row.candidacy === "not_on_primary_ballot") return "not_on_ballot";
  const status = row.primary.status;
  return status === "not_applicable" ? fail(`PRIMARY_STAGE_UNEXPECTED:${row.seatId}`) : status;
}
const countPrimaryStages = (rows: readonly SeatOutcomeRow[]): PrimaryStageCounts => {
  const counts = Object.fromEntries(PRIMARY_STAGES.map((stage) => [stage, 0])) as Record<PrimaryStage, number>;
  for (const row of rows) counts[primaryStageOf(row)] += 1;
  return counts;
};
export const splitName = (name: string): HolderName => { const tokens = name.trim().split(/\s+/); return { familyName: tokens.at(-1) ?? "", givenName: tokens.length > 1 ? tokens[0]! : "" }; };

/**
 * Family and given names for every frozen holder, from the rosters that name them: the election-day ones for state
 * legislators, and every Congress roster since, newest first. Governors fall back to splitting the display name. Names known beyond the roster are attached by person id.
 */
export function holderNames(root: string, lock: SourceLock, snapshot: PreElectionSnapshot2026): ReadonlyMap<string, HolderName> {
  const congress = new Map<string, HolderName>();
  for (const id of [...congressRosterIdsSince2026(root, lock), CONGRESS_LEGISLATORS_BASELINE_ID]) {
    for (const person of JSON.parse(readRetainedSource(lock, id, root).bytes.toString("utf8")) as Legislator[]) {
      const bioguide = person.id?.bioguide;
      if (bioguide && !congress.has(bioguide) && person.name?.last) congress.set(bioguide, congressHolderName(person.name));
    }
  }
  const legislators = new Map(electionDayRosterIds(lock).flatMap((id) => readRosterMembers(lock, id, root)).map((member) => [member.openStatesId, { familyName: member.familyName, givenName: member.givenName }]));
  return new Map(snapshot.rows.map((row) => [row.seatId, { ...((row.chamber === "house" || row.chamber === "senate" ? congress.get(row.holderId) : legislators.get(row.holderId)) ?? splitName(row.holderName)), ...knownNamesOf(row.holderId) }]));
}

export interface HolderBallots {
  readonly row: PreElectionSeatRow;
  readonly holder: HolderName;
  readonly upIn2026: boolean;
  /** The contests that speak to the holder; empty for a seat that was not on the 2026 ballot. */
  readonly primaries: readonly PrimaryEvidence[];
  readonly generals: readonly PrimaryEvidence[];
}

/** Every frozen holder with the 2026 ballots that speak to them. */
export function ballotEvidence2026(root = process.cwd(), lock: SourceLock = readSourceLock(root), snapshot: PreElectionSnapshot2026 = readPreElectionSnapshot2026(root, lock)): readonly HolderBallots[] {
  // The statewide primary layer speaks for every office it covers in a state; the earlier per-office files fill
  // in only where it has no contest for that office yet.
  const statePrimaries = readStatePrimaryResults2026(root, lock);
  const statewide = statePrimaryEntries(statePrimaries);
  const covered = new Set(statewide.map((entry) => `${entry.stateCode}|${entry.office}`));
  const earlier = [
    ...houseLabelEntries(readHousePrimaryEvidence2026(root, lock)), ...houseLabelEntries(readReviewedHousePrimaryEvidence2026(root, lock)), ...stateDistrictEntries(readStateLegislativePrimaryEvidence2026(root, lock)),
  ].filter((entry) => !covered.has(`${entry.stateCode}|${entry.office}`));
  const primaries = buildPrimaryEvidenceIndex([...statewide, ...earlier]);
  // November generals, state-legislative only until House, Senate and governor canvasses have adapters. The same
  // index and seat lookup serve: a general is an all-party contest, so every holder's party counts it.
  const generalResults = readStateLegislativeGeneralResults(root, lock);
  const generals = buildPrimaryEvidenceIndex(stateLegislativeGeneralEntries(generalResults));
  const names = holderNames(root, lock, snapshot);
  // The frozen next-election year is null where v1.17 retained no returns for the chamber (the Michigan House), and
  // wrong where its baseline predates an election since or a special set it. Retained 2026 evidence puts a state seat
  // on the ballot when it names the holder in the seat's own district, or when it covers every frozen seat in the
  // district, so a two-member district that elects one member at a time is never read as fully up: the November 3
  // generals and specials, or a regular primary.
  const officeOf = (chamber: string): PrimaryOffice => chamber === "lower" ? "state_lower" : chamber === "upper" ? "state_upper" : "state_unicameral";
  const districtKey = (frozen: PreElectionSeatRow): string => {
    const { office, district } = seatPrimaryKey(frozen);
    return `${frozen.stateCode}|${office}|${district ?? ""}`;
  };
  const frozenSeats = new Map<string, number>();
  for (const frozen of snapshot.rows) if (frozen.chamber.startsWith("state_")) frozenSeats.set(districtKey(frozen), (frozenSeats.get(districtKey(frozen)) ?? 0) + 1);
  const generalSeats = new Map<string, number>(), primarySeats = new Map<string, number>();
  for (const contest of generalResults.contests) {
    if (contest.cycleYear !== 2026 || contest.electionDate !== GENERAL_ELECTION_DATE_2026) continue;
    const key = `${contest.stateCode}|${officeOf(contest.chamber)}|${contest.districtKey}`;
    generalSeats.set(key, (generalSeats.get(key) ?? 0) + contest.seats);
  }
  for (const contest of statePrimaries.contests) {
    if (contest.special || contest.district === null) continue;
    const key = `${contest.stateCode}|${contest.office}|${contest.district}`;
    primarySeats.set(key, Math.max(primarySeats.get(key) ?? 0, contest.seats));
  }
  const upIn2026 = (frozen: PreElectionSeatRow): boolean => {
    if (frozen.nextElectionYear === 2026) return true;
    if (!frozen.chamber.startsWith("state_")) return false;
    const key = districtKey(frozen), seats = frozenSeats.get(key) ?? 1;
    const holder = names.get(frozen.seatId);
    const namesHolder = (index: PrimaryEvidenceIndex): boolean => holder !== undefined && (index.byDistrict.get(key) ?? []).some((contest) => contest.candidates.some((candidate) => holderMatches(holder, candidate.name)));
    if (namesHolder(primaries) || namesHolder(generals)) return true;
    return (generalSeats.get(key) ?? 0) >= seats || (primarySeats.get(key) ?? 0) >= seats;
  };
  return snapshot.rows.map((row): HolderBallots => {
    const holder = names.get(row.seatId) ?? fail(`HOLDER_NAME_MISSING:${row.seatId}`), up = upIn2026(row);
    return { row, holder, upIn2026: up, primaries: up ? primaryEvidenceForSeat(primaries, row, holder) : [], generals: up && row.chamber.startsWith("state_") ? primaryEvidenceForSeat(generals, row, holder) : [] };
  });
}

/** `rosters` stands in for the pinned rosters in tests, such as the seated Congress before it exists. */
export function buildSeatOutcomeLedger(root = process.cwd(), lock: SourceLock = readSourceLock(root), rosters: SuccessorRosters = {}): SeatOutcomeLedger {
  const snapshot = readPreElectionSnapshot2026(root, lock);
  const observedAt = readRefreshInputs(root, lock).snapshotDate;
  const candidacy = readHouseCandidacyEvidence(root, lock), successors = readSuccessors(root, lock, snapshot, rosters);
  const rows = ballotEvidence2026(root, lock, snapshot).map(({ row: frozen, ...ballots }): SeatOutcomeRow => {
    const resolution = resolveOutcome({ row: frozen, ...ballots, candidacy: frozen.chamber === "house" ? candidacy.get(frozen.seatId) ?? null : null, successor: successors.get(frozen.seatId) ?? null });
    // The frozen row's own hash is not carried; the ledger row signs the joined record.
    const { rowSha256, ...seat } = frozen;
    void rowSha256;
    const unsigned = { ...seat, ...resolution, observedAt };
    return { ...unsigned, rowSha256: hash("dsa-seats:seat-outcome-row:v1", unsigned) };
  }).sort((left, right) => byteCompare(left.chamber, right.chamber) || byteCompare(left.seatId, right.seatId));

  const scored = rows.filter((row) => row.score !== null);
  const byChamberRoute = CHAMBERS.flatMap((chamber) => ROUTES.flatMap((route) => {
    const own = scored.filter((row) => row.chamber === chamber && row.route === route);
    return own.length === 0 ? [] : SCORE_BANDS.map((band) => ({ chamber, route, band, counts: countOutcomes(own.filter((row) => scoreBandOf(row.score!) === band)) }));
  }));
  const upScored = scored.filter((row) => row.stage === "up_in_2026");
  const primaryByChamberRoute = CHAMBERS.flatMap((chamber) => ROUTES.flatMap((route) => {
    const own = upScored.filter((row) => row.chamber === chamber && row.route === route);
    return own.length === 0 ? [] : SCORE_BANDS.map((band) => ({ chamber, route, band, counts: countPrimaryStages(own.filter((row) => scoreBandOf(row.score!) === band)) }));
  }));
  const quartileSize = scored.length / 4;
  const byRankQuartile = ([1, 2, 3, 4] as const).map((quartile) => ({ quartile, counts: countOutcomes(scored.filter((row) => Math.min(4, Math.ceil((row.rank ?? 0) / quartileSize)) === quartile)) }));
  const unsigned = {
    schema: "seat-outcome-ledger-v1" as const, version: 1 as const, snapshotId: PRE_ELECTION_SNAPSHOT_2026.id, observedAt,
    methodology: {
      winnerInference: false as const, resolutionOrder: [...RESOLUTION_ORDER], certifiedCountStatuses: [...CERTIFIED_COUNT_STATUSES],
      holderMatch: "family_name_tokens_plus_given_name_first_token_or_any_token", successorPairing: "departed_and_arriving_holders_paired_same_party_first_then_in_id_order_within_district",
    },
    rows,
    summary: { seats: rows.length, upIn2026: rows.filter((row) => row.stage === "up_in_2026").length, byOutcome: countOutcomes(rows), byChamber: Object.fromEntries(CHAMBERS.map((chamber) => [chamber, countOutcomes(rows.filter((row) => row.chamber === chamber))])) as Record<PriorityChamber, OutcomeCounts> },
    comparison: { bands: [...SCORE_BANDS], byChamberRoute, byRankQuartile },
    primaryComparison: { stages: [...PRIMARY_STAGES], byChamberRoute: primaryByChamberRoute },
    rowSetSha256: hash("dsa-seats:seat-outcome-row-set:v1", rows.map((row) => row.rowSha256)),
  };
  return { ...unsigned, packageSha256: hash(PACKAGE_DOMAIN, unsigned) };
}

export function readSeatOutcomeLedger(root = process.cwd(), lock: SourceLock = readSourceLock(root)): SeatOutcomeLedger {
  const { value } = readPinnedPackage<SeatOutcomeLedger>(lock, SEAT_OUTCOME_LEDGER.id, PACKAGE_DOMAIN, root);
  if (value.schema !== "seat-outcome-ledger-v1" || value.version !== 1 || value.methodology.winnerInference !== false || value.rows.length !== value.summary.seats) fail("PINNED_INVALID");
  return value;
}
