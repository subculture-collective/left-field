import { scoreSeat, type SeatRoute, type SeatScoreDriver } from "@/lib/seat-score";

import { democraticFiling, democraticFilingIndex } from "./democratic-filing";
import { knownNamesOf, uniqueHolderMatch, type HolderName } from "./holder-name-match";
import { resolveHolderPrimary } from "./seat-outcome-resolver";
import { readPinnedPackage, readSourceLock, type SourceLock } from "./intake/source-lock";
import { REFRESH_INPUTS } from "./refresh-inputs";
import { byteCompare, hash } from "./shared";
import { readStateLegislativeGeneralResults, STATE_LEGISLATIVE_GENERAL_RESULTS, type StateGeneralContest, type StateLegislativeGeneralResults } from "./state-legislative-general-results";
import { readStateDistrictPresidential2024, STATE_DISTRICT_PRESIDENTIAL_2024, type DistrictPresidentialQuality, type StateDistrictPresidential2024 } from "./state-district-presidential-2024";
import { STATE_LEGISLATIVE_PRIMARY_CONTEXT, type StateLegislativePrimaryContext } from "./state-legislative-primary-context";
import { readStateLegislativeRoster, STATE_LEGISLATIVE_ROSTER, type StateChamber, type StateLegislativeRoster, type StateLegislativeRosterRow } from "./state-legislative-roster";
import { EARLIER_STATE_PRIMARY_RESULTS, readEarlierStatePrimaryResults, type EarlierStatePrimaryResults } from "./state-primary-results-earlier";
import { primaryContestEvidence, readStatePrimaryResults2026, STATE_PRIMARY_RESULTS_2026, type PrimaryOffice, type StatePrimaryContest, type StatePrimaryResults2026 } from "./state-primary-results-2026";

/**
 * State-legislative score v0.1: every sitting legislator in a covered state on
 * the two-route model. The district baseline is the seat's own most recent
 * general-election margin where a Democrat and a Republican were both on that
 * ballot, and the 2024 presidential vote in the district where one was not.
 *
 * Inputs: the Open States roster (holder, party, chamber, district), the
 * retained official general returns for the state, the 2024 presidential vote
 * by district, the roster's Democratic primary evidence where a catalog exists, and state Democratic primary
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
 * A race one major party sat out ends near D+100 or R+100, which says who ran
 * and nothing about how the district leans. Such a seat takes the presidential
 * vote instead. Replayed on the 2026 generals, that vote ordered the flips
 * among Republican-held seats with no Democrat on the earlier ballot (AUC 0.92,
 * where the own-race margin is chance). Where both parties ran, the own race
 * already orders them as well as any blend of the two does. A seat with
 * neither a two-party race nor a presidential figure is carried as
 * `no_democrat_in_baseline` or `no_republican_in_baseline`, never scored.
 * See docs/reviews/priority-index-release-v1.32-2026-12-23.md.
 *
 * A single-seat race the other major party won, and the holder did not, is not
 * this holder's race: they reached the seat since, by a special election, an
 * appointment or a newer general that is not retained. Scoring it would show a
 * number near zero (or near the top, for a Republican) where the evidence is
 * missing, so the seat is carried as `other_party_won_baseline`. A holder who
 * won it and then changed party stays scored, with `partyMismatch`.
 *
 * A Republican-held seat up in the retained primary cycle (2026) with no
 * Democratic filer carries `noDemocratFiled` (see democratic-filing.ts).
 *
 * A Democratic holder's primary feasibility comes from their 2026 Democratic
 * primary (first round) wherever `state-primary-results-2026-v1` retains one
 * for the seat, with the holder found the way the outcome ledger finds them
 * (holder-name-match.ts: nicknames, hyphenated and "LAST, First" names);
 * elsewhere it comes from the seat's latest primary in
 * `state-primary-results-2023-2025-v1` (New Jersey and Virginia, which elect
 * their legislatures in odd years), or else from the roster's catalog primary.
 * A nomination made without a primary is its own status with no feasibility:
 * nobody voted, so it is not an unopposed win. A holder on an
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
 * holder on their successor's race. The same holds in a district that elects
 * several positions separately when the holder won none of them: which position
 * was theirs is not known, so the row names no contest.
 */
/** Days after a contest in which a roster snapshot may still list the outgoing holder. */
const ROSTER_SEATING_WINDOW_DAYS = 120;
/** The first date on which a roster snapshot is read as seating the winners of a contest held on `electionDate`. */
const rosterCurrentFrom = (electionDate: string): string => new Date(Date.parse(`${electionDate}T00:00:00Z`) + ROSTER_SEATING_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
export type StateLegislativeScoreStatus = "scored" | "state_not_covered" | "no_contest_for_district" | "no_major_party_in_contest" | "holder_party_not_scored" | "roster_predates_contest" | "no_democrat_in_baseline" | "no_republican_in_baseline" | "holder_lost_primary" | "other_party_won_baseline";
/** The roster's catalog statuses, plus a primary that cannot give a share (an all-party ballot, or more than one seat) and a nomination made without one. */
export type PrimaryEvidenceStatus = StateLegislativeRosterRow["primaryEvidence"]["status"] | "all_party_primary" | "multi_seat_primary" | "nominated_without_primary";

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
  /** The margin the score starts from; null when the seat is not scored. */
  readonly baselineMargin: number | null;
  /** Where `baselineMargin` comes from: the baseline contest, or the 2024 presidential vote where a major party sat that contest out. */
  readonly baselineMarginSource: "own_race" | "presidential_2024" | null;
  /** How the presidential figure was reached; present only with that source. */
  readonly baselinePresidentialQuality?: DistrictPresidentialQuality;
  /** Party the holder ran under in the baseline contest, when the holder is named in it; null otherwise. */
  readonly holderBaselineParty: string | null;
  /** The roster's caucus differs from the major party the holder ran under: a party switch since the election, or a roster error. */
  readonly partyMismatch: boolean;
  readonly primaryFeasibility: number | null;
  readonly primaryEvidenceStatus: PrimaryEvidenceStatus;
  /** The primary the feasibility status was read from; null when none was retained for the seat. */
  readonly primaryEvidenceContestId: string | null;
  readonly primaryEvidenceCycleYear: number | null;
  /** Present only for `multi_seat_primary`: the nominees chosen together and every named candidate's votes, which are no one holder's share. Votes are null where the state named unopposed nominees without a count. */
  readonly primaryEvidenceContest?: Readonly<{ seats: number; candidates: readonly Readonly<{ name: string; votes: number | null }>[] }>;
  readonly stateContestation: number | null;
  readonly nextElectionYear: number | null;
  /** The baseline contest's own term where it is shorter than the chamber's, else the chamber's. */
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
    baseline: "own_race_general_election_democratic_margin_where_both_major_parties_ran_else_2024_presidential_margin_in_the_district";
    baselineSelection: "latest_retained_general_contest_for_the_chamber_and_district_from_the_seats_current_term";
    nextElection: "baseline_cycle_year_plus_the_contests_own_or_else_the_chamber_term_length_less_two_after_a_special_general";
    omitted: "finance_alignment_local_context";
    primaryEvidence: "holder_2026_democratic_primary_first_round_else_latest_2023_2025_primary_else_roster_catalog_primary";
    blueBaseline: "baseline_margin_4_per_point_from_d5_to_90_at_d27_5_then_even_to_100_at_d100";
    winnerInference: false;
  }>;
  readonly parents: readonly Readonly<{ id: string; packageSha256: string | null }>[];
  readonly sourceIds: readonly string[];
  readonly coveredStates: readonly string[];
  readonly rows: readonly StateLegislativeScoreV01Row[];
  readonly summary: Readonly<{
    seats: number; coveredStates: number; scored: number; stateNotCovered: number; noContestForDistrict: number; noMajorPartyInContest: number; holderPartyNotScored: number; partyMismatches: number;
    democraticScored: number; republicanScored: number; primaryFeasibilityValues: number; democraticMaxScore: number | null; republicanMaxScore: number | null;
    /** Seats whose contest postdates the roster and whose holder did not win it; absent when there are none. */
    rosterPredatesContest?: number;
    /** Seats whose baseline race lacked one major party and whose district has no presidential figure to use instead. */
    noDemocratInBaseline: number;
    noRepublicanInBaseline: number;
    /** Scored seats whose baseline is the 2024 presidential vote. */
    presidentialBaselines: Readonly<{ democratic: number; republican: number }>;
    /** Democratic holders their retained 2026 primary settles as lost: outgoing, so not scored. */
    holderLostPrimary: number;
    /** Seats whose single-seat baseline race the other major party won and the holder did not. */
    otherPartyWonBaseline: number;
    /** Scored Republican-held seats flagged `noDemocratFiled`. */
    noDemocratFiled: number;
    /** Republican-held seats scored on their own race, by the year of that race. */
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
  parentIds: (): string[] => [REFRESH_INPUTS.id, STATE_LEGISLATIVE_ROSTER.id, STATE_LEGISLATIVE_GENERAL_RESULTS.id, STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, STATE_PRIMARY_RESULTS_2026.id, EARLIER_STATE_PRIMARY_RESULTS.id, STATE_DISTRICT_PRESIDENTIAL_2024.id],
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

type PrimaryEvidence = Readonly<{ status: PrimaryEvidenceStatus; contestId: string | null; cycleYear: number | null; primaryFeasibility: number | null; contest?: StateLegislativeScoreV01Row["primaryEvidenceContest"] }>;

/** The roster holder as the name matcher reads them, with any names known beyond the roster. */
export const holderNameOf = (seat: StateLegislativeRosterRow): HolderName => ({ familyName: seat.familyName, givenName: seat.givenName, ...knownNamesOf(seat.openStatesId) });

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
  const named = (contest: StatePrimaryContest) => contest.candidates.filter((candidate) => !candidate.writeIn);
  const holderLine = (contest: StatePrimaryContest) => uniqueHolderMatch(holder, named(contest));
  // Several primaries for one district elect separate positions; the holder's is the one naming them.
  const ownOf = (options: readonly StatePrimaryContest[]): StatePrimaryContest | null => {
    const naming = options.filter((option) => holderLine(option) !== null);
    return options.length === 1 ? options[0]! : naming.length === 1 ? naming[0]! : null;
  };
  if (democratic.length === 0) {
    const allParty = contests.filter((contest) => contest.system !== "partisan");
    return allParty.length > 0 ? { status: "all_party_primary", contestId: ownOf(allParty)?.contestId ?? null, primaryFeasibility: null } : null;
  }
  const contest = ownOf(democratic);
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
 * stands in for the roster's catalog primary: it is the latest. A seat that was not on the 2026 ballot reads its
 * latest earlier primary, or that the party nominated without one.
 */
export function holderPrimaryEvidence(seat: StateLegislativeRosterRow, rounds: ReadonlyMap<string, readonly StatePrimaryContest[]>, earlier: EarlierStatePrimaryResults): PrimaryEvidence {
  const catalog: PrimaryEvidence = { status: seat.primaryEvidence.status, contestId: seat.primaryEvidence.contestId, cycleYear: seat.primaryEvidence.cycleYear, primaryFeasibility: seat.primaryEvidence.primaryFeasibility };
  if (seat.party !== "Democratic") return catalog;
  const key = statePrimaryKey(seat), inSeat = (row: { stateCode: string; office: PrimaryOffice; district: string | null }): boolean => `${row.stateCode}|${row.office}|${row.district}` === key;
  const read = (contests: readonly StatePrimaryContest[], cycleYear: number): PrimaryEvidence | null => {
    const own = holderPrimaryShare(contests, holderNameOf(seat));
    if (own === null) return null;
    const shared = own.status === "multi_seat_primary" ? contests.find((contest) => contest.contestId === own.contestId) : undefined;
    return { status: own.status, contestId: own.contestId, cycleYear, primaryFeasibility: own.primaryFeasibility, ...(shared ? { contest: { seats: shared.seats, candidates: shared.candidates.filter((candidate) => !candidate.writeIn).map(({ name, votes }) => ({ name, votes: shared.unopposedWithoutCount ? null : votes })) } } : {}) };
  };
  const current = read((rounds.get(key) ?? []).filter((contest) => contest.stage === "primary"), PRIMARY_CYCLE);
  if (current) return current;
  // A special primary for the rest of a term is the latest one its winner ran in.
  const latest = earlier.contests.filter((contest) => inSeat(contest) && contest.party === "Democratic").sort((left, right) => byteCompare(right.electionDate, left.electionDate))[0];
  if (latest) return read([latest], Number(latest.electionDate.slice(0, 4))) ?? catalog;
  const nomination = earlier.withoutPrimary.find((row) => inSeat(row) && row.party === "Democratic" && row.disposition === "nominated_without_primary");
  return nomination ? { status: "nominated_without_primary", contestId: null, cycleYear: nomination.cycleYear, primaryFeasibility: null } : catalog;
}

export function buildStateLegislativeScoreV01Projection(
  root = process.cwd(), lock: SourceLock = readSourceLock(root), general: StateLegislativeGeneralResults = readStateLegislativeGeneralResults(root, lock),
  primaries: StatePrimaryResults2026 = readStatePrimaryResults2026(root, lock), roster: StateLegislativeRoster = readStateLegislativeRoster(root, lock),
  earlier: EarlierStatePrimaryResults = readEarlierStatePrimaryResults(root, lock), presidential: StateDistrictPresidential2024 = readStateDistrictPresidential2024(root, lock),
): StateLegislativeScoreV01Projection {
  const context = readPinnedPackage<StateLegislativePrimaryContext>(lock, STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, "dsa-seats:rapid-state-legislative-primary-context-package:v1", root).value;
  const contestation = new Map(context.stateContext.map((row) => [row.state, row.contestationScore]));
  const covered = new Set(general.states.map((state) => state.stateCode));
  const filings = democraticFilingIndex(primaries);
  const districtKeyOf = (row: Readonly<{ stateCode: string; chamber: StateChamber; districtKey: string }>): string => `${row.stateCode}|${row.chamber}|${row.districtKey}`;
  const presidentialVote = new Map(presidential.rows.map((row) => [districtKeyOf(row), row]));
  // Regular 2026 legislative primaries by district, first rounds and runoffs.
  const rounds = new Map<string, StatePrimaryContest[]>();
  for (const contest of primaries.contests) {
    if (contest.special || contest.district === null || !contest.office.startsWith("state_")) continue;
    const key = `${contest.stateCode}|${contest.office}|${contest.district}`;
    rounds.set(key, [...(rounds.get(key) ?? []), contest]);
  }
  // The holder's Democratic primary over every round, as the outcome ledger reads it.
  const lostPrimary = (seat: StateLegislativeRosterRow): boolean => {
    const own = (rounds.get(statePrimaryKey(seat)) ?? []).filter((contest) => contest.system === "partisan" && contest.party === "Democratic").map(primaryContestEvidence);
    return own.length > 0 && resolveHolderPrimary(own, holderNameOf(seat), seat.stateCode).status === "lost";
  };

  // The latest regular cycle each state's returns cover, per chamber. A contest from an earlier term never stands in
  // for a seat that was up in that cycle: the district was uncontested and left off the ballot, or left out on purpose.
  const latestCycle = new Map<string, number>();
  for (const contest of general.contests) {
    const key = `${contest.stateCode}|${contest.chamber}`;
    if (contest.electionKind === "general") latestCycle.set(key, Math.max(latestCycle.get(key) ?? 0, contest.cycleYear));
  }
  // A contest that states its own term length ends when that term does. A special general fills the rest of a term,
  // which ends at the district's next regular cycle. Every retained special is a November race for a four-year Senate
  // seat, so that term ends two years after it.
  const termEnd = (contest: StateGeneralContest): number => contest.cycleYear + (contest.termYears ?? termYearsFor(contest.stateCode, contest.chamber) - (contest.electionKind === "special_general" ? 2 : 0));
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
    const contest = contestFor(seat), latestEvidence = holderPrimaryEvidence(seat, rounds, earlier);
    // As with generals, a primary from an earlier term never stands in for one from the current term.
    const evidence: PrimaryEvidence = contest && latestEvidence.cycleYear !== null && latestEvidence.cycleYear < contest.cycleYear ? { status: "no_contest_retained", contestId: null, cycleYear: null, primaryFeasibility: null } : latestEvidence;
    const base = {
      seatId: seat.seatId, seatLabel: stateSeatLabel(seat.stateCode, seat.chamber, seat.district), stateCode: seat.stateCode, chamber: seat.chamber, district: seat.district, seatSlot: seat.seatSlot,
      holderName: seat.name, openStatesId: seat.openStatesId, incumbentParty: seat.rawParty,
      primaryFeasibility: evidence.primaryFeasibility, primaryEvidenceStatus: evidence.status, primaryEvidenceContestId: evidence.contestId, primaryEvidenceCycleYear: evidence.cycleYear, ...(evidence.contest ? { primaryEvidenceContest: evidence.contest } : {}), termYears,
    };
    const holderLine = (contest: StateGeneralContest | null): StateGeneralContest["candidates"][number] | null => {
      if (!contest) return null;
      const family = familyToken(seat.familyName).split(" ").filter(Boolean), given = familyToken(seat.givenName).split(" ")[0] ?? "";
      const named = contest.candidates.filter((candidate) => { const tokens = familyToken(candidate.name).split(" "); return !candidate.writeIn && family.length > 0 && family.every((part) => tokens.includes(part)) && (given === "" || tokens.includes(given) || tokens[0]?.[0] === given[0]); });
      return named.length === 1 ? named[0]! : null;
    };
    // The holder is among the contest's named winners, or else its `seats` highest named candidates, matched the way the outcome ledger matches
    // holders (nicknames such as Bill for William, "LAST, First" ballots).
    const holderWon = (contest: StateGeneralContest): boolean => {
      const named = contest.candidates.filter((candidate) => !candidate.writeIn);
      const line = uniqueHolderMatch(holderNameOf(seat), named);
      return line !== null && (contest.winners?.includes(line.name) ?? named.slice(0, contest.seats).includes(line));
    };
    const rosterMayPredate = (contest: StateGeneralContest): boolean => byteCompare(rosterCurrentFrom(contest.electionDate), roster.snapshotDate) > 0;
    const otherPartyWon = (contest: StateGeneralContest, caucus: "Democratic" | "Republican"): boolean => {
      const named = contest.candidates.filter((candidate) => !candidate.writeIn), winner = named.find((candidate) => contest.winners?.includes(candidate.name)) ?? named[0]!;
      return contest.seats === 1 && winner.party === (caucus === "Democratic" ? "Republican" : "Democratic") && !holderWon(contest);
    };
    const identity = (contest: StateGeneralContest | null, caucus: "Democratic" | "Republican" | null) => {
      const line = holderLine(contest);
      const ranAs = line && (line.party === "Democratic" || line.party === "Republican") ? line.party : null;
      return { holderBaselineParty: line ? line.rawParty : null, partyMismatch: caucus !== null && ranAs !== null && ranAs !== caucus };
    };
    const unscored = (status: Exclude<StateLegislativeScoreStatus, "scored">, contest: StateGeneralContest | null, caucus: "Democratic" | "Republican" | null) => {
      const unsigned = {
        ...base, termYears: contest?.termYears ?? termYears, caucus, status, ...identity(contest, caucus),
        baselineContestId: contest?.contestId ?? null, baselineCycleYear: contest?.cycleYear ?? null, baselineElectionDate: contest?.electionDate ?? null, baselineContested: contest?.contested ?? null, baselineSeats: contest?.seats ?? null,
        ...(contest?.resultStatus ? { baselineResultStatus: contest.resultStatus } : {}),
        ownRaceDemocraticMargin: contest?.democraticMarginPercentagePoints ?? null, baselineMargin: null, baselineMarginSource: null, stateContestation: null, nextElectionYear: contest ? termEnd(contest) : null,
        route: null, score: null, blueBaseline: null, competitiveness: null, structuralBaseline: null, availableWeight: null, coverageMultiplier: null, drivers: [] as SeatScoreDriver[], formula: null,
      };
      return { ...unsigned, rowSha256: hash("dsa-seats:state-legislative-score-v01-row:v1", unsigned) };
    };
    const caucus: "Democratic" | "Republican" | null = seat.party === "Democratic" ? "Democratic" : seat.party === "Republican" ? "Republican" : null;
    if (!covered.has(seat.stateCode)) return unscored("state_not_covered", null, caucus);
    if (!contest) {
      const retained = byDistrict.get(`${seat.stateCode}|${seat.chamber}|${seat.districtKey}`) ?? [];
      return unscored(retained.some(rosterMayPredate) && !retained.some(holderWon) ? "roster_predates_contest" : "no_contest_for_district", null, caucus);
    }
    if (rosterMayPredate(contest) && !holderWon(contest)) return unscored("roster_predates_contest", contest, caucus);
    if (contest.democraticMarginPercentagePoints === null) return unscored("no_major_party_in_contest", contest, caucus);
    if (caucus === null) return unscored("holder_party_not_scored", contest, null);
    if (otherPartyWon(contest, caucus)) return unscored("other_party_won_baseline", contest, caucus);
    if (caucus === "Democratic" && lostPrimary(seat)) return unscored("holder_lost_primary", contest, caucus);
    const onBallot = (party: "Democratic" | "Republican"): boolean => contest.candidates.some((candidate) => candidate.party === party && !candidate.writeIn);
    const vote = onBallot("Democratic") && onBallot("Republican") ? null : presidentialVote.get(districtKeyOf(seat));
    if (vote === undefined) return unscored(onBallot("Democratic") ? "no_republican_in_baseline" : "no_democrat_in_baseline", contest, caucus);
    const baselineMargin = vote === null ? contest.democraticMarginPercentagePoints : vote.democraticMarginPercentagePoints;
    const nextElectionYear = termEnd(contest);
    const noDemocratFiled = caucus === "Republican" && nextElectionYear === PRIMARY_CYCLE
      && democraticFiling(filings, { stateCode: seat.stateCode, office: seat.chamber === "lower" ? "state_lower" : seat.chamber === "upper" ? "state_upper" : "state_unicameral", district: seat.districtKey }) === "no_democrat_filed";
    const stateContestation = caucus === "Republican" ? contestation.get(seat.stateCode) ?? null : null;
    const scored = scoreSeat({ caucus, presidentialDemocraticMargin2024: baselineMargin, primaryFeasibility: caucus === "Democratic" ? evidence.primaryFeasibility : null, alignmentGap: null, cashOnHand: null, localContext: null, stateContestation, ...(caucus === "Democratic" ? { blueBaseline: ownRaceBlueBaselineScore(baselineMargin) } : {}) });
    const unsigned = {
      ...base, termYears: contest.termYears ?? termYears, caucus, status: "scored" as const, ...identity(contest, caucus),
      baselineContestId: contest.contestId, baselineCycleYear: contest.cycleYear, baselineElectionDate: contest.electionDate, baselineContested: contest.contested, baselineSeats: contest.seats,
      ...(contest.resultStatus ? { baselineResultStatus: contest.resultStatus } : {}),
      ...(noDemocratFiled ? { noDemocratFiled: true as const } : {}),
      ownRaceDemocraticMargin: contest.democraticMarginPercentagePoints, baselineMargin, baselineMarginSource: vote === null ? "own_race" as const : "presidential_2024" as const, ...(vote === null ? {} : { baselinePresidentialQuality: vote.quality }), stateContestation, nextElectionYear,
      route: scored.route, score: scored.score, blueBaseline: scored.blueBaseline, competitiveness: scored.competitiveness, structuralBaseline: scored.structuralBaseline,
      availableWeight: scored.availableWeight, coverageMultiplier: scored.coverageMultiplier, drivers: scored.drivers, formula: scored.formula,
    };
    return { ...unsigned, rowSha256: hash("dsa-seats:state-legislative-score-v01-row:v1", unsigned) };
  }).sort((left, right) => byteCompare(left.seatId, right.seatId));
  if (rows.length !== roster.rows.length) fail("CLOSURE_INVALID");

  const scored = rows.filter((row) => row.status === "scored");
  const democrats = scored.filter((row) => row.caucus === "Democratic"), republicans = scored.filter((row) => row.caucus === "Republican");
  const onPresidential = (row: StateLegislativeScoreV01Row): boolean => row.baselineMarginSource === "presidential_2024", ownRace = republicans.filter((row) => !onPresidential(row));
  const max = (list: readonly StateLegislativeScoreV01Row[]): number | null => list.length ? Math.max(...list.map((row) => row.score ?? 0)) : null;
  const summary = {
    seats: rows.length, coveredStates: covered.size, scored: scored.length,
    stateNotCovered: rows.filter((row) => row.status === "state_not_covered").length, noContestForDistrict: rows.filter((row) => row.status === "no_contest_for_district").length, noMajorPartyInContest: rows.filter((row) => row.status === "no_major_party_in_contest").length, partyMismatches: rows.filter((row) => row.partyMismatch).length, holderPartyNotScored: rows.filter((row) => row.status === "holder_party_not_scored").length,
    // Present only when some seat has it, so packages built before the status existed keep their digests.
    ...(rows.some((row) => row.status === "roster_predates_contest") ? { rosterPredatesContest: rows.filter((row) => row.status === "roster_predates_contest").length } : {}),
    democraticScored: democrats.length, republicanScored: republicans.length, primaryFeasibilityValues: democrats.filter((row) => row.primaryFeasibility !== null).length,
    democraticMaxScore: max(democrats), republicanMaxScore: max(republicans),
    noDemocratInBaseline: rows.filter((row) => row.status === "no_democrat_in_baseline").length,
    noRepublicanInBaseline: rows.filter((row) => row.status === "no_republican_in_baseline").length,
    presidentialBaselines: { democratic: democrats.filter(onPresidential).length, republican: republicans.filter(onPresidential).length },
    holderLostPrimary: rows.filter((row) => row.status === "holder_lost_primary").length,
    otherPartyWonBaseline: rows.filter((row) => row.status === "other_party_won_baseline").length,
    noDemocratFiled: republicans.filter((row) => row.noDemocratFiled).length,
    republicanBaselineCycles: Object.fromEntries([...new Set(ownRace.map((row) => row.baselineCycleYear!))].sort().map((year) => [String(year), ownRace.filter((row) => row.baselineCycleYear === year).length])),
    swingScenarios: SWING_SCENARIOS.map((shift) => {
      const scores = republicans.map((row) => scoreSeat({
        caucus: "Republican", presidentialDemocraticMargin2024: Math.max(-100, Math.min(100, Math.round((row.baselineMargin! + shift) * 10) / 10)),
        primaryFeasibility: null, alignmentGap: null, cashOnHand: null, localContext: null, stateContestation: row.stateContestation,
      }).score);
      return { shift, atLeast50: scores.filter((score) => score >= 50).length, atLeast70: scores.filter((score) => score >= 70).length };
    }),
  };
  const unsigned = {
    schema: "state-legislative-score-v01-projection-v1" as const, version: 1 as const,
    methodology: { status: "active" as const, roster: "openstates_people_current_csv_cc0" as const, baseline: "own_race_general_election_democratic_margin_where_both_major_parties_ran_else_2024_presidential_margin_in_the_district" as const, baselineSelection: "latest_retained_general_contest_for_the_chamber_and_district_from_the_seats_current_term" as const, nextElection: "baseline_cycle_year_plus_the_contests_own_or_else_the_chamber_term_length_less_two_after_a_special_general" as const, omitted: "finance_alignment_local_context" as const, primaryEvidence: "holder_2026_democratic_primary_first_round_else_latest_2023_2025_primary_else_roster_catalog_primary" as const, blueBaseline: "baseline_margin_4_per_point_from_d5_to_90_at_d27_5_then_even_to_100_at_d100" as const, winnerInference: false as const },
    parents: [{ id: STATE_LEGISLATIVE_ROSTER.id, packageSha256: roster.packageSha256 }, { id: STATE_LEGISLATIVE_GENERAL_RESULTS.id, packageSha256: general.packageSha256 }, { id: STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, packageSha256: context.packageSha256 }, { id: STATE_PRIMARY_RESULTS_2026.id, packageSha256: primaries.packageSha256 }, { id: EARLIER_STATE_PRIMARY_RESULTS.id, packageSha256: earlier.packageSha256 }, { id: STATE_DISTRICT_PRESIDENTIAL_2024.id, packageSha256: presidential.packageSha256 }, { id: REFRESH_INPUTS.id, packageSha256: null }],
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
