import { housePriorityBriefsV10, type PublicPriorityBrief } from "@/lib/house-priority-index";

import { readHouseIncumbentCandidacy, type OpenSeatSignal } from "./house-incumbent-candidacy";
import { congressHolderName, knownNamesOf, type HolderName } from "./holder-name-match";
import { republicanRouteScore } from "./house-score-v09-active";
import { readHouseScoreV10ActiveProjection } from "./house-score-v10-active";
import { readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { resolveHolderPrimary } from "./seat-outcome-resolver";
import { byteCompare, hash } from "./shared";
import { primaryContestEvidence, readStatePrimaryResults2026, STATE_PRIMARY_RESULTS_2026, type StatePrimaryResults2026 } from "./state-primary-results-2026";

/**
 * House score v0.11: open-seat handling for incumbents who have filed for the
 * Senate in 2026 (the FEC candidate master, via house-incumbent-candidacy-v1).
 *
 * For those seats the incumbent-specific components are omitted and the
 * present weights renormalized, as the index does for any missing component:
 *   Democratic  cash and alignment omitted -> score = structural baseline
 *   Republican  cash omitted -> v0.9 route over competitiveness, local context, state contestation
 * The House committee's cash on hand is still reported, but it no longer
 * reads as incumbent vulnerability. Every other seat carries v0.10 unchanged.
 *
 * A Senate filing alone does not open a seat: an incumbent whose own 2026 House
 * primary nominated them is running for it (Russell Fry, SC-07), as the outcome
 * ledger also reads it. Such a row keeps the filing and names the primary.
 * Retirements and runs for state office are not visible in federal filings;
 * those seats are unchanged and the caveat stands.
 */
export interface HouseScoreV11ActiveRow {
  readonly seatCycleId: string;
  readonly districtLabel: string;
  readonly incumbentParty: "Democratic" | "Republican";
  readonly previousScoreVersion: "v0.10";
  readonly previousScore: number;
  readonly activeScoreVersion: "v0.11";
  readonly activeScore: number;
  readonly openSeatSignal: OpenSeatSignal;
  readonly senateCandidateIds: readonly string[];
  /** The House primary that nominated an incumbent who also filed for the Senate, so the seat is not open. */
  readonly ownSeatPrimaryId: string | null;
  readonly omittedComponents: readonly string[];
  readonly movementFromV10: number;
  readonly parentV10RowSha256: string;
  readonly rowSha256: string;
}

export interface HouseScoreV11ActiveProjection {
  readonly schema: "house-score-v11-active-projection-v1";
  readonly version: 1;
  readonly methodology: Readonly<{ status: "active"; openSeatSource: "house-incumbent-candidacy-v1"; notOpenWhen: "own_2026_house_primary_nominated_the_incumbent"; openSeatTreatment: "omit_incumbent_components_and_renormalize"; democraticOpenSeat: "structural_baseline_only"; republicanOpenSeat: "route_without_cash"; retirementsAndStateOffice: "not_observed_unchanged"; sourceWinnerInference: false }>;
  readonly parents: readonly Readonly<{ id: string; packageSha256: string }>[];
  readonly rows: readonly HouseScoreV11ActiveRow[];
  readonly summary: Readonly<{ seats: 430; openSeats: number; democraticOpenSeats: number; republicanOpenSeats: number; changedSeats: number; unchangedSeats: number; maxAbsoluteMovement: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

/** The roster the candidacy facts are matched on. */
const CONGRESS_ROSTER_ID = "congress-legislators-current-20260804";

export const HOUSE_SCORE_V11 = {
  id: "house-score-v11-active-projection-v1",
  path: "data/metadata/house-score-v11-active-projection-v1.json",
  url: "urn:dsa-seats:house-score-v11-active-projection:v1",
  parentIds: ["house-score-v10-active-projection-v1", "house-incumbent-candidacy-v1", STATE_PRIMARY_RESULTS_2026.id, CONGRESS_ROSTER_ID],
} as const;

const one = (value: number): number => Math.round(value * 10) / 10;
const fail = (code: string): never => { throw new Error(`HOUSE_V11_${code}`); };
const driver = (brief: PublicPriorityBrief, key: string): number | null => { const value = brief.scoreDrivers.find((item) => item.key === key)?.score; if (value === undefined) fail(`DRIVER_MISSING:${brief.districtLabel}:${key}`); return value as number | null; };

/** The House primary that nominated this incumbent for the seat they hold, if one is retained. */
export function ownSeatNomination(results: Pick<StatePrimaryResults2026, "contests">, seat: Readonly<{ districtLabel: string; incumbentParty: "Democratic" | "Republican" }>, holder: HolderName): string | null {
  const [stateCode, district] = seat.districtLabel.split("-") as [string, string];
  const rounds = results.contests.filter((contest) => contest.stateCode === stateCode && contest.office === "us_house" && contest.district === district && !contest.special && (contest.party === seat.incumbentParty || contest.system !== "partisan"));
  const primary = resolveHolderPrimary(rounds.map(primaryContestEvidence), holder, stateCode);
  return primary.status === "won" ? primary.contestId : null;
}

export function buildHouseScoreV11ActiveProjection(root = process.cwd(), lock: SourceLock = readSourceLock(root)): HouseScoreV11ActiveProjection {
  const v10 = readHouseScoreV10ActiveProjection(root, lock);
  const candidacy = readHouseIncumbentCandidacy(root, lock);
  const parentById = new Map(v10.rows.map((row) => [row.seatCycleId, row]));
  const candidacyById = new Map(candidacy.rows.map((row) => [row.seatCycleId, row]));
  const primaries = readStatePrimaryResults2026(root, lock);
  const names = new Map((JSON.parse(readRetainedSource(lock, CONGRESS_ROSTER_ID, root).bytes.toString("utf8")) as { id?: { bioguide?: string }; name?: Parameters<typeof congressHolderName>[0] }[]).map((person) => [person.id?.bioguide, person.name]));
  const v09 = new Map(readPinnedPackage<{ packageSha256: string; rows: readonly { seatCycleId: string; republicanRoute: { competitiveness: number; localContext: number | null; stateContestation: number | null } | null }[] }>(lock, "house-score-v09-active-projection-v1", "dsa-seats:house-score-v09-active-package:v1", root).value.rows.map((row) => [row.seatCycleId, row]));

  const rows = housePriorityBriefsV10().map((brief): HouseScoreV11ActiveRow => {
    const parent = parentById.get(brief.seatCycleId) ?? fail(`PARENT_MISSING:${brief.seatCycleId}`);
    const seat = candidacyById.get(brief.seatCycleId) ?? fail(`CANDIDACY_MISSING:${brief.seatCycleId}`);
    if (parent.activeScore !== brief.provisionalTargetScore) fail(`PARENT_JOIN_INVALID:${brief.seatCycleId}`);
    let activeScore = parent.activeScore;
    const omitted: string[] = [];
    const ownSeatPrimaryId = seat.openSeatSignal === null ? null : ownSeatNomination(primaries, brief, { ...congressHolderName(names.get(brief.bioguideId) ?? fail(`PERSON_MISSING:${brief.bioguideId}`)), ...knownNamesOf(brief.bioguideId) });
    const openSeatSignal = ownSeatPrimaryId === null ? seat.openSeatSignal : null;
    if (openSeatSignal !== null) {
      if (brief.incumbentParty === "Republican") {
        const route = v09.get(brief.seatCycleId)?.republicanRoute ?? fail(`ROUTE_MISSING:${brief.seatCycleId}`);
        activeScore = republicanRouteScore({ competitiveness: route.competitiveness, cashVulnerability: null, localContext: route.localContext, stateContestation: route.stateContestation }).score;
        omitted.push("cash_vulnerability");
      } else {
        if (driver(brief, "incumbent_alignment_gap") === null) fail(`ALIGNMENT_MISSING:${brief.seatCycleId}`);
        activeScore = one(brief.baselineTargetScore);
        omitted.push("incumbent_alignment_gap", "cash_vulnerability");
      }
    }
    const unsigned = {
      seatCycleId: brief.seatCycleId, districtLabel: brief.districtLabel, incumbentParty: brief.incumbentParty,
      previousScoreVersion: "v0.10" as const, previousScore: parent.activeScore, activeScoreVersion: "v0.11" as const, activeScore,
      openSeatSignal, senateCandidateIds: seat.senateFilings.map((filing) => filing.candidateId), ownSeatPrimaryId, omittedComponents: omitted,
      movementFromV10: one(activeScore - parent.activeScore), parentV10RowSha256: parent.rowSha256,
    };
    return { ...unsigned, rowSha256: hash("dsa-seats:house-score-v11-active-row:v1", unsigned) };
  }).sort((left, right) => byteCompare(left.seatCycleId, right.seatCycleId));
  if (rows.length !== 430 || new Set(rows.map((row) => row.seatCycleId)).size !== 430) fail("CLOSURE_INVALID");
  const open = rows.filter((row) => row.openSeatSignal !== null), changed = rows.filter((row) => row.movementFromV10 !== 0);
  const summary = {
    seats: 430 as const, openSeats: open.length, democraticOpenSeats: open.filter((row) => row.incumbentParty === "Democratic").length, republicanOpenSeats: open.filter((row) => row.incumbentParty === "Republican").length,
    changedSeats: changed.length, unchangedSeats: rows.length - changed.length, maxAbsoluteMovement: one(Math.max(...rows.map((row) => Math.abs(row.movementFromV10)))),
  };
  const unsigned = {
    schema: "house-score-v11-active-projection-v1" as const, version: 1 as const,
    methodology: { status: "active" as const, openSeatSource: "house-incumbent-candidacy-v1" as const, notOpenWhen: "own_2026_house_primary_nominated_the_incumbent" as const, openSeatTreatment: "omit_incumbent_components_and_renormalize" as const, democraticOpenSeat: "structural_baseline_only" as const, republicanOpenSeat: "route_without_cash" as const, retirementsAndStateOffice: "not_observed_unchanged" as const, sourceWinnerInference: false as const },
    parents: [{ id: "house-score-v10-active-projection-v1", packageSha256: v10.packageSha256 }, { id: "house-incumbent-candidacy-v1", packageSha256: candidacy.packageSha256 }, { id: STATE_PRIMARY_RESULTS_2026.id, packageSha256: primaries.packageSha256 }],
    rows, summary, rowSetSha256: hash("dsa-seats:house-score-v11-active-row-set:v1", rows),
  };
  return { ...unsigned, packageSha256: hash("dsa-seats:house-score-v11-active-package:v1", unsigned) };
}

export function readHouseScoreV11ActiveProjection(root = process.cwd(), lock: SourceLock = readSourceLock(root)): HouseScoreV11ActiveProjection {
  const { value } = readPinnedPackage<HouseScoreV11ActiveProjection>(lock, HOUSE_SCORE_V11.id, "dsa-seats:house-score-v11-active-package:v1", root);
  if (value.schema !== "house-score-v11-active-projection-v1" || value.version !== 1 || value.methodology.status !== "active" || value.summary.seats !== 430 || !Array.isArray(value.rows) || value.rows.length !== 430) fail("PROJECTION_INVALID");
  return value;
}
