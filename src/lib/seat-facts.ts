import { ballotQuestion, type BallotQuestion } from "@/rapid-acquisition/ballot-questions";
import { districtProfileFor, readDistrictProfiles, sharePercent, stateProfileFor, type DistrictProfile, type DistrictProfiles } from "@/rapid-acquisition/district-profiles";
import { readDistrictQuestionVotes, type DistrictQuestionVotes } from "@/rapid-acquisition/district-question-votes";
import { uniqueHolderMatch } from "@/rapid-acquisition/holder-name-match";
import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { readPreElectionSnapshot2026 } from "@/rapid-acquisition/pre-election-snapshot-2026";
import { holderNames } from "@/rapid-acquisition/seat-outcome-ledger";
import { readStateDistrictPresidential2024, type DistrictPresidentialQuality, type WithheldReason } from "@/rapid-acquisition/state-district-presidential-2024";
import { districtKey, type StateChamber } from "@/rapid-acquisition/state-legislative-roster";
import { readStatePrimaryResults2026 } from "@/rapid-acquisition/state-primary-results-2026";
import { readStatewidePresidential2024Pinned } from "@/rapid-acquisition/statewide-presidential-2024";

import type { PriorityChamber, PublicPriorityBrief } from "./house-priority-index";
import { nextRegularElectionYear } from "./election-years";
import { loadOutcomeLedger } from "./outcome-ledger-view";
import { getDefaultPriorityRepository } from "./priority-index-store";
import { priorityStandings } from "./priority-index-view";
import { stateLegislativeSeatRecord, stateLegislativeSeatSummaries, type SeatElection, type StateLegislativeSeatSummary } from "./state-legislative-seat-record";

/**
 * One flat row for every seat Left Field covers, scored or not: who holds it,
 * how they won, how the district voted for president and who lives there. The
 * finder, its CSV and the planning pages read these rows; the seat page reads
 * the same functions, so a number cannot differ between them.
 *
 * A missing value is null and its reason is kept beside it. It is never zero.
 */
export interface SeatContest {
  readonly kind: SeatElection["kind"];
  readonly year: number;
  readonly date: string;
  /** More candidates than places. */
  readonly contested: boolean;
  /** The holder's percent of the votes, and their lead in votes over the best losing candidate. */
  readonly share: number | null;
  readonly lead: number | null;
  readonly holderVotes: number | null;
  readonly totalVotes: number | null;
  /** False for a holder who lost: they keep the seat until the winner takes office. */
  readonly won: boolean | null;
  readonly places: number;
  /** Why the holder has no line of their own in this election, when they have none. */
  readonly holderReason: string | null;
}
export interface SeatGeneral extends SeatContest {
  /** The Democratic lead over the Republican in points, across every candidate of each party. */
  readonly democraticMargin: number | null;
  /** Named candidates of each party on the ballot; null where the ballot prints no parties, as in Nebraska. */
  readonly democrats: number | null;
  readonly republicans: number | null;
}
export interface SeatPresident {
  /** Harris minus Trump, in points of all presidential votes. */
  readonly margin: number;
  /** "published" is the figure the federal seat index uses. */
  readonly quality: DistrictPresidentialQuality | "published";
  readonly harrisVotes: number | null;
  readonly trumpVotes: number | null;
}
export interface SeatPeople {
  readonly adultCitizens: number | null;
  readonly renters: number | null;
  readonly rentBurdened: number | null;
  readonly college: number | null;
  readonly white: number | null;
  readonly black: number | null;
  readonly hispanic: number | null;
  readonly asian: number | null;
  readonly under30: number | null;
  readonly poverty: number | null;
  readonly transit: number | null;
  readonly medianIncome: number | null;
}
export interface SeatFacts {
  readonly id: string;
  readonly label: string;
  readonly stateCode: string;
  readonly chamber: PriorityChamber;
  readonly holder: string;
  /** The party the pages count the holder with; "Other" is neither major party. */
  readonly party: "Democratic" | "Republican" | "Other";
  readonly nextElection: number | null;
  readonly score: number | null;
  readonly rank: number | null;
  readonly unscoredReason: string | null;
  readonly general: SeatGeneral | null;
  readonly generalReason: string | null;
  readonly primary: SeatContest | null;
  readonly primaryReason: string | null;
  readonly president: SeatPresident | null;
  readonly presidentReason: string | null;
  readonly people: SeatPeople | null;
  readonly peopleReason: string | null;
}

export const CHAMBER_NAMES: Readonly<Record<PriorityChamber, string>> = { house: "U.S. House", senate: "U.S. Senate", governor: "Governor", state_house: "State House", state_senate: "State Senate" };

const WITHHELD: Readonly<Record<WithheldReason, string>> = {
  no_district_in_precinct_files: "The precinct returns do not name this district, so the presidential vote cannot be placed in it.",
  county_file_unreliable: "The precinct file for one of the district's counties repeats or drops votes, so no figure is given.",
  too_many_split_precincts: "Too many of the district's precincts are shared with a neighboring district to place their votes.",
  too_many_unplaced_precincts: "Too many of the district's precincts could not be matched to it.",
  lines_changed_after_2024: "The district was redrawn after the 2024 election.",
  elected_at_large: "The seat is elected by the whole District of Columbia, not by a ward.",
};
const NO_CONGRESS_GENERAL = "Left Field does not hold vote counts for federal and governor general elections yet.";

const chamberOf = (chamber: StateChamber): PriorityChamber => chamber === "lower" ? "state_house" : "state_senate";
const round = (value: number | null): number | null => value === null ? null : Math.round(value * 10) / 10;

function contestOf(election: SeatElection): SeatContest {
  const holder = election.holder.value;
  return {
    kind: election.kind, year: Number(election.electionDate.slice(0, 4)), date: election.electionDate, contested: election.contested, places: election.places,
    share: holder?.share.value ?? null, lead: holder?.lead.value ?? null, holderVotes: holder?.votes.value ?? null, won: holder?.won.value ?? null, totalVotes: election.totalVotes.value, holderReason: election.holder.value ? null : election.holder.reason,
  };
}

function named(election: SeatElection, party: string): number | null {
  const candidates = election.candidates.filter((candidate) => !candidate.writeIn), count = candidates.filter((candidate) => candidate.party.value === party).length;
  return count === 0 && candidates.some((candidate) => candidate.party.value === null || candidate.party.value === "Nonpartisan") ? null : count;
}

function peopleOf(profile: DistrictProfile): SeatPeople {
  const adults = Object.values(profile.adultsBySexAge).flatMap((ages) => Object.values(ages)).map((cell) => cell.estimate);
  const young = Object.values(profile.adultsBySexAge).map((ages) => ages["18-29"].estimate);
  const sum = (values: readonly (number | null)[]): number | null => values.some((value) => value === null) ? null : (values as number[]).reduce((total, value) => total + value, 0);
  const all = sum(adults), under30 = sum(young), share = (key: Parameters<typeof sharePercent>[1]): number | null => round(sharePercent(profile, key));
  return {
    adultCitizens: profile.measures.citizenVotingAgePopulation.estimate, medianIncome: profile.measures.medianHouseholdIncome.estimate,
    renters: share("renters"), rentBurdened: share("rentBurdened30Plus"), college: share("bachelorsOrHigher"), white: share("nonHispanicWhite"), black: share("nonHispanicBlack"), hispanic: share("hispanic"), asian: share("nonHispanicAsian"),
    under30: all && under30 !== null ? round((under30 / all) * 100) : null, poverty: share("poverty"), transit: share("publicTransit"),
  };
}

let profiles: DistrictProfiles | undefined;
const profilePackage = (): DistrictProfiles => (profiles ??= readDistrictProfiles());

/** Who lives in the seat's district, or in the state for a statewide office. */
export function profileForSeat(seat: Pick<SeatFacts, "id" | "chamber" | "stateCode" | "label">): DistrictProfile | null {
  if (seat.chamber === "house") return districtProfileFor(profilePackage(), seat.label);
  if (seat.chamber === "senate" || seat.chamber === "governor") return stateProfileFor(profilePackage(), seat.stateCode);
  const summary = summaries().get(seat.id);
  return summary ? districtProfileFor(profilePackage(), { stateCode: summary.stateCode, chamber: summary.chamber, districtKey: districtKey(summary.district) }) : null;
}

let summaryIndex: ReadonlyMap<string, StateLegislativeSeatSummary> | undefined;
const summaries = (): ReadonlyMap<string, StateLegislativeSeatSummary> => (summaryIndex ??= new Map(stateLegislativeSeatSummaries().map((seat) => [seat.seatId, seat])));

function build(): SeatFacts[] {
  const lock = readSourceLock(), root = process.cwd(), briefs = getDefaultPriorityRepository().getBriefs(), standings = priorityStandings(briefs), byId = new Map(briefs.map((row) => [row.seatCycleId, row]));
  const president = readStateDistrictPresidential2024(root, lock), presidentRows = new Map(president.rows.map((row) => [`${row.stateCode}|${row.chamber}|${row.districtKey}`, row])), presidentGaps = new Map(president.withheld.map((row) => [`${row.stateCode}|${row.chamber}|${row.districtKey}`, row.reason]));
  const districtPresident = (key: string): Pick<SeatFacts, "president" | "presidentReason"> => {
    const row = presidentRows.get(key), gap = presidentGaps.get(key);
    return row
      ? { president: { margin: row.democraticMarginPercentagePoints, quality: row.quality, harrisVotes: row.harrisVotes, trumpVotes: row.trumpVotes }, presidentReason: null }
      : { president: null, presidentReason: gap ? WITHHELD[gap] : "No presidential figure is retained for this district." };
  };
  const standing = (id: string): Pick<SeatFacts, "score" | "rank"> => ({ score: byId.get(id)?.provisionalTargetScore ?? null, rank: standings.get(id)?.rank ?? null });
  const people = (seat: Pick<SeatFacts, "id" | "chamber" | "stateCode" | "label">): Pick<SeatFacts, "people" | "peopleReason"> => {
    const profile = profileForSeat(seat);
    return profile ? { people: peopleOf(profile), peopleReason: null } : { people: null, peopleReason: "The Census Bureau publishes no figures for this district." };
  };

  const states = stateLegislativeSeatSummaries().map((seat): SeatFacts => {
    const record = stateLegislativeSeatRecord(seat.seatId)!, key = `${seat.stateCode}|${seat.chamber}|${districtKey(seat.district)}`;
    const facts = { id: seat.seatId, label: seat.seatLabel, stateCode: seat.stateCode, chamber: chamberOf(seat.chamber) };
    const general = record.lastGeneral, primary = record.lastPrimary;
    return {
      ...facts, holder: seat.holder.value?.name ?? "Vacant", party: seat.holder.value?.caucus ?? "Other", nextElection: seat.nextElection.value?.year ?? null,
      ...standing(seat.seatId), unscoredReason: seat.score.value === null ? seat.score.reason : null,
      general: general.value ? { ...contestOf(general.value), democraticMargin: seat.generalMargin.value?.democraticMargin ?? null, democrats: named(general.value, "Democratic"), republicans: named(general.value, "Republican") } : null, generalReason: general.value ? null : general.reason,
      primary: primary.value ? contestOf(primary.value) : null, primaryReason: primary.value ? null : primary.reason,
      ...districtPresident(key),
      ...people(facts),
    };
  });

  const ledger = new Map(loadOutcomeLedger().rows.map((row) => [row.seatId, row])), names = holderNames(root, lock, readPreElectionSnapshot2026(root, lock));
  const contests = new Map(readStatePrimaryResults2026(root, lock).contests.map((contest) => [contest.contestId, contest]));
  const federalPrimary = (brief: PublicPriorityBrief): Pick<SeatFacts, "primary" | "primaryReason"> => {
    const row = ledger.get(brief.seatCycleId), contest = row?.primary.contestId ? contests.get(row.primary.contestId) : undefined, name = names.get(brief.seatCycleId);
    if (!contest || !name || row?.holderId !== brief.bioguideId || row.primary.status === "not_applicable") return { primary: null, primaryReason: "No 2026 primary with the present holder on the ballot is retained." };
    const kind = contest.system === "partisan" ? "party_primary" as const : "all_party_primary" as const;
    if (contest.unopposedWithoutCount) return { primary: { kind, year: 2026, date: contest.electionDate, contested: false, share: null, lead: null, holderVotes: null, totalVotes: null, won: true, places: contest.advance, holderReason: null }, primaryReason: null };
    const lines = contest.candidates.filter((candidate) => !candidate.writeIn).sort((left, right) => right.votes - left.votes), line = uniqueHolderMatch(name, lines);
    if (!line) return { primary: null, primaryReason: "No single candidate in the retained 2026 primary can be matched to the holder." };
    const total = lines.reduce((sum, candidate) => sum + candidate.votes, 0), rival = lines.indexOf(line) < contest.advance ? lines[contest.advance] : lines[contest.advance - 1];
    return { primary: { kind, year: 2026, date: contest.electionDate, contested: lines.length > contest.advance, share: total > 0 ? round((line.votes / total) * 100) : null, lead: rival ? line.votes - rival.votes : null, holderVotes: line.votes, totalVotes: total, won: row.primary.status === "won" ? true : row.primary.status === "lost" ? false : null, places: contest.advance, holderReason: null }, primaryReason: null };
  };
  const statewide = new Map(readStatewidePresidential2024Pinned(root, lock).rows.map((row) => [row.stateCode, row]));
  const federal = briefs.filter((row) => row.chamber === "house" || row.chamber === "senate" || row.chamber === "governor").map((brief): SeatFacts => {
    const facts = { id: brief.seatCycleId, label: brief.districtLabel, stateCode: brief.stateCode, chamber: brief.chamber }, state = brief.chamber === "house" ? undefined : statewide.get(brief.stateCode);
    return {
      ...facts, holder: brief.incumbentName, party: brief.incumbentParty, nextElection: nextRegularElectionYear(brief), ...standing(brief.seatCycleId), unscoredReason: null,
      general: null, generalReason: NO_CONGRESS_GENERAL, ...federalPrimary(brief),
      president: { margin: round(brief.presidentialDemocraticMargin2024)!, quality: "published", harrisVotes: state?.democraticVotes ?? null, trumpVotes: state?.republicanVotes ?? null }, presidentReason: null,
      ...people(facts),
    };
  });
  return [...federal, ...states];
}

let cache: readonly SeatFacts[] | undefined, index: ReadonlyMap<string, SeatFacts> | undefined;
/** Every seat, federal seats first. Built once per process; it takes a few seconds. */
export const seatFacts = (): readonly SeatFacts[] => (cache ??= build());
export const seatFactsFor = (id: string): SeatFacts | undefined => (index ??= new Map(seatFacts().map((seat) => [seat.id, seat]))).get(id);

/** How a district answered one statewide ballot question. `share` is the percent for the answer the question's `stand` describes. */
export interface SeatAnswer {
  readonly question: BallotQuestion;
  readonly share: number;
  readonly statewideShare: number;
  readonly votes: number;
  readonly quality: DistrictPresidentialQuality;
}
let questions: DistrictQuestionVotes | undefined;
const questionPackage = (): DistrictQuestionVotes => (questions ??= readDistrictQuestionVotes());
let answers: ReadonlyMap<string, readonly SeatAnswer[]> | undefined;
function answerIndex(): ReadonlyMap<string, readonly SeatAnswer[]> {
  if (answers) return answers;
  const map = new Map<string, SeatAnswer[]>();
  for (const result of questionPackage().questions) {
    const question = ballotQuestion(result.id), percent = (votes: Readonly<{ yes: number; no: number }>): number => round((100 * votes[question.counted]) / (votes.yes + votes.no))!;
    for (const row of result.rows) {
      const key = `${question.stateCode}|${row.chamber}|${row.district}`;
      map.set(key, [...(map.get(key) ?? []), { question, share: percent(row), statewideShare: percent(result.statewide), votes: row.yes + row.no, quality: row.quality }]);
    }
  }
  return (answers = map);
}
/** The questions a seat's own voters answered, newest first. For a statewide office that is the whole state's answer. */
export function answersForSeat(seat: Pick<SeatFacts, "id" | "chamber" | "stateCode" | "label">): readonly SeatAnswer[] {
  if (seat.chamber === "senate" || seat.chamber === "governor") {
    return questionPackage().questions.map((result) => ({ result, question: ballotQuestion(result.id) })).filter(({ question }) => question.stateCode === seat.stateCode).sort((left, right) => right.question.year - left.question.year)
      .map(({ result: { statewide }, question }) => { const share = round((100 * statewide[question.counted]) / (statewide.yes + statewide.no))!; return { question, share, statewideShare: share, votes: statewide.yes + statewide.no, quality: "measured" as const }; });
  }
  const summary = summaries().get(seat.id);
  const key = seat.chamber === "house" ? `${seat.stateCode}|house|${seat.label}` : summary ? `${summary.stateCode}|${summary.chamber}|${districtKey(summary.district)}` : null;
  return key === null ? [] : [...(answerIndex().get(key) ?? [])].sort((left, right) => right.question.year - left.question.year);
}
