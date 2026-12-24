import { uniqueHolderMatch, type HolderName } from "@/rapid-acquisition/holder-name-match";
import listed from "@/rapid-acquisition/listed-primaries.json";
import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { newLinesFor } from "@/rapid-acquisition/mississippi-2027-districts";
import { readRefreshInputs } from "@/rapid-acquisition/refresh-inputs";
import { countStatusOf, type ContestEvidence } from "@/rapid-acquisition/seat-outcome-evidence";
import { resolveHolderGeneral, resolveHolderPrimary, type ContestResolution } from "@/rapid-acquisition/seat-outcome-resolver";
import { readStateLegislativeGeneralResults, STATE_LEGISLATIVE_GENERAL_RESULTS, type StateGeneralContest } from "@/rapid-acquisition/state-legislative-general-results";
import { districtKey, readCatalogPrimaries, readStateLegislativeRoster, STATE_LEGISLATIVE_ROSTER, type CatalogPrimary, type StateChamber, type StateLegislativeRosterRow } from "@/rapid-acquisition/state-legislative-roster";
import { holderNameOf, readStateLegislativeScoreV01Projection, statePrimaryKey, STATE_LEGISLATIVE_SCORE_V01, type StateLegislativeScoreV01Row } from "@/rapid-acquisition/state-legislative-score-v01";
import { readEarlierStatePrimaryResults, type PartyWithoutPrimary } from "@/rapid-acquisition/state-primary-results-earlier";
import { readStatePrimaryResults2026, type StatePrimaryContest } from "@/rapid-acquisition/state-primary-results-2026";

import { ballotName } from "./ballot-name";
import { formatPartisanMargin } from "./house-priority-index";

/**
 * Everything Left Field holds about one state-legislative seat, whichever file or model version it came from.
 *
 * `stateLegislativeSeatRecord(seatId)` returns the whole record. `stateLegislativeSeatSummaries()` returns, for every
 * seat, the part a list needs (holder, next election, margin, score): it reads one file, while the elections in a
 * record need every retained return. A record contains its summary, so the two cannot disagree.
 *
 * A seat id names a seat by its sitting holder, so a vacant seat has no record.
 */

/**
 * A value with the source-lock ids it came from, or the reason there is none. A gap is never a zero or an empty
 * string. Values inside a `Fact` share its sources unless they are a `Fact` themselves.
 */
export type Fact<T> = Readonly<{ value: T; sourceIds: readonly string[] } | { value: null; reason: string }>;

export interface StateLegislativeSeatSummary {
  readonly seatId: string;
  readonly seatLabel: string;
  readonly stateCode: string;
  readonly chamber: StateChamber;
  readonly district: string;
  readonly holder: Fact<SeatHolder>;
  /** The seat's next regular election by its term. The year can already have been held when its result is not retained; `electionHeld` tells. */
  readonly nextElection: Fact<Readonly<{
    year: number;
    termYears: number;
    /** Present only on a scored Republican-held seat whose retained primaries for that year name no Democrat. */
    noDemocratFiled?: true;
  }>>;
  readonly generalMargin: Fact<GeneralMargin>;
  readonly score: Fact<SeatScoreReasons>;
}

export interface SeatHolder {
  readonly name: string;
  readonly personId: string;
  /** As the roster prints it, such as "Democratic-Farmer-Labor". */
  readonly party: string;
  readonly caucus: "Democratic" | "Republican" | "Other";
  /** Present only when the last general shows the holder on the other major party's line: a switch since, or a roster error. */
  readonly ranAs?: string;
}

/** The Democratic lead over the Republican in the seat's last general, across every candidate of each party. */
export interface GeneralMargin {
  /** Percentage points of all votes counted; negative where Republicans led. */
  readonly democraticMargin: number;
  readonly electionDate: string;
  readonly year: number;
  /** False when no more candidates ran than there were seats. */
  readonly contested: boolean;
  readonly unofficial: boolean;
  /** The margin, its election and its limits in words. */
  readonly statement: string;
}

export interface SeatScoreReasons {
  readonly score: number;
  readonly route: "democratic_incumbent_primary" | "republican_fringe_general";
  /** The Democratic margin the score starts from: `generalMargin`, moved with the district's lines where they were drawn again, or the 2024 presidential vote where a major party sat that race out. */
  readonly margin: number;
  readonly marginSource: "own_race" | "presidential_2024";
  /** The race's margin has been moved to the district's new lines. */
  readonly marginMoved?: true;
  /** That margin and where it comes from, in words. */
  readonly marginStatement: string;
  /** The route's main component, before the missing ones lower the score. */
  readonly baseline: number;
  /** Share of the route's component weight that has evidence, 0 to 1. */
  readonly availableWeight: number;
  readonly formula: string;
  readonly components: readonly SeatScoreComponent[];
}

export interface SeatScoreComponent {
  readonly key: string;
  readonly label: string;
  readonly value: Fact<number>;
  /** How the value was reached, or the reason it is missing. */
  readonly explanation: string;
}

export interface StateLegislativeSeatRecord extends StateLegislativeSeatSummary {
  /**
   * The seat's latest retained general, from its current term: the election `generalMargin` reads.
   *
   * A holder who won a special election on a November ballot has that special here, with `special` set. One who won a
   * special on any other date has the last regular general instead, because those specials are not retained; the
   * holder was usually not in it, and `holder` then says so. Another candidate's result is never shown as the holder's.
   */
  readonly lastGeneral: Fact<SeatElection>;
  /**
   * The first round of the latest retained primary the holder's party held for this seat, or the all-party primary
   * where the state uses one. It can be a special primary. The other party's primary never stands in for it, and
   * neither does one from before the year of `lastGeneral`.
   */
  readonly lastPrimary: Fact<SeatElection>;
  /** Every gap in the record with its reason, except those on single candidate lines. `field` is a path such as "lastGeneral.holder". */
  readonly missing: readonly Readonly<{ field: string; reason: string }>[];
}

export interface SeatElection {
  readonly kind: "general" | "party_primary" | "all_party_primary";
  /** The party whose nominee a `party_primary` chose, named as in `candidates`. */
  readonly party?: string;
  readonly electionDate: string;
  readonly special: boolean;
  /** Candidates who win: the seats, or on an all-party primary ballot the places that go on to the general. */
  readonly places: number;
  /** More named candidates than places. On an all-party primary ballot, more than one name: the holder faced somebody even where everybody went on. */
  readonly contested: boolean;
  readonly certified: boolean;
  /** The Wikipedia revision the votes were read from, where the state's own count cannot be fetched. The state's list of winners confirms who won. Its facts cite `wikipedia-revision-<number>`, which is not in the source lock. */
  readonly page?: string;
  /** Write-in lines included. `party` is "Democratic", "Republican", or another party as the source prints it. */
  readonly candidates: readonly Readonly<{ name: string; party: Fact<string>; votes: Fact<number>; writeIn: boolean }>[];
  readonly totalVotes: Fact<number>;
  readonly holder: Fact<HolderResult>;
  /** Present when this count did not decide the winner and another retained source did: how, in words. */
  readonly settledBy?: Fact<string>;
  /** A later round of the same primary, where one is retained. */
  readonly runoff?: SeatElection;
}

/**
 * The holder's own line in an election.
 *
 * Where a district elects two or more members together, each voter may mark that many names. `share` is then the
 * holder's part of all the marks, so 25% can be a landslide in a two-member race, and `lead` is the distance to losing the
 * seat. Neither is a two-way margin.
 */
export interface HolderResult {
  readonly ballotName: string;
  readonly votes: Fact<number>;
  /** Percent of all votes counted in a general; percent of the named candidates' votes in a primary, as the score reads it. */
  readonly share: Fact<number>;
  /**
   * The holder's votes minus the best losing candidate's: the first named candidate who did not win a place. For a
   * holder who lost, their votes minus the last winner's, so it is negative. A tie is 0. Where a later count or round
   * decided the winner, the sign follows this count and can disagree with `won`. A write-in line is never the
   * runner-up, because it can stand for several people.
   */
  readonly lead: Fact<number>;
  /** Whether the holder won a place, over every retained round. */
  readonly won: Fact<boolean>;
}

const known = <T,>(value: T, sourceIds: readonly string[]): Fact<T> => ({ value, sourceIds });
const missing = (reason: string): Readonly<{ value: null; reason: string }> => ({ value: null, reason });
const one = (value: number): number => Math.round(value * 10) / 10;

const SCORE_SOURCE = [STATE_LEGISLATIVE_SCORE_V01.id];

const NO_GENERAL = "The latest returns Left Field has for this chamber have no contest for this seat. Some states leave an unopposed race off the ballot, and an older race is not used in its place.";
const NO_POSITION = "The district elects several members in separate contests, and the returns do not show which one is this holder's.";
const UNCOUNTED = "The state named its unopposed candidates without printing a count.";
const OFF_BALLOT = "Only one candidate was left for this seat, so the race was not on the ballot and there is no count.";
const uncountedReason = (count: Count): string => count.kind === "general" ? OFF_BALLOT : UNCOUNTED;
const noGeneralReason = (row: StateLegislativeScoreV01Row): string => row.status === "state_not_covered" ? "Left Field has no general-election returns for this state." : row.status === "roster_predates_contest" ? NO_POSITION : NO_GENERAL;

const UNSCORED: Readonly<Record<Exclude<StateLegislativeScoreV01Row["status"], "scored">, string>> = {
  state_not_covered: "Left Field has no general-election returns for this state, so the seat has no margin to score.",
  no_contest_for_district: "The latest returns have no contest for this seat, so it has no margin to score.",
  no_major_party_in_contest: "No Democrat or Republican ran in the seat's last general election, so it has no party margin to score.",
  holder_party_not_scored: "The holder is neither a Democrat nor a Republican, and the score has no route for other parties.",
  roster_predates_contest: "The holder did not win the seat's last general election, and the roster was taken before the winner could be seated.",
  no_democrat_in_baseline: "No Democrat ran in the seat's last general election, so its margin says nothing about how the district leans, and the 2024 presidential vote could not be placed in this district to use instead.",
  no_republican_in_baseline: "No Republican ran in the seat's last general election, so its margin says nothing about how the district leans, and the 2024 presidential vote could not be placed in this district to use instead.",
  holder_lost_primary: "The holder lost their 2026 primary and leaves at the end of the term.",
  other_party_won_baseline: "The other major party won the seat's last general election on record. The holder reached the seat since then, and Left Field has no race of theirs.",
};

function marginStatement(row: StateLegislativeScoreV01Row, democraticMargin: number): string {
  const margin = formatPartisanMargin(democraticMargin);
  const contest = row.baselineContested ? `the ${row.baselineCycleYear} general election for this seat` : `the ${row.baselineCycleYear} general election, which was uncontested`;
  const multi = (row.baselineSeats ?? 1) > 1 ? ` The district elects ${row.baselineSeats} members, so party totals across all candidates are used.` : "";
  return row.baselineResultStatus === "unofficial"
    ? `${margin} comes from unofficial returns from ${contest}; the state has not certified its canvass, so the figure may change.${multi}`
    : `The official state returns record ${margin} in ${contest}.${multi}`;
}

const PRESIDENTIAL_QUALITY = { official: "by the state's own count", measured: "worked out from precinct returns", estimate: "an estimate from precinct returns" } as const;

/** The seat's next election is on other lines than its last. */
const linesMoved = (row: Pick<StateLegislativeScoreV01Row, "stateCode" | "chamber" | "district">): boolean => newLinesFor(row.stateCode, row.chamber, districtKey(row.district))?.changed ?? false;

/** Where the scored margin comes from: the seat's own race, or the presidential vote and why it was needed. */
function baselineStatement(row: StateLegislativeScoreV01Row, ownRace: string): string {
  if (row.baselineMarginSource !== "presidential_2024") {
    const shift = row.baselineLinesShift ?? 0;
    return shift === 0 ? ownRace : `${ownRace} The district's lines have moved since then. That made it ${Math.abs(shift).toFixed(1)} points more ${shift > 0 ? "Democratic" : "Republican"} by the 2024 presidential vote, so the score starts from ${formatPartisanMargin(row.baselineMargin!)}.`;
  }
  const absent = row.ownRaceDemocraticMargin! > 0 ? "Republican" : "Democrat";
  return `No ${absent} ran in the ${row.baselineCycleYear} general election for this seat, so the score starts from the 2024 presidential vote in the ${linesMoved(row) ? "new " : ""}district: ${formatPartisanMargin(row.baselineMargin!)}, ${PRESIDENTIAL_QUALITY[row.baselinePresidentialQuality!]}.`;
}

function components(row: StateLegislativeScoreV01Row, baseline: string): SeatScoreComponent[] {
  const component = (key: string, label: string, value: number | null, explanation: string): SeatScoreComponent => ({ key, label, value: value === null ? missing(explanation) : known(value, SCORE_SOURCE), explanation });
  if (row.route === "democratic_incumbent_primary") {
    const alone = `so the structural baseline is the ${row.baselineMarginSource === "own_race" ? "own-race" : "presidential"} margin alone.`;
    const feasibility = row.primaryFeasibility === null
      ? row.primaryEvidenceStatus === "no_catalog_for_state" ? `The score reads only a state’s own count, and Left Field has none for a Democratic primary for this seat, ${alone}`
        : row.primaryEvidenceStatus === "no_contest_retained" ? `The retained primary catalog has no contest for this seat, ${alone}`
        : row.primaryEvidenceStatus === "all_party_primary" ? `The holder's ${row.primaryEvidenceCycleYear} primary put every party on one ballot, so it gives no Democratic primary share, ${alone}`
        : row.primaryEvidenceStatus === "multi_seat_primary" ? `The ${row.primaryEvidenceCycleYear} Democratic primary chose nominees for ${row.primaryEvidenceContest?.seats} seats together: ${row.primaryEvidenceContest?.candidates.map((candidate) => `${candidate.name} ${candidate.votes === null ? "unopposed, no count printed" : `${candidate.votes.toLocaleString("en-US")} votes`}`).join(", ")}. No single holder share applies, ${alone}`
        : row.primaryEvidenceStatus === "nominated_without_primary" ? `Democrats chose their ${row.primaryEvidenceCycleYear} nominee for this seat without a state-run primary. There is no vote share to read, ${alone}`
        : `The holder could not be matched to a named candidate in the latest retained Democratic primary, ${alone}`
      : `In the ${row.primaryEvidenceCycleYear ?? "latest retained"} Democratic primary the holder took ${(100 - row.primaryFeasibility).toFixed(1)}% of named-candidate votes; feasibility is 100 minus that share.`;
    return [
      component("blue_baseline", "Blue baseline", row.blueBaseline, `${baseline} The baseline is 0 at a 5-point Democratic margin, 90 at 27.5 points and 100 at 100 points.`),
      component("primary_feasibility", "Primary feasibility", row.primaryFeasibility, feasibility),
      component("incumbent_alignment_gap", "Incumbent alignment gap", null, "The retained alignment trackers cover Congress only, so the weight is omitted."),
      component("cash_vulnerability", "Cash vulnerability", null, "State campaign-finance filings are not retained, so the weight is omitted."),
    ];
  }
  return [
    component("general_election_competitiveness", "General-election competitiveness", row.competitiveness, `${baseline} A tied district begins at 100 and each Republican margin point subtracts four points.`),
    component("cash_vulnerability", "Cash vulnerability", null, "State campaign-finance filings are not retained, so the weight is omitted."),
    component("local_context", "Local context", null, "County-level local context is joined to House districts only, so the weight is omitted."),
    component("state_primary_contestation", "State Democratic primary contestation", row.stateContestation, row.stateContestation === null ? "No retained state-legislative Democratic primary catalog records uncontested contests for this state, so the weight is omitted." : "Share of the state's latest retained state-legislative Democratic primaries that drew more than one named candidate, scaled so 40% contested equals 100."),
  ];
}

/** One projection row as a summary. Exported for tests that need a row the data does not hold; callers use the two readers below. */
export function seatSummaryOf(row: StateLegislativeScoreV01Row, rosterId: string): StateLegislativeSeatSummary {
  const statement = row.ownRaceDemocraticMargin === null ? null : marginStatement(row, row.ownRaceDemocraticMargin);
  return {
    seatId: row.seatId, seatLabel: row.seatLabel, stateCode: row.stateCode, chamber: row.chamber, district: row.district,
    holder: known({ name: row.holderName, personId: row.openStatesId, party: row.incumbentParty, caucus: row.caucus ?? "Other", ...(row.partyMismatch && row.holderBaselineParty !== null ? { ranAs: row.holderBaselineParty } : {}) }, row.partyMismatch ? [rosterId, ...SCORE_SOURCE] : [rosterId]),
    nextElection: row.nextElectionYear === null ? missing(`The year follows from the seat's last general election. ${noGeneralReason(row)}`) : known({ year: row.nextElectionYear, termYears: row.termYears, ...(row.noDemocratFiled ? { noDemocratFiled: true as const } : {}) }, SCORE_SOURCE),
    generalMargin: statement === null
      ? missing(row.baselineContestId === null ? noGeneralReason(row) : "No Democrat or Republican ran in the seat's last general election.")
      : known({ democraticMargin: row.ownRaceDemocraticMargin!, electionDate: row.baselineElectionDate!, year: row.baselineCycleYear!, contested: row.baselineContested!, unofficial: row.baselineResultStatus === "unofficial", statement }, SCORE_SOURCE),
    score: row.status !== "scored" ? missing(UNSCORED[row.status]) : known({ score: row.score!, route: row.route as SeatScoreReasons["route"], margin: row.baselineMargin!, marginSource: row.baselineMarginSource!, ...(row.baselineLinesShift ? { marginMoved: true as const } : {}), marginStatement: baselineStatement(row, statement!), baseline: (row.structuralBaseline ?? row.competitiveness)!, availableWeight: row.availableWeight!, formula: row.formula!, components: components(row, baselineStatement(row, statement!)) }, SCORE_SOURCE),
  };
}

let seats: Readonly<{ summaries: readonly StateLegislativeSeatSummary[]; byId: ReadonlyMap<string, Readonly<{ summary: StateLegislativeSeatSummary; generalContestId: string | null; outgoing: boolean }>> }> | undefined;
function readSeats(): NonNullable<typeof seats> {
  if (seats) return seats;
  const lock = readSourceLock(), { rows } = readStateLegislativeScoreV01Projection(process.cwd(), lock);
  const rosterIds = new Map(readRefreshInputs(process.cwd(), lock).stateLegislativeRosterIds.map((id) => [id.split("-")[2]!.toUpperCase(), id]));
  const summaries = rows.map((row) => seatSummaryOf(row, rosterIds.get(row.stateCode)!));
  seats = { summaries, byId: new Map(rows.map((row, index) => [row.seatId, { summary: summaries[index]!, generalContestId: row.baselineContestId, outgoing: row.status === "roster_predates_contest" }])) };
  return seats;
}

/** Every seat's summary, scored or not, in seat-id order. Read once per process. */
export const stateLegislativeSeatSummaries = (): readonly StateLegislativeSeatSummary[] => readSeats().summaries;

/** One election from any of the retained files, before the holder is read out of it. */
interface Count {
  readonly contestId: string;
  readonly kind: SeatElection["kind"];
  /** The party of a party primary; null otherwise. */
  readonly ballotParty: string | null;
  readonly majorParty: "Democratic" | "Republican" | null;
  readonly electionDate: string;
  readonly special: boolean;
  readonly position: string | null;
  readonly round: "first" | "runoff";
  readonly places: number;
  readonly certified: boolean;
  readonly lines: readonly Readonly<{ name: string; party: string; votes: number; writeIn: boolean }>[];
  readonly totalVotes: number;
  readonly markedWinners: readonly string[] | null;
  /** The state named its nominees without a count, so the zeros in `lines` are not votes. */
  readonly uncounted: boolean;
  readonly settledBy?: Readonly<{ value: string; sourceIds: readonly string[] }>;
  readonly page?: string;
  readonly sourceIds: readonly string[];
}

const fromGeneral = (contest: StateGeneralContest): Count => ({
  contestId: contest.contestId, kind: "general", ballotParty: null, majorParty: null, electionDate: contest.electionDate, special: contest.electionKind === "special_general", position: contest.position, round: "first",
  places: contest.seats, certified: contest.resultStatus !== "unofficial", lines: contest.candidates.map(({ name, party, rawParty, votes, writeIn }) => ({ name, party: party === "Democratic" || party === "Republican" ? party : rawParty.trim(), votes, writeIn })), totalVotes: contest.totalVotes,
  markedWinners: contest.winners ?? null, uncounted: contest.unopposedWithoutCount === true,
  // The contest cites its first count only; the package holds the later count's winners.
  ...(contest.winners && !contest.unopposedWithoutCount ? { settledBy: { value: "A later official count, a ranked-choice final round or a runoff, named the winner. The votes here are the first count.", sourceIds: [STATE_LEGISLATIVE_GENERAL_RESULTS.id] } } : {}),
  sourceIds: [contest.sourceId],
});

const fromPrimary = (contest: StatePrimaryContest): Count => ({
  contestId: contest.contestId, kind: contest.system === "partisan" ? "party_primary" : "all_party_primary", ballotParty: contest.system === "partisan" ? contest.party ?? contest.rawParty : null, majorParty: contest.party,
  electionDate: contest.electionDate, special: contest.special, position: contest.position, round: contest.stage === "runoff" ? "runoff" : "first",
  places: contest.advance, certified: contest.countStatus === "certified", lines: contest.candidates.map((candidate) => ({ ...candidate, party: contest.system === "partisan" ? contest.party ?? contest.rawParty ?? "" : candidate.party ?? "" })), totalVotes: contest.totalVotes,
  markedWinners: contest.sourceMarkedWinners, uncounted: contest.unopposedWithoutCount,
  ...(contest.settledBySourceId ? { settledBy: { value: "The count did not decide the nominee. A separate official record did.", sourceIds: [contest.settledBySourceId] } } : {}),
  sourceIds: [contest.sourceId],
});

const fromCatalog = (contest: CatalogPrimary): Count => ({
  contestId: contest.contestId, kind: "party_primary", ballotParty: contest.party, majorParty: contest.party, electionDate: contest.electionDate, special: false, position: null, round: "first",
  places: 1, certified: countStatusOf(contest.certificationStatus) === "certified", lines: contest.candidates.map((candidate) => ({ ...candidate, party: contest.party, writeIn: false })), totalVotes: contest.candidates.reduce((sum, candidate) => sum + candidate.votes, 0),
  markedWinners: contest.sourceMarkedWinners, uncounted: false, sourceIds: contest.sourceIds,
});

/** States that hold no primary for a party with one candidate, so a nominee without one there had nobody else file. */
const NO_PRIMARY_FOR_ONE: ReadonlySet<string> = new Set(["AR", "DE", "FL", "KY", "NV", "SC", "VA"]);
/** The primary a sole candidate would have been in; null where the party may have chosen another way, as Virginia's Republicans often did before 2024. */
function fromSoleFiler(row: PartyWithoutPrimary, date: string | undefined): Count | null {
  if (row.disposition !== "nominated_without_primary" || row.nominees.length !== 1 || date === undefined || !NO_PRIMARY_FOR_ONE.has(row.stateCode) || (row.stateCode === "VA" && row.cycleYear < 2024 && row.party !== "Democratic")) return null;
  return {
    contestId: row.generalContestId, kind: "party_primary", ballotParty: row.party, majorParty: row.party === "Democratic" || row.party === "Republican" ? row.party : null, electionDate: date, special: false, position: null, round: "first", places: 1, certified: true,
    lines: row.nominees.map((name) => ({ name, party: row.party, votes: 0, writeIn: false })), totalVotes: 0, markedWinners: row.nominees, uncounted: true, sourceIds: [row.generalSourceId],
  };
}

type ListedPrimary = (typeof listed.primaries)[number];
/** A primary built by scripts/build-listed-primaries.ts, for a state whose files cannot be fetched. */
const fromListed = (contest: ListedPrimary): Count => ({
  contestId: `${contest.stateCode.toLowerCase()}:listed-primary:${contest.date.slice(0, 4)}:${contest.office}:${contest.district}:${contest.party}`, kind: "party_primary", ballotParty: contest.party, majorParty: contest.party as "Democratic" | "Republican",
  electionDate: contest.date, special: false, position: null, round: "first", places: contest.seats, certified: false,
  lines: [...contest.candidates.map(({ name, votes }) => ({ name, party: contest.party, votes, writeIn: false })), { name: "Write-ins", party: contest.party, votes: contest.writeIns, writeIn: true }],
  totalVotes: contest.candidates.reduce((sum, { votes }) => sum + votes, contest.writeIns), markedWinners: contest.candidates.filter(({ winner }) => winner).map(({ name }) => name), uncounted: false,
  page: listed.pages.find(({ revision }) => revision === contest.revision)!.url, sourceIds: [`wikipedia-revision-${contest.revision}`],
});

interface Returns {
  readonly roster: ReadonlyMap<string, StateLegislativeRosterRow>;
  readonly generals: ReadonlyMap<string, StateGeneralContest>;
  /** Primaries by `statePrimaryKey`, newest layer first: a layer that covers a seat hides the ones after it. */
  readonly primaries: Readonly<{ current: ReadonlyMap<string, readonly StatePrimaryContest[]>; earlier: ReadonlyMap<string, readonly StatePrimaryContest[]>; catalogs: ReadonlyMap<string, readonly CatalogPrimary[]>; listed: ReadonlyMap<string, readonly ListedPrimary[]> }>;
  readonly withoutPrimary: ReadonlyMap<string, PartyWithoutPrimary>;
  /** The day of each chamber's regular primaries before 2026, by state, office and year. */
  readonly primaryDays: ReadonlyMap<string, string>;
}

let returns: Returns | undefined;
function readReturns(): Returns {
  if (returns) return returns;
  const lock = readSourceLock(), root = process.cwd(), earlier = readEarlierStatePrimaryResults(root, lock);
  const byKey = <T,>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T[]> => {
    const map = new Map<string, T[]>();
    for (const row of rows) { const key = keyOf(row), list = map.get(key); if (list) list.push(row); else map.set(key, [row]); }
    return map;
  };
  const contestKey = (contest: StatePrimaryContest): string => `${contest.stateCode}|${contest.office}|${contest.district}`;
  returns = {
    roster: new Map(readStateLegislativeRoster(root, lock).rows.map((row) => [row.seatId, row])),
    generals: new Map(readStateLegislativeGeneralResults(root, lock).contests.map((contest) => [contest.contestId, contest])),
    primaries: {
      current: byKey(readStatePrimaryResults2026(root, lock).contests.filter((contest) => contest.office.startsWith("state_")), contestKey),
      earlier: byKey(earlier.contests, contestKey),
      catalogs: byKey(STATE_LEGISLATIVE_ROSTER.catalogIds.flatMap((id) => readCatalogPrimaries(lock, id, root)), statePrimaryKey),
      listed: byKey(listed.primaries, (contest) => `${contest.stateCode}|${contest.office}|${contest.district.toLowerCase()}`),
    },
    withoutPrimary: new Map(earlier.withoutPrimary.map((row) => [`${row.stateCode}|${row.office}|${row.district}|${row.party}`, row])),
    primaryDays: new Map(earlier.contests.filter((contest) => !contest.special && contest.stage !== "runoff").map((contest) => [`${contest.stateCode}|${contest.office}|${contest.electionDate.slice(0, 4)}`, contest.electionDate])),
  };
  return returns;
}

/** Every source behind an election: each round's count, and whatever settled it. */
const sourcesOf = (...rounds: readonly Count[]): string[] => [...new Set(rounds.flatMap((round) => [...round.sourceIds, ...(round.settledBy?.sourceIds ?? [])]))];

const evidenceOf = (count: Count): ContestEvidence => ({
  contestId: count.contestId, sourceIds: count.sourceIds, party: count.majorParty, electionDate: count.electionDate, seats: count.kind === "all_party_primary" ? 1 : count.places, advance: count.places,
  candidates: count.lines.filter((line) => !line.writeIn).map(({ name, votes }) => ({ name, votes })), sourceMarkedWinners: count.markedWinners, countStatus: count.certified ? "certified" : "unofficial",
});

function wonFact(count: Count, resolution: ContestResolution, sourceIds: readonly string[]): Fact<boolean> {
  if (resolution.status === "won" || resolution.status === "lost") return known(resolution.status === "won", sourceIds);
  if (resolution.status !== "pending") return missing("The rounds on record do not agree on whether this candidate is the holder.");
  if (!count.certified) return missing("The file does not say its count is certified, so it does not settle who won.");
  const votes = count.lines.filter((line) => !line.writeIn).map((line) => line.votes).sort((left, right) => right - left);
  return missing(votes[count.places - 1] === votes[count.places] ? "The count ended in a tie for the last place, and no source on record says how it was settled." : "No candidate cleared the share the state requires to avoid a runoff, and Left Field has no runoff result.");
}

function holderResult(count: Count, holder: HolderName, won: ContestResolution, wonSourceIds: readonly string[], outgoing: boolean): Fact<HolderResult> {
  const { sourceIds, places } = count, named = count.lines.filter((line) => !line.writeIn).sort((left, right) => right.votes - left.votes);
  const line = uniqueHolderMatch(holder, named);
  if (!line) return missing(count.kind !== "general" ? "No single candidate in this primary can be matched to the holder."
    : outgoing ? "No single candidate in this election can be matched to the holder. The roster was taken before its winners could be seated, so the holder may be leaving the seat."
    : "No single candidate in this election can be matched to the holder. They may have been appointed, won a special election since, or run under another name.");
  const total = count.kind === "general" ? count.totalVotes : named.reduce((sum, candidate) => sum + candidate.votes, 0);
  const winners = count.markedWinners ? named.filter((candidate) => count.markedWinners!.includes(candidate.name)) : named.slice(0, places);
  const losers = named.filter((candidate) => !winners.includes(candidate));
  const rival = winners.includes(line) ? losers[0] : winners.at(-1);
  return known({
    ballotName: line.name,
    votes: count.uncounted ? missing(uncountedReason(count)) : known(line.votes, sourceIds),
    share: count.uncounted ? missing(uncountedReason(count)) : total === 0 ? missing("The returns record no votes in this election.") : known(one((line.votes / total) * 100), sourceIds),
    lead: !rival ? missing("Nobody lost: no more named candidates ran than there were places.") : count.uncounted ? missing(uncountedReason(count)) : known(line.votes - rival.votes, sourceIds),
    won: wonFact(count, won, wonSourceIds),
  }, sourceIds);
}

function electionOf(count: Count, holder: HolderName, stateCode: string, { runoff, outgoing = false }: { runoff?: Count | undefined; outgoing?: boolean } = {}): SeatElection {
  const rounds = runoff ? [count, runoff] : [count];
  const won = count.kind === "general" ? resolveHolderGeneral(evidenceOf(count), holder, stateCode) : resolveHolderPrimary(rounds.map(evidenceOf), holder, stateCode);
  return {
    kind: count.kind, ...(count.ballotParty !== null ? { party: count.ballotParty } : {}), electionDate: count.electionDate, special: count.special, places: count.places, ...(count.page ? { page: count.page } : {}),
    contested: count.lines.filter((line) => !line.writeIn).length > (count.kind === "all_party_primary" ? 1 : count.places), certified: count.certified,
    candidates: count.lines.map((line) => ({
      name: line.name, writeIn: line.writeIn, votes: count.uncounted ? missing(uncountedReason(count)) : known(line.votes, count.sourceIds),
      party: line.party !== "" ? known(line.party, count.sourceIds) : missing(count.kind === "all_party_primary" ? "The count of this all-party primary does not carry candidates' parties." : "The returns print no party on this line."),
    })),
    totalVotes: count.uncounted ? missing(uncountedReason(count)) : known(count.totalVotes, count.sourceIds),
    holder: holderResult(count, holder, won, sourcesOf(...rounds), outgoing),
    ...(count.settledBy ? { settledBy: count.settledBy } : {}),
    ...(runoff ? { runoff: electionOf(runoff, holder, stateCode) } : {}),
  };
}

function lastGeneral(contestId: string, holder: HolderName, stateCode: string, outgoing: boolean): Fact<SeatElection> {
  const count = fromGeneral(readReturns().generals.get(contestId)!);
  return known(electionOf(count, holder, stateCode, { outgoing }), sourcesOf(count));
}

function lastPrimary(seat: StateLegislativeRosterRow, holder: HolderName, general: SeatElection | null): Fact<SeatElection> {
  const { primaries, withoutPrimary, primaryDays } = readReturns(), key = statePrimaryKey(seat);
  const major = seat.party === "Democratic" || seat.party === "Republican" ? seat.party : null;
  // A holder outside the major parties counts a party's primary only where it names them.
  const own = (count: Count): boolean => count.kind === "all_party_primary" || (major ? count.majorParty === major : uniqueHolderMatch(holder, count.lines) !== null);
  const latest = (counts: readonly Count[]): Fact<SeatElection> | null => {
    const mine = counts.filter(own), first = mine.filter((count) => count.round === "first");
    const date = first.map((count) => count.electionDate).sort().at(-1);
    if (date === undefined) return null;
    const year = date.slice(0, 4), generalYear = general?.electionDate.slice(0, 4);
    if (generalYear !== undefined && year < generalYear) return missing(`Left Field has no primary for the ${generalYear} election to this seat. The latest one it has is from ${year}.`);
    // A regular primary on the same day as a special one is for the term that starts later.
    const onDate = first.filter((count) => count.electionDate === date), regular = onDate.filter((count) => !count.special), sameDay = regular.length > 0 ? regular : onDate;
    const naming = sameDay.filter((count) => uniqueHolderMatch(holder, count.lines.filter((line) => !line.writeIn)) !== null);
    const count = sameDay.length === 1 ? sameDay[0]! : naming.length === 1 ? naming[0]! : null;
    if (!count) return missing("The district held separate primaries for several positions, and the returns do not show which one is this holder's.");
    if (count.lines.length === 0) return missing(`The ${year} returns say no candidate qualified for the ${count.ballotParty} primary for this seat.`);
    const runoff = mine.find((other) => other.round === "runoff" && other.special === count.special && other.position === count.position && other.electionDate > date);
    return known(electionOf(count, holder, seat.stateCode, { runoff }), sourcesOf(count, ...(runoff ? [runoff] : [])));
  };
  const current = primaries.current.get(key);
  if (current) {
    return latest(current.map(fromPrimary)) ?? missing(major ? `The 2026 returns hold no ${major} primary for this seat.` : "The holder belongs to neither major party, and no 2026 primary on record for this seat names them.");
  }
  const earlier = latest((primaries.earlier.get(key) ?? []).map(fromPrimary));
  if (earlier) return earlier;
  const none = major ? withoutPrimary.get(`${key}|${major}`) : undefined;
  const sole = none ? fromSoleFiler(none, primaryDays.get(`${none.stateCode}|${none.office}|${none.cycleYear}`)) : null;
  if (sole) return latest([sole])!;
  if (none) return missing(none.disposition === "nominated_without_primary" ? `The ${major} Party nominated ${none.nominees.map(ballotName).join(" and ")} for this seat in ${none.cycleYear} without a state-run primary.` : `The ${major} Party ran no candidate for this seat in ${none.cycleYear}, so there was no primary.`);
  return latest((primaries.catalogs.get(key) ?? []).map(fromCatalog)) ?? latest((primaries.listed.get(key) ?? []).map(fromListed)) ?? missing("Left Field has no primary for this seat.");
}

/** The gaps in a record, read off the record itself so the list cannot drift from it. */
function gapsIn(value: unknown, path: string): { field: string; reason: string }[] {
  if (Array.isArray(value)) return value.flatMap((item) => gapsIn(item, `${path}.${(item as { key?: string }).key}`));
  if (typeof value !== "object" || value === null) return [];
  if ("reason" in value) return [{ field: path, reason: value.reason as string }];
  if ("sourceIds" in value) return gapsIn((value as unknown as { value: unknown }).value, path);
  return Object.entries(value).filter(([key]) => key !== "candidates").flatMap(([key, item]) => gapsIn(item, path === "" ? key : key === "value" ? path : `${path}.${key}`));
}

/** The whole record for one seat, or null when no seated legislator has that id. The first call in a process reads the retained returns. */
export function stateLegislativeSeatRecord(seatId: string): StateLegislativeSeatRecord | null {
  const entry = readSeats().byId.get(seatId);
  if (!entry) return null;
  const { summary, generalContestId, outgoing } = entry, seat = readReturns().roster.get(seatId)!, holder = holderNameOf(seat);
  // Without a contest there is no margin either, for the same reason.
  const general = generalContestId === null ? summary.generalMargin as Extract<Fact<SeatElection>, { value: null }> : lastGeneral(generalContestId, holder, seat.stateCode, outgoing);
  const facts = { ...summary, lastGeneral: general, lastPrimary: lastPrimary(seat, holder, general.value) };
  return { ...facts, missing: gapsIn(facts, "") };
}
