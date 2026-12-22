import { scoreSeat, type SeatRoute, type SeatScoreDriver } from "@/lib/seat-score";

import { democraticFiling, democraticFilingIndex } from "./democratic-filing";
import { knownNamesOf, uniqueHolderMatch, type HolderName } from "./holder-name-match";
import { resolveHolderPrimary } from "./seat-outcome-resolver";
import { readPinnedPackage, readSourceLock, type SourceLock } from "./intake/source-lock";
import { REFRESH_INPUTS } from "./refresh-inputs";
import { byteCompare, hash } from "./shared";
import { readStateLegislativeGeneralResults, STATE_LEGISLATIVE_GENERAL_RESULTS, type StateGeneralContest, type StateLegislativeGeneralResults } from "./state-legislative-general-results";
import { STATE_LEGISLATIVE_PRIMARY_CONTEXT, type StateLegislativePrimaryContext } from "./state-legislative-primary-context";
import { readStateLegislativeRoster, STATE_LEGISLATIVE_ROSTER, type StateChamber, type StateLegislativeRoster, type StateLegislativeRosterRow } from "./state-legislative-roster";
import { readStatePrimaryResults2026, STATE_PRIMARY_RESULTS_2026, type PrimaryOffice, type StatePrimaryContest, type StatePrimaryResults2026 } from "./state-primary-results-2026";

/**
 * State-legislative score v0.1: every sitting legislator in a covered state on
 * the two-route model, with the seat's own most recent general-election
 * margin as the district baseline.
 *
 * Inputs: the Open States roster (holder, party, chamber, district), the
 * retained official general returns for the state, the roster's Democratic
 * primary evidence where a catalog exists, and state Democratic primary
 * contestation. No state campaign-finance or alignment evidence is retained,
 * so those weights are omitted and the rest renormalized; rows say so.
 *
 * Seats in states without retained returns, districts with no retained
 * contest, and holders who are neither Democratic nor Republican are carried
 * unscored with the reason, never imputed.
 *
 * An older contest never stands in for a seat that was up in a newer cycle
 * the state's returns cover: a district missing from that cycle's file was
 * uncontested and left off the ballot (Florida, Hawaii and Oklahoma do this),
 * or was left out on purpose, so its seat stays `no_contest_for_district`.
 *
 * A Republican-held seat whose baseline had no Democratic candidate is carried
 * as `no_democrat_in_baseline`: its margin of about R+100 says nothing about
 * how the district leans, so it is not scored as safe. In the 2026 generals
 * such seats flipped more often than seats scored on R+25 to R+50 margins.
 *
 * A Republican-held seat up in the retained primary cycle (2026) with no
 * Democratic filer carries `noDemocratFiled` (see democratic-filing.ts).
 *
 * A Democratic holder's primary feasibility comes from their 2026 Democratic
 * primary (first round) wherever `state-primary-results-2026-v1` retains one
 * for the seat, with the holder found the way the outcome ledger finds them
 * (holder-name-match.ts: nicknames, hyphenated and "LAST, First" names);
 * elsewhere it comes from the roster's catalog primary. A holder on an
 * all-party ballot (top-two or top-four), in a primary that elects more than
 * one seat, or not found in their primary gets a named status and no
 * feasibility, never a zero. A holder that primary settles as lost leaves
 * office at the end of the term and is carried as `holder_lost_primary`, so
 * an outgoing holder is not ranked on their own defeat.
 *
 * Returns can be retained before Open States seats the winners. When a
 * seat's contest was held after the roster snapshot, or within the seating
 * window before it (most legislatures seat their members in December or
 * January), and the roster's holder did not finish in the winning places,
 * the roster is stale for that seat:
 * it is carried as `roster_predates_contest` rather than scoring the outgoing
 * holder on their successor's race.
 */
/** Days after a contest in which a roster snapshot may still list the outgoing holder. */
const ROSTER_SEATING_WINDOW_DAYS = 120;
/** The first date on which a roster snapshot is read as seating the winners of a contest held on `electionDate`. */
const rosterCurrentFrom = (electionDate: string): string => new Date(Date.parse(`${electionDate}T00:00:00Z`) + ROSTER_SEATING_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
export type StateLegislativeScoreStatus = "scored" | "state_not_covered" | "no_contest_for_district" | "no_major_party_in_contest" | "holder_party_not_scored" | "roster_predates_contest" | "no_democrat_in_baseline" | "holder_lost_primary";
/** The roster's catalog statuses, plus a 2026 primary that cannot give a share: an all-party ballot, or more than one seat. */
export type PrimaryEvidenceStatus = StateLegislativeRosterRow["primaryEvidence"]["status"] | "all_party_primary" | "multi_seat_primary";

/** The cycle of the retained primary layer (`state-primary-results-2026-v1`). */
const PRIMARY_CYCLE = 2026;
/**
 * Uniform swings toward Democrats, in points, for the summary's wave-adjusted counts. 12.8 was the median seat's
 * swing in the 2026 generals (docs/reviews/pre-election-index-general-assessment-2026-12-04.md). A negative shift
 * is a swing back toward Republicans, which is how a neutral year reads against a baseline held in 2026.
 */
export const SWING_SCENARIOS = [-12.8, -8, -4, 0, 4, 8, 12.8] as const;

/**
 * The Democratic route's blue baseline from the own-race margin. It rises 4 points per point of margin from D+5 to
 * 90 at D+27.5, as the shared curve does, then evenly to 100 at D+100, an uncontested race. The shared curve
 * reaches 100 at D+30, so every seat above that without a primary value tied at the route's ceiling of 86. In the
 * 2026 primaries the margin kept ordering which holders lost above D+30, and replaying v1.17 with this curve moved
 * the score's AUC for losses from 0.576 to 0.601 (docs/reviews/priority-index-release-v1.25-2026-12-11.md).
 */
export const ownRaceBlueBaselineScore = (margin: number): number =>
  one(Math.max(0, Math.min(4 * (margin - 5), 90 + ((Math.min(margin, 100) - 27.5) * 10) / 72.5)));

export interface StateLegislativeScoreV01Row {
  readonly seatId: string;
  readonly seatLabel: string;
  readonly stateCode: string;
  readonly chamber: StateChamber;
  readonly district: string;
  readonly seatSlot: number;
  readonly holderName: string;
  readonly openStatesId: string;
  readonly incumbentParty: string;
  readonly caucus: "Democratic" | "Republican" | null;
  readonly status: StateLegislativeScoreStatus;
  readonly baselineContestId: string | null;
  readonly baselineCycleYear: number | null;
  readonly baselineElectionDate: string | null;
  readonly baselineContested: boolean | null;
  readonly baselineSeats: number | null;
  /** Present only when the baseline contest comes from unofficial returns. */
  readonly baselineResultStatus?: "unofficial";
  /** Present only on a scored Republican-held seat up in the primary cycle whose retained primaries name no Democratic filer. */
  readonly noDemocratFiled?: true;
  /** Own-race Democratic margin over Republican share of all votes cast, in percentage points. */
  readonly ownRaceDemocraticMargin: number | null;
  /** Party the holder ran under in the baseline contest, when the holder is named in it; null otherwise. */
  readonly holderBaselineParty: string | null;
  /** The roster's caucus differs from the major party the holder ran under: a party switch since the election, or a roster error. */
  readonly partyMismatch: boolean;
  readonly primaryFeasibility: number | null;
  readonly primaryEvidenceStatus: PrimaryEvidenceStatus;
  /** The primary the feasibility status was read from; null when none was retained for the seat. */
  readonly primaryEvidenceContestId: string | null;
  readonly primaryEvidenceCycleYear: number | null;
  readonly stateContestation: number | null;
  readonly nextElectionYear: number | null;
  readonly termYears: number;
  readonly route: SeatRoute | null;
  readonly score: number | null;
  readonly blueBaseline: number | null;
  readonly competitiveness: number | null;
  readonly structuralBaseline: number | null;
  readonly availableWeight: number | null;
  readonly coverageMultiplier: number | null;
  readonly drivers: readonly SeatScoreDriver[];
  readonly formula: string | null;
  readonly rowSha256: string;
}

export interface StateLegislativeScoreV01Projection {
  readonly schema: "state-legislative-score-v01-projection-v1";
  readonly version: 1;
  readonly methodology: Readonly<{
    status: "active";
    roster: "openstates_people_current_csv_cc0";
    baseline: "own_race_general_election_democratic_margin_from_official_state_returns";
    baselineSelection: "latest_retained_general_contest_for_the_chamber_and_district_from_the_seats_current_term";
    nextElection: "baseline_cycle_year_plus_chamber_term_length_less_two_after_a_special_general";
    omitted: "finance_alignment_local_context";
    primaryEvidence: "holder_2026_democratic_primary_first_round_else_roster_catalog_primary";
    blueBaseline: "own_race_margin_4_per_point_from_d5_to_90_at_d27_5_then_even_to_100_at_d100";
    winnerInference: false;
  }>;
  readonly parents: readonly Readonly<{ id: string; packageSha256: string | null }>[];
  readonly sourceIds: readonly string[];
  readonly coveredStates: readonly string[];
  readonly rows: readonly StateLegislativeScoreV01Row[];
  readonly summary: Readonly<{
    seats: number; coveredStates: number; scored: number; stateNotCovered: number; noContestForDistrict: number; noMajorPartyInContest: number; holderPartyNotScored: number; partyMismatches: number;
    democraticScored: number; republicanScored: number; primaryFeasibilityValues: number; uncontestedBaselines: number; democraticMaxScore: number | null; republicanMaxScore: number | null;
    /** Seats whose contest postdates the roster and whose holder did not win it; absent when there are none. */
    rosterPredatesContest?: number;
    noDemocratInBaseline: number;
    /** Democratic holders their retained 2026 primary settles as lost: outgoing, so not scored. */
    holderLostPrimary: number;
    /** Scored Republican-held seats flagged `noDemocratFiled`. */
    noDemocratFiled: number;
    /** Scored Republican-held seats by the year of their baseline contest. */
    republicanBaselineCycles: Readonly<Record<string, number>>;
    /** Scored Republican-held seats that would score 50+ and 70+ if every baseline margin moved `shift` points toward Democrats. */
    swingScenarios: readonly Readonly<{ shift: number; atLeast50: number; atLeast70: number }>[];
  }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

export const STATE_LEGISLATIVE_SCORE_V01 = {
  id: "state-legislative-score-v01-projection-v1",
  path: "data/metadata/state-legislative-score-v01-projection-v1.json",
  url: "urn:dsa-seats:state-legislative-score-v01-projection:v1",
  parentIds: (): string[] => [REFRESH_INPUTS.id, STATE_LEGISLATIVE_ROSTER.id, STATE_LEGISLATIVE_GENERAL_RESULTS.id, STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, STATE_PRIMARY_RESULTS_2026.id],
} as const;

const fail = (code: string): never => { throw new Error(`STATE_LEG_SCORE_V01_${code}`); };

/** Term lengths in years. Lower houses serve two years except where noted; senates four except where noted. */
const FOUR_YEAR_LOWER = new Set(["AL", "LA", "MD", "MS", "ND"]);
const TWO_YEAR_UPPER = new Set(["AZ", "CT", "GA", "ID", "ME", "MA", "NH", "NY", "NC", "RI", "SD", "VT"]);
export const termYearsFor = (stateCode: string, chamber: StateChamber): number =>
  chamber === "lower" ? (FOUR_YEAR_LOWER.has(stateCode) ? 4 : 2) : chamber === "unicameral" ? 4 : TWO_YEAR_UPPER.has(stateCode) ? 2 : 4;

export const stateSeatLabel = (stateCode: string, chamber: StateChamber, district: string): string =>
  `${stateCode} ${stateCode === "DC" ? "Council" : chamber === "lower" ? "House" : chamber === "unicameral" ? "Legislature" : "Senate"} ${district}`;

const primaryOfficeOf = (chamber: StateChamber): PrimaryOffice => chamber === "lower" ? "state_lower" : chamber === "upper" ? "state_upper" : "state_unicameral";
const one = (value: number): number => Math.round(value * 10) / 10;

type PrimaryEvidence = Readonly<{ status: PrimaryEvidenceStatus; contestId: string | null; cycleYear: number | null; primaryFeasibility: number | null }>;

/** The roster holder as the name matcher reads them, with any names known beyond the roster. */
const holderNameOf = (seat: StateLegislativeRosterRow): HolderName => ({ familyName: seat.familyName, givenName: seat.givenName, ...knownNamesOf(seat.openStatesId) });

export const statePrimaryKey = (seat: Pick<StateLegislativeRosterRow, "stateCode" | "chamber" | "districtKey">): string => `${seat.stateCode}|${primaryOfficeOf(seat.chamber)}|${seat.districtKey}`;

export type HolderPrimaryShareStatus = Extract<PrimaryEvidenceStatus, "matched" | "all_party_primary" | "holder_not_in_latest_primary" | "multi_seat_primary">;
type HolderPrimaryShare = Readonly<{ status: HolderPrimaryShareStatus; contestId: string | null; primaryFeasibility: number | null }>;

/**
 * Primary feasibility from a holder's own first-round Democratic primary: 100 minus the holder's share of the named
 * candidates' votes. A nominee the state names without a count was unopposed, a share of 100. Null when the contests
 * hold neither a Democratic nor an all-party primary. The House reads its members' primaries with the same rule.
 */
export function holderPrimaryShare(contests: readonly StatePrimaryContest[], holder: HolderName): HolderPrimaryShare | null {
  const democratic = contests.filter((contest) => contest.system === "partisan" && contest.party === "Democratic");
  const allParty = contests.find((contest) => contest.system !== "partisan");
  if (democratic.length === 0) return allParty ? { status: "all_party_primary", contestId: allParty.contestId, primaryFeasibility: null } : null;
  const named = (contest: StatePrimaryContest) => contest.candidates.filter((candidate) => !candidate.writeIn);
  const holderLine = (contest: StatePrimaryContest) => uniqueHolderMatch(holder, named(contest));
  // Several Democratic primaries for one district elect separate positions; the holder's is the one naming them.
  const naming = democratic.filter((candidate) => holderLine(candidate) !== null);
  const contest = democratic.length === 1 ? democratic[0]! : naming.length === 1 ? naming[0]! : null;
  if (!contest) return { status: "holder_not_in_latest_primary", contestId: null, primaryFeasibility: null };
  const { contestId } = contest;
  if (contest.seats > 1) return { status: "multi_seat_primary", contestId, primaryFeasibility: null };
  const line = holderLine(contest), total = named(contest).reduce((sum, candidate) => sum + candidate.votes, 0);
  if (!line) return { status: "holder_not_in_latest_primary", contestId, primaryFeasibility: null };
  if (contest.unopposedWithoutCount) return { status: "matched", contestId, primaryFeasibility: 0 };
  if (total === 0) return { status: "holder_not_in_latest_primary", contestId, primaryFeasibility: null };
  return { status: "matched", contestId, primaryFeasibility: one(100 - one((line.votes / total) * 100)) };
}

/**
 * A Democratic holder's primary evidence. The 2026 first-round Democratic primary for the seat, where retained,
 * stands in for the roster's catalog primary: it is the latest.
 */
export function holderPrimaryEvidence(seat: StateLegislativeRosterRow, rounds: ReadonlyMap<string, readonly StatePrimaryContest[]>): PrimaryEvidence {
  const catalog: PrimaryEvidence = { status: seat.primaryEvidence.status, contestId: seat.primaryEvidence.contestId, cycleYear: seat.primaryEvidence.cycleYear, primaryFeasibility: seat.primaryEvidence.primaryFeasibility };
  if (seat.party !== "Democratic") return catalog;
  const own = holderPrimaryShare((rounds.get(statePrimaryKey(seat)) ?? []).filter((contest) => contest.stage === "primary"), holderNameOf(seat));
  return own === null ? catalog : { status: own.status, contestId: own.contestId, cycleYear: PRIMARY_CYCLE, primaryFeasibility: own.primaryFeasibility };
}

export function buildStateLegislativeScoreV01Projection(
  root = process.cwd(), lock: SourceLock = readSourceLock(root), general: StateLegislativeGeneralResults = readStateLegislativeGeneralResults(root, lock),
  primaries: StatePrimaryResults2026 = readStatePrimaryResults2026(root, lock), roster: StateLegislativeRoster = readStateLegislativeRoster(root, lock),
): StateLegislativeScoreV01Projection {
  const context = readPinnedPackage<StateLegislativePrimaryContext>(lock, STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, "dsa-seats:rapid-state-legislative-primary-context-package:v1", root).value;
  const contestation = new Map(context.stateContext.map((row) => [row.state, row.contestationScore]));
  const covered = new Set(general.states.map((state) => state.stateCode));
  const filings = democraticFilingIndex(primaries);
  // Regular 2026 legislative primaries by district, first rounds and runoffs.
  const rounds = new Map<string, StatePrimaryContest[]>();
  for (const contest of primaries.contests) {
    if (contest.special || contest.district === null || !contest.office.startsWith("state_")) continue;
    const key = `${contest.stateCode}|${contest.office}|${contest.district}`;
    rounds.set(key, [...(rounds.get(key) ?? []), contest]);
  }
  // The holder's Democratic primary over every round, as the outcome ledger reads it.
  const lostPrimary = (seat: StateLegislativeRosterRow): boolean => {
    const own = (rounds.get(statePrimaryKey(seat)) ?? []).filter((contest) => contest.system === "partisan" && contest.party === "Democratic").map((contest) => ({
      contestId: contest.contestId, sourceIds: [contest.sourceId], party: contest.party, electionDate: contest.electionDate, seats: contest.seats, advance: contest.advance,
      candidates: contest.candidates.filter((candidate) => !candidate.writeIn).map((candidate) => ({ name: candidate.name, votes: candidate.votes })),
      sourceMarkedWinners: contest.sourceMarkedWinners, countStatus: contest.countStatus,
    }));
    return own.length > 0 && resolveHolderPrimary(own, holderNameOf(seat), seat.stateCode).status === "lost";
  };

  // The latest regular cycle each state's returns cover, per chamber. A contest from an earlier term never stands in
  // for a seat that was up in that cycle: the district was uncontested and left off the ballot, or left out on purpose.
  const latestCycle = new Map<string, number>();
  for (const contest of general.contests) {
    const key = `${contest.stateCode}|${contest.chamber}`;
    if (contest.electionKind === "general") latestCycle.set(key, Math.max(latestCycle.get(key) ?? 0, contest.cycleYear));
  }
  // A special general fills the rest of a term, which ends at the district's next regular cycle. Every retained special
  // is a November race for a four-year Senate seat, so that term ends two years after it.
  const termEnd = (contest: StateGeneralContest): number => contest.cycleYear + termYearsFor(contest.stateCode, contest.chamber) - (contest.electionKind === "special_general" ? 2 : 0);
  const supersededTerm = (contest: StateGeneralContest): boolean => {
    const cycle = latestCycle.get(`${contest.stateCode}|${contest.chamber}`) ?? contest.cycleYear;
    return contest.cycleYear < cycle && termEnd(contest) <= cycle;
  };

  // Latest retained contest per state, chamber, district and position; a later special general supersedes the regular one.
  const latest = new Map<string, StateGeneralContest>();
  for (const contest of general.contests) {
    if (supersededTerm(contest)) continue;
    const key = `${contest.stateCode}|${contest.chamber}|${contest.districtKey}|${contest.position ?? ""}`, current = latest.get(key);
    if (!current || byteCompare(contest.electionDate, current.electionDate) > 0) latest.set(key, contest);
  }
  const byDistrict = new Map<string, StateGeneralContest[]>();
  for (const contest of latest.values()) {
    const key = `${contest.stateCode}|${contest.chamber}|${contest.districtKey}`;
    byDistrict.set(key, [...(byDistrict.get(key) ?? []), contest]);
  }
  const familyToken = (value: string): string => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const namesHolder = (contest: StateGeneralContest, seat: StateLegislativeRosterRow): boolean => {
    const family = familyToken(seat.familyName).split(" ").filter(Boolean), given = familyToken(seat.givenName).split(" ")[0] ?? "";
    return family.length > 0 && contest.candidates.some((candidate) => {
      const tokens = familyToken(candidate.name).split(" ");
      return !candidate.writeIn && family.every((part) => tokens.includes(part)) && (given === "" || tokens.includes(given) || tokens[0]?.[0] === given[0]);
    });
  };
  const directMatch = (seat: StateLegislativeRosterRow, contests: readonly StateGeneralContest[]): StateGeneralContest | null => {
    const named = contests.filter((contest) => namesHolder(contest, seat));
    return named.length === 1 ? named[0]! : null;
  };
  const districtSeats = new Map<string, StateLegislativeRosterRow[]>();
  for (const seat of roster.rows) {
    const key = `${seat.stateCode}|${seat.chamber}|${seat.districtKey}`;
    districtSeats.set(key, [...(districtSeats.get(key) ?? []), seat]);
  }
  /**
   * Where a district elects several positions separately, the holder's contest is the one naming them.
   * A holder named in none (an appointee since the election) takes the one position no colleague matched.
   */
  const contestFor = (seat: StateLegislativeRosterRow): StateGeneralContest | null => {
    const key = `${seat.stateCode}|${seat.chamber}|${seat.districtKey}`;
    const contests = byDistrict.get(key) ?? [];
    if (contests.length <= 1) return contests[0] ?? null;
    const direct = directMatch(seat, contests);
    if (direct) return direct;
    if (contests.some((contest) => namesHolder(contest, seat))) return null;
    const colleagues = (districtSeats.get(key) ?? []).filter((other) => other.seatId !== seat.seatId);
    const claimed = new Set(colleagues.map((other) => directMatch(other, contests)?.contestId).filter((id): id is string => id !== undefined));
    const open = contests.filter((contest) => !claimed.has(contest.contestId));
    return open.length === 1 && colleagues.length === contests.length - 1 ? open[0]! : null;
  };

  const rows = roster.rows.map((seat): StateLegislativeScoreV01Row => {
    const termYears = termYearsFor(seat.stateCode, seat.chamber);
    const evidence = holderPrimaryEvidence(seat, rounds);
    const base = {
      seatId: seat.seatId, seatLabel: stateSeatLabel(seat.stateCode, seat.chamber, seat.district), stateCode: seat.stateCode, chamber: seat.chamber, district: seat.district, seatSlot: seat.seatSlot,
      holderName: seat.name, openStatesId: seat.openStatesId, incumbentParty: seat.rawParty,
      primaryFeasibility: evidence.primaryFeasibility, primaryEvidenceStatus: evidence.status, primaryEvidenceContestId: evidence.contestId, primaryEvidenceCycleYear: evidence.cycleYear, termYears,
    };
    const holderLine = (contest: StateGeneralContest | null): StateGeneralContest["candidates"][number] | null => {
      if (!contest) return null;
      const family = familyToken(seat.familyName).split(" ").filter(Boolean), given = familyToken(seat.givenName).split(" ")[0] ?? "";
      const named = contest.candidates.filter((candidate) => { const tokens = familyToken(candidate.name).split(" "); return !candidate.writeIn && family.length > 0 && family.every((part) => tokens.includes(part)) && (given === "" || tokens.includes(given) || tokens[0]?.[0] === given[0]); });
      return named.length === 1 ? named[0]! : null;
    };
    // The holder is among the contest's named winners, or else its `seats` highest named candidates, matched the way the outcome ledger matches
    // holders (nicknames such as Bill for William, "LAST, First" ballots). Used only for contests the roster may predate.
    const holderWon = (contest: StateGeneralContest): boolean => {
      const named = contest.candidates.filter((candidate) => !candidate.writeIn);
      const line = uniqueHolderMatch(holderNameOf(seat), named);
      return line !== null && (contest.winners?.includes(line.name) ?? named.slice(0, contest.seats).includes(line));
    };
    const identity = (contest: StateGeneralContest | null, caucus: "Democratic" | "Republican" | null) => {
      const line = holderLine(contest);
      const ranAs = line && (line.party === "Democratic" || line.party === "Republican") ? line.party : null;
      return { holderBaselineParty: line ? line.rawParty : null, partyMismatch: caucus !== null && ranAs !== null && ranAs !== caucus };
    };
    const unscored = (status: Exclude<StateLegislativeScoreStatus, "scored">, contest: StateGeneralContest | null, caucus: "Democratic" | "Republican" | null) => {
      const unsigned = {
        ...base, caucus, status, ...identity(contest, caucus),
        baselineContestId: contest?.contestId ?? null, baselineCycleYear: contest?.cycleYear ?? null, baselineElectionDate: contest?.electionDate ?? null, baselineContested: contest?.contested ?? null, baselineSeats: contest?.seats ?? null,
        ...(contest?.resultStatus ? { baselineResultStatus: contest.resultStatus } : {}),
        ownRaceDemocraticMargin: contest?.democraticMarginPercentagePoints ?? null, stateContestation: null, nextElectionYear: contest ? termEnd(contest) : null,
        route: null, score: null, blueBaseline: null, competitiveness: null, structuralBaseline: null, availableWeight: null, coverageMultiplier: null, drivers: [] as SeatScoreDriver[], formula: null,
      };
      return { ...unsigned, rowSha256: hash("dsa-seats:state-legislative-score-v01-row:v1", unsigned) };
    };
    const caucus: "Democratic" | "Republican" | null = seat.party === "Democratic" ? "Democratic" : seat.party === "Republican" ? "Republican" : null;
    if (!covered.has(seat.stateCode)) return unscored("state_not_covered", null, caucus);
    const contest = contestFor(seat);
    if (!contest) return unscored("no_contest_for_district", null, caucus);
    if (byteCompare(rosterCurrentFrom(contest.electionDate), roster.snapshotDate) > 0 && !holderWon(contest)) return unscored("roster_predates_contest", contest, caucus);
    if (contest.democraticMarginPercentagePoints === null) return unscored("no_major_party_in_contest", contest, caucus);
    if (caucus === null) return unscored("holder_party_not_scored", contest, null);
    if (caucus === "Republican" && !contest.candidates.some((candidate) => candidate.party === "Democratic" && !candidate.writeIn)) return unscored("no_democrat_in_baseline", contest, caucus);
    if (caucus === "Democratic" && lostPrimary(seat)) return unscored("holder_lost_primary", contest, caucus);
    const nextElectionYear = termEnd(contest);
    const noDemocratFiled = caucus === "Republican" && nextElectionYear === PRIMARY_CYCLE
      && democraticFiling(filings, { stateCode: seat.stateCode, office: seat.chamber === "lower" ? "state_lower" : seat.chamber === "upper" ? "state_upper" : "state_unicameral", district: seat.districtKey }) === "no_democrat_filed";
    const stateContestation = caucus === "Republican" ? contestation.get(seat.stateCode) ?? null : null;
    const scored = scoreSeat({ caucus, presidentialDemocraticMargin2024: contest.democraticMarginPercentagePoints, primaryFeasibility: caucus === "Democratic" ? evidence.primaryFeasibility : null, alignmentGap: null, cashOnHand: null, localContext: null, stateContestation, ...(caucus === "Democratic" ? { blueBaseline: ownRaceBlueBaselineScore(contest.democraticMarginPercentagePoints) } : {}) });
    const unsigned = {
      ...base, caucus, status: "scored" as const, ...identity(contest, caucus),
      baselineContestId: contest.contestId, baselineCycleYear: contest.cycleYear, baselineElectionDate: contest.electionDate, baselineContested: contest.contested, baselineSeats: contest.seats,
      ...(contest.resultStatus ? { baselineResultStatus: contest.resultStatus } : {}),
      ...(noDemocratFiled ? { noDemocratFiled: true as const } : {}),
      ownRaceDemocraticMargin: contest.democraticMarginPercentagePoints, stateContestation, nextElectionYear,
      route: scored.route, score: scored.score, blueBaseline: scored.blueBaseline, competitiveness: scored.competitiveness, structuralBaseline: scored.structuralBaseline,
      availableWeight: scored.availableWeight, coverageMultiplier: scored.coverageMultiplier, drivers: scored.drivers, formula: scored.formula,
    };
    return { ...unsigned, rowSha256: hash("dsa-seats:state-legislative-score-v01-row:v1", unsigned) };
  }).sort((left, right) => byteCompare(left.seatId, right.seatId));
  if (rows.length !== roster.rows.length) fail("CLOSURE_INVALID");

  const scored = rows.filter((row) => row.status === "scored");
  const democrats = scored.filter((row) => row.caucus === "Democratic"), republicans = scored.filter((row) => row.caucus === "Republican");
  const max = (list: readonly StateLegislativeScoreV01Row[]): number | null => list.length ? Math.max(...list.map((row) => row.score ?? 0)) : null;
  const summary = {
    seats: rows.length, coveredStates: covered.size, scored: scored.length,
    stateNotCovered: rows.filter((row) => row.status === "state_not_covered").length, noContestForDistrict: rows.filter((row) => row.status === "no_contest_for_district").length, noMajorPartyInContest: rows.filter((row) => row.status === "no_major_party_in_contest").length, partyMismatches: rows.filter((row) => row.partyMismatch).length, holderPartyNotScored: rows.filter((row) => row.status === "holder_party_not_scored").length,
    // Present only when some seat has it, so packages built before the status existed keep their digests.
    ...(rows.some((row) => row.status === "roster_predates_contest") ? { rosterPredatesContest: rows.filter((row) => row.status === "roster_predates_contest").length } : {}),
    democraticScored: democrats.length, republicanScored: republicans.length, primaryFeasibilityValues: democrats.filter((row) => row.primaryFeasibility !== null).length,
    uncontestedBaselines: scored.filter((row) => row.baselineContested === false).length, democraticMaxScore: max(democrats), republicanMaxScore: max(republicans),
    noDemocratInBaseline: rows.filter((row) => row.status === "no_democrat_in_baseline").length,
    holderLostPrimary: rows.filter((row) => row.status === "holder_lost_primary").length,
    noDemocratFiled: republicans.filter((row) => row.noDemocratFiled).length,
    republicanBaselineCycles: Object.fromEntries([...new Set(republicans.map((row) => row.baselineCycleYear!))].sort().map((year) => [String(year), republicans.filter((row) => row.baselineCycleYear === year).length])),
    swingScenarios: SWING_SCENARIOS.map((shift) => {
      const scores = republicans.map((row) => scoreSeat({
        caucus: "Republican", presidentialDemocraticMargin2024: Math.max(-100, Math.min(100, Math.round((row.ownRaceDemocraticMargin! + shift) * 10) / 10)),
        primaryFeasibility: null, alignmentGap: null, cashOnHand: null, localContext: null, stateContestation: row.stateContestation,
      }).score);
      return { shift, atLeast50: scores.filter((score) => score >= 50).length, atLeast70: scores.filter((score) => score >= 70).length };
    }),
  };
  const unsigned = {
    schema: "state-legislative-score-v01-projection-v1" as const, version: 1 as const,
    methodology: { status: "active" as const, roster: "openstates_people_current_csv_cc0" as const, baseline: "own_race_general_election_democratic_margin_from_official_state_returns" as const, baselineSelection: "latest_retained_general_contest_for_the_chamber_and_district_from_the_seats_current_term" as const, nextElection: "baseline_cycle_year_plus_chamber_term_length_less_two_after_a_special_general" as const, omitted: "finance_alignment_local_context" as const, primaryEvidence: "holder_2026_democratic_primary_first_round_else_roster_catalog_primary" as const, blueBaseline: "own_race_margin_4_per_point_from_d5_to_90_at_d27_5_then_even_to_100_at_d100" as const, winnerInference: false as const },
    parents: [{ id: STATE_LEGISLATIVE_ROSTER.id, packageSha256: roster.packageSha256 }, { id: STATE_LEGISLATIVE_GENERAL_RESULTS.id, packageSha256: general.packageSha256 }, { id: STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, packageSha256: context.packageSha256 }, { id: STATE_PRIMARY_RESULTS_2026.id, packageSha256: primaries.packageSha256 }, { id: REFRESH_INPUTS.id, packageSha256: null }],
    sourceIds: STATE_LEGISLATIVE_SCORE_V01.parentIds(), coveredStates: [...covered].sort(), rows, summary,
    rowSetSha256: hash("dsa-seats:state-legislative-score-v01-row-set:v1", rows),
  };
  return { ...unsigned, packageSha256: hash("dsa-seats:state-legislative-score-v01-package:v1", unsigned) };
}

export function readStateLegislativeScoreV01Projection(root = process.cwd(), lock: SourceLock = readSourceLock(root)): StateLegislativeScoreV01Projection {
  const { value } = readPinnedPackage<StateLegislativeScoreV01Projection>(lock, STATE_LEGISLATIVE_SCORE_V01.id, "dsa-seats:state-legislative-score-v01-package:v1", root);
  if (value.schema !== "state-legislative-score-v01-projection-v1" || value.rows.length !== value.summary.seats || value.methodology.winnerInference !== false) fail("PROJECTION_INVALID");
  return value;
}
