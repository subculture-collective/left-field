import { ballotQuestion, type BallotQuestion } from "@/rapid-acquisition/ballot-questions";
import { candidateParty, CONGRESS_GENERAL_DATE, readCongressGeneral2024 } from "@/rapid-acquisition/congress-general-2024";
import { districtProfileFor, readDistrictProfiles, sharePercent, stateProfileFor, type DistrictProfile, type DistrictProfiles } from "@/rapid-acquisition/district-profiles";
import { readDistrictQuestionVotes, type DistrictQuestionVotes } from "@/rapid-acquisition/district-question-votes";
import { GENERAL_RESULTS, type GeneralContest } from "@/rapid-acquisition/general-results";
import { uniqueHolderMatch, type HolderName } from "@/rapid-acquisition/holder-name-match";
import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { readPreElectionSnapshot2026 } from "@/rapid-acquisition/pre-election-snapshot-2026";
import { holderNames, splitName } from "@/rapid-acquisition/seat-outcome-ledger";
import { readStateDistrictPresidential2024, type DistrictPresidentialQuality, type WithheldReason } from "@/rapid-acquisition/state-district-presidential-2024";
import { newLinesFor } from "@/rapid-acquisition/mississippi-2027-districts";
import { districtKey, type StateChamber } from "@/rapid-acquisition/state-legislative-roster";
import { readStatePrimaryResults2026, type StatePrimaryContest } from "@/rapid-acquisition/state-primary-results-2026";
import { readStatewidePresidential2024Pinned } from "@/rapid-acquisition/statewide-presidential-2024";

import type { PriorityChamber, PublicPriorityBrief } from "./house-priority-index";
import { legislativeYears, nextRegularElectionYear } from "./election-years";
import { massachusettsCounts, massachusettsStatewide } from "./massachusetts-questions";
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
  /** More candidates than places, or on an all-party primary ballot more than one. */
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
  /** Where one count filled several places together: the votes of the last candidate to win one and the first to miss, null when nobody missed. */
  readonly line?: Readonly<{ lastIn: number | null; firstOut: number | null }>;
  /** The page the count was read from, where it is not in the source ledger. */
  readonly page?: string | null;
}
export interface SeatGeneral extends SeatContest {
  /** The Democratic lead over the Republican in points, across every candidate of each party. */
  readonly democraticMargin: number | null;
  /** Named candidates of each party on the ballot; null where the ballot prints no parties, as in Nebraska. */
  readonly democrats: number | null;
  readonly republicans: number | null;
  /** Votes for every Democrat on the ballot; null where there was none, no count or no party on the ballot. */
  readonly democraticVotes: number | null;
  /** What a reader must know before comparing this election with the next one. */
  readonly note: string | null;
  /** Who won, for Congress and governors; a state seat's record lists its own candidates. */
  readonly winner: Readonly<{ name: string; party: SeatFacts["party"]; share: number | null; holds: boolean }> | null;
  /** The page the count was read from, where it is not in the source ledger. */
  readonly page: string | null;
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
  votes_missing_from_precinct_files: "The precinct returns for this district are incomplete: its votes do not add up to what its counties cast.",
  too_many_split_precincts: "Too many of the district's precincts are shared with a neighboring district to place their votes.",
  too_many_unplaced_precincts: "Too many of the district's precincts could not be matched to it.",
  lines_changed_after_2024: "The district was redrawn after the 2024 election.",
};
const NO_GENERAL = "Left Field has no general election result for this seat.";
const DRAWN_AGAIN = "The Legislature has drawn this district again since, so the next election here is on different lines.";
const ONE_BALLOT = "Every party shared one ballot in October. A majority on it won the seat, so there was no November runoff.";
/** Louisiana's October ballot is the primary and, where somebody has a majority, the election too. */
export const oneBallot = ({ primary, general }: Pick<SeatFacts, "primary" | "general">): boolean => primary?.kind === "all_party_primary" && primary.date === general?.date;
/** Louisiana elects its legislature and governor on one October ballot for every party. Without a majority, the first two meet in November. */
export const octoberElection = ({ stateCode, chamber }: Pick<SeatFacts, "stateCode" | "chamber">): boolean => stateCode === "LA" && (chamber === "state_house" || chamber === "state_senate" || chamber === "governor");
/** States that have drawn new US House districts since the 2024 election. */
export const HOUSE_LINES_CHANGED: Readonly<Record<string, string>> = { AL: "Alabama", CA: "California", FL: "Florida", LA: "Louisiana", NC: "North Carolina", OH: "Ohio", TN: "Tennessee", TX: "Texas", UT: "Utah" };

const chamberOf = (chamber: StateChamber): PriorityChamber => chamber === "lower" ? "state_house" : "state_senate";
const round = (value: number | null): number | null => value === null ? null : Math.round(value * 10) / 10;

function contestOf(election: SeatElection): SeatContest {
  const holder = election.holder.value;
  return {
    kind: election.kind, year: Number(election.electionDate.slice(0, 4)), date: election.electionDate, contested: election.contested, places: election.places,
    share: holder?.share.value ?? null, lead: holder?.lead.value ?? null, holderVotes: holder?.votes.value ?? null, won: holder?.won.value ?? null, totalVotes: election.totalVotes.value, holderReason: election.holder.value ? null : election.holder.reason,
    ...(election.page ? { page: election.page } : {}),
    ...(election.places > 1 && election.kind !== "all_party_primary" && !election.runoff && !election.settledBy ? { line: placeLine(election) } : {}),
  };
}
function placeLine(election: SeatElection): NonNullable<SeatContest["line"]> {
  const votes = election.candidates.filter((candidate) => !candidate.writeIn).map((candidate) => candidate.votes.value);
  if (!election.contested || votes.some((value) => value === null)) return { lastIn: null, firstOut: null };
  const sorted = (votes as number[]).sort((left, right) => right - left);
  return { lastIn: sorted[election.places - 1]!, firstOut: sorted[election.places]! };
}

function named(election: SeatElection, party: string): number | null {
  const candidates = election.candidates.filter((candidate) => !candidate.writeIn), count = candidates.filter((candidate) => candidate.party.value === party).length;
  return count === 0 && candidates.some((candidate) => candidate.party.value === null || candidate.party.value === "Nonpartisan") ? null : count;
}

function partyVotes(election: SeatElection, party: string): number | null {
  const votes = election.candidates.filter((candidate) => candidate.party.value === party).map((candidate) => candidate.votes.value);
  return votes.length === 0 || votes.some((value) => value === null) ? null : (votes as number[]).reduce((sum, value) => sum + value, 0);
}

/** A rival with the holder’s own name, by holder: two men named Dan Sullivan ran for the Senate in Alaska in 2026. */
const NAMESAKES: Readonly<Record<string, readonly string[]>> = { S001198: ["Daniel J. Sullivan Jr."] };
const ROUNDS = { ranked: "Nobody had a majority of first choices, so these are the votes of the last round.", runoff: "Nobody had a majority in the first count, so these are the votes of the runoff.", primary: "The winner had a majority in the all-party primary, so there was no runoff." };
/** A contest for Congress or governor in the shape the state seats use. */
function federalGeneralOf(contest: GeneralContest, holder: HolderName | undefined, lines: string | null): SeatGeneral {
  const count = (party: "Democratic" | "Republican"): number => contest.candidates.filter((candidate) => candidateParty(candidate.party) === party).length + (contest.unopposed && candidateParty(contest.unopposed.party) === party ? 1 : 0);
  const votes = (party: "Democratic" | "Republican"): number => contest.candidates.filter((candidate) => candidateParty(candidate.party) === party).reduce((sum, candidate) => sum + candidate.votes, 0);
  const notes = [...(contest.unexpiredTerm ? ["A special election for the rest of the term."] : []), ...(contest.settledBy ? [ROUNDS[contest.settledBy]] : []), ...(lines ? [lines] : [])];
  const democrats = count("Democratic"), republicans = count("Republican"), base = { kind: "general" as const, year: Number(contest.date.slice(0, 4)), date: contest.date, places: 1, democrats, republicans, note: notes.join(" ") || null, page: contest.page };
  if (contest.totalVotes === null) {
    const { name, party } = contest.unopposed!, holds = holder !== undefined && uniqueHolderMatch(holder, [contest.unopposed!]) !== null;
    return { ...base, democraticVotes: null, contested: false, share: null, lead: null, holderVotes: null, totalVotes: null, won: holds ? true : null, holderReason: null, democraticMargin: null, winner: { name, party: candidateParty(party), share: null, holds } };
  }
  const total = contest.totalVotes, line = holder ? uniqueHolderMatch(holder, contest.candidates) : null, best = contest.candidates[0]!, rival = line === best ? contest.candidates[1] : best, percent = (value: number): number => round((value / total) * 100)!;
  return {
    ...base, democraticVotes: democrats > 0 ? votes("Democratic") : null, contested: contest.candidates.length > 1, totalVotes: total, democraticMargin: democrats > 0 && republicans > 0 ? percent(votes("Democratic") - votes("Republican")) : null,
    share: line ? percent(line.votes) : null, holderVotes: line?.votes ?? null, lead: line && rival ? line.votes - rival.votes : null, won: line ? line === best : null,
    holderReason: line ? null : "The present holder was not a candidate in this election.", winner: { name: best.name, party: candidateParty(best.party), share: percent(best.votes), holds: line === best },
  };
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
  const summary = summaries().get(seat.id), own = summary && { stateCode: summary.stateCode, chamber: summary.chamber, districtKey: districtKey(summary.district) }, profile = own ? districtProfileFor(profilePackage(), own) : null;
  return profile && newLinesFor(own!.stateCode, own!.chamber, own!.districtKey)?.changed ? { ...profile, redrawnAfterVintage: true } : profile;
}

let summaryIndex: ReadonlyMap<string, StateLegislativeSeatSummary> | undefined;
const summaries = (): ReadonlyMap<string, StateLegislativeSeatSummary> => (summaryIndex ??= new Map(stateLegislativeSeatSummaries().map((seat) => [seat.seatId, seat])));

type DistrictPresident = Pick<SeatFacts, "president" | "presidentReason">;
let presidents: ReadonlyMap<string, DistrictPresident> | undefined;
/** How a legislative district voted for president, whether or not anyone holds its seat now. */
export function districtPresident(stateCode: string, chamber: StateChamber, district: string): DistrictPresident {
  if (!presidents) {
    const { rows, withheld } = readStateDistrictPresidential2024(), keyOf = (row: Readonly<{ stateCode: string; chamber: string; districtKey: string }>): string => `${row.stateCode}|${row.chamber}|${row.districtKey}`;
    presidents = new Map<string, DistrictPresident>([
      ...withheld.map((row) => [keyOf(row), { president: null, presidentReason: WITHHELD[row.reason] }] as const),
      ...rows.map((row) => [keyOf(row), { president: { margin: row.democraticMarginPercentagePoints, quality: row.quality, harrisVotes: row.harrisVotes, trumpVotes: row.trumpVotes }, presidentReason: null }] as const),
    ]);
  }
  return presidents.get(`${stateCode}|${chamber}|${districtKey(district)}`) ?? { president: null, presidentReason: "Left Field has no presidential figure for this district." };
}
/** Whoever holds the seat now, by the id their own records use: Congress's for its members, Open States' for the rest. */
export const holderPersonId = (seatId: string): string | null => summaries().get(seatId)?.holder.value?.personId ?? getDefaultPriorityRepository().getBrief(seatId)?.bioguideId ?? null;

/** The contests a federal seat's row was read from, for pages that list every candidate. */
export interface FederalBallots { readonly holder: HolderName | null; readonly primary: StatePrimaryContest | null; readonly general: GeneralContest | null; /** A House seat's general election in 2024, a presidential year, on the lines `lines` says have changed since. */ readonly presidentialYear: GeneralContest | null; readonly lines: string | null }
const federalBallots = new Map<string, FederalBallots>();

function build(): SeatFacts[] {
  const lock = readSourceLock(), root = process.cwd(), briefs = getDefaultPriorityRepository().getBriefs(), standings = priorityStandings(briefs), byId = new Map(briefs.map((row) => [row.seatCycleId, row]));
  const standing = (id: string): Pick<SeatFacts, "score" | "rank"> => ({ score: byId.get(id)?.provisionalTargetScore ?? null, rank: standings.get(id)?.rank ?? null });
  const people = (seat: Pick<SeatFacts, "id" | "chamber" | "stateCode" | "label">): Pick<SeatFacts, "people" | "peopleReason"> => {
    const profile = profileForSeat(seat);
    return profile ? { people: peopleOf(profile), peopleReason: null } : { people: null, peopleReason: "The Census Bureau publishes no figures for this district." };
  };

  const years = legislativeYears(stateLegislativeSeatSummaries().map((seat) => ({ id: seat.seatId, chamberKey: `${seat.stateCode}|${seat.chamber}`, district: seat.district, last: seat.nextElection.value })));
  const states = stateLegislativeSeatSummaries().map((seat): SeatFacts => {
    const record = stateLegislativeSeatRecord(seat.seatId)!;
    const facts = { id: seat.seatId, label: seat.seatLabel, stateCode: seat.stateCode, chamber: chamberOf(seat.chamber) };
    const general = record.lastGeneral, primary = record.lastPrimary;
    // A margin between the parties means nothing where only one of them ran.
    const bothRan = general.value !== null && (named(general.value, "Democratic") ?? 0) > 0 && (named(general.value, "Republican") ?? 0) > 0;
    return {
      ...facts, holder: seat.holder.value?.name ?? "Vacant", party: seat.holder.value?.caucus ?? "Other", nextElection: years.get(seat.seatId) ?? null,
      ...standing(seat.seatId), unscoredReason: seat.score.value === null ? seat.score.reason : null,
      general: general.value ? { ...contestOf(general.value), democraticMargin: bothRan ? seat.generalMargin.value?.democraticMargin ?? null : null, democrats: named(general.value, "Democratic"), republicans: named(general.value, "Republican"), democraticVotes: partyVotes(general.value, "Democratic"), note: general.value.contested && primary.value?.kind === "all_party_primary" && primary.value.electionDate === general.value.electionDate ? ONE_BALLOT : newLinesFor(seat.stateCode, seat.chamber, districtKey(seat.district))?.changed ? DRAWN_AGAIN : null, winner: null, page: null } : null, generalReason: general.value ? null : general.reason,
      primary: primary.value ? contestOf(primary.value) : null, primaryReason: primary.value ? null : primary.reason,
      ...districtPresident(seat.stateCode, seat.chamber, seat.district),
      ...people(facts),
    };
  });

  const ledger = new Map(loadOutcomeLedger().rows.map((row) => [row.seatId, row])), names = holderNames(root, lock, readPreElectionSnapshot2026(root, lock));
  const contests = new Map(readStatePrimaryResults2026(root, lock).contests.map((contest) => [contest.contestId, contest]));
  const federalPrimary = (brief: PublicPriorityBrief): Pick<SeatFacts, "primary" | "primaryReason"> => {
    const row = ledger.get(brief.seatCycleId), contest = row?.primary.contestId ? contests.get(row.primary.contestId) : undefined, name = names.get(brief.seatCycleId);
    if (!contest || !name || row?.holderId !== brief.bioguideId || row.primary.status === "not_applicable") return { primary: null, primaryReason: "Left Field has no 2026 primary result with the present holder on the ballot." };
    const kind = contest.system === "partisan" ? "party_primary" as const : "all_party_primary" as const;
    if (contest.unopposedWithoutCount) return { primary: { kind, year: 2026, date: contest.electionDate, contested: false, share: null, lead: null, holderVotes: null, totalVotes: null, won: true, places: contest.advance, holderReason: null }, primaryReason: null };
    const lines = contest.candidates.filter((candidate) => !candidate.writeIn).sort((left, right) => right.votes - left.votes), line = uniqueHolderMatch(name, lines);
    if (!line) return { primary: null, primaryReason: "No single candidate in the 2026 primary can be matched to the holder." };
    const total = lines.reduce((sum, candidate) => sum + candidate.votes, 0), rival = lines.indexOf(line) < contest.advance ? lines[contest.advance] : lines[contest.advance - 1];
    return { primary: { kind, year: 2026, date: contest.electionDate, contested: lines.length > (kind === "all_party_primary" ? 1 : contest.advance), share: total > 0 ? round((line.votes / total) * 100) : null, lead: rival ? line.votes - rival.votes : null, holderVotes: line.votes, totalVotes: total, won: row.primary.status === "won" ? true : row.primary.status === "lost" ? false : null, places: contest.advance, holderReason: null }, primaryReason: null };
  };
  const clerk = readCongressGeneral2024(root, lock).filter((contest) => !contest.unexpiredTerm).map((contest): GeneralContest => ({ ...contest, date: CONGRESS_GENERAL_DATE, settledBy: null, page: null }));
  // The newest count comes last and stands. Each senator's seat is told apart by the year it was last filled for.
  const generals = new Map([...clerk, ...GENERAL_RESULTS].sort((left, right) => left.date.localeCompare(right.date)).map((contest) => [`${contest.office}|${contest.stateCode}|${contest.office === "senate" ? contest.unexpiredTerm ? 2028 : Number(contest.date.slice(0, 4)) + 6 : contest.district ?? ""}`, contest]));
  const generalFor = (brief: PublicPriorityBrief): GeneralContest | undefined => generals.get(`${brief.chamber}|${brief.stateCode}|${brief.chamber === "senate" ? nextRegularElectionYear(brief) : brief.chamber === "house" ? brief.districtLabel.slice(3) : ""}`);
  /** The holder's name as their own roster keeps it, or read off the page for someone seated since. */
  const holderOf = (brief: PublicPriorityBrief): HolderName => {
    const name = (ledger.get(brief.seatCycleId)?.holderId === brief.bioguideId ? names.get(brief.seatCycleId) : undefined) ?? splitName(brief.incumbentName), namesakes = NAMESAKES[brief.bioguideId];
    return namesakes ? { ...name, namesakes } : name;
  };
  const redrawnSince = (brief: PublicPriorityBrief): string | null => brief.chamber === "house" && HOUSE_LINES_CHANGED[brief.stateCode] ? `${HOUSE_LINES_CHANGED[brief.stateCode]} has redrawn its U.S. House districts since, so the next election here is on different lines.` : null;
  const house2024 = new Map(clerk.filter((contest) => contest.office === "house").map((contest) => [`${contest.stateCode}-${contest.district}`, contest]));
  const federalGeneral = (brief: PublicPriorityBrief): Pick<SeatFacts, "general" | "generalReason"> => {
    const contest = generalFor(brief);
    if (!contest) return { general: null, generalReason: NO_GENERAL };
    return { general: federalGeneralOf(contest, holderOf(brief), contest.date === CONGRESS_GENERAL_DATE ? redrawnSince(brief) : null), generalReason: null };
  };
  const statewide = new Map(readStatewidePresidential2024Pinned(root, lock).rows.map((row) => [row.stateCode, row]));
  const federal = briefs.filter((row) => row.chamber === "house" || row.chamber === "senate" || row.chamber === "governor").map((brief): SeatFacts => {
    const facts = { id: brief.seatCycleId, label: brief.districtLabel, stateCode: brief.stateCode, chamber: brief.chamber }, state = brief.chamber === "house" ? undefined : statewide.get(brief.stateCode), general = federalGeneral(brief), primary = federalPrimary(brief);
    federalBallots.set(brief.seatCycleId, { holder: holderOf(brief), primary: (primary.primary && contests.get(ledger.get(brief.seatCycleId)!.primary.contestId!)) || null, general: (general.general && generalFor(brief)) || null, presidentialYear: (brief.chamber === "house" && general.general?.date !== CONGRESS_GENERAL_DATE && house2024.get(brief.districtLabel)) || null, lines: redrawnSince(brief) });
    return {
      ...facts, holder: brief.incumbentName, party: brief.incumbentParty, nextElection: nextRegularElectionYear(brief), ...standing(brief.seatCycleId), unscoredReason: null,
      ...general, ...primary,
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

/** The contests behind a federal seat's `primary` and `general`; undefined for a state seat, whose record lists its own candidates. */
export const federalBallotsFor = (id: string): FederalBallots | undefined => { seatFacts(); return federalBallots.get(id); };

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
/** How the precinct packages name a seat's district; null for a statewide office. */
export function districtOf(seat: Pick<SeatFacts, "id" | "chamber" | "label">): Readonly<{ chamber: string; district: string }> | null {
  if (seat.chamber === "house") return { chamber: "house", district: seat.label };
  const summary = summaries().get(seat.id);
  return summary ? { chamber: summary.chamber, district: districtKey(summary.district) } : null;
}
/** Massachusetts is in no national precinct file; its own count of each question is used instead. */
function massachusettsAnswers(seat: Pick<SeatFacts, "id" | "chamber">): readonly SeatAnswer[] {
  const percent = (question: BallotQuestion, { yes, no }: Readonly<{ yes: number; no: number }>): number => round((100 * (question.counted === "yes" ? yes : no)) / (yes + no))!;
  return (seat.chamber === "senate" || seat.chamber === "governor" ? massachusettsStatewide() : massachusettsCounts(seat.id))
    .map(({ question, yes, no, statewide }): SeatAnswer => ({ question, share: percent(question, { yes, no }), statewideShare: percent(question, statewide), votes: yes + no, quality: "measured" }))
    .sort((left, right) => right.question.year - left.question.year);
}
/** The questions a seat's own voters answered, newest first. For a statewide office that is the whole state's answer. */
export function answersForSeat(seat: Pick<SeatFacts, "id" | "chamber" | "stateCode" | "label">): readonly SeatAnswer[] {
  if (seat.stateCode === "MA") return massachusettsAnswers(seat);
  if (seat.chamber === "senate" || seat.chamber === "governor") {
    return questionPackage().questions.map((result) => ({ result, question: ballotQuestion(result.id) })).filter(({ question }) => question.stateCode === seat.stateCode).sort((left, right) => right.question.year - left.question.year)
      .map(({ result: { statewide }, question }) => { const share = round((100 * statewide[question.counted]) / (statewide.yes + statewide.no))!; return { question, share, statewideShare: share, votes: statewide.yes + statewide.no, quality: "measured" as const }; });
  }
  const own = districtOf(seat);
  return own === null ? [] : [...(answerIndex().get(`${seat.stateCode}|${own.chamber}|${own.district}`) ?? [])].sort((left, right) => right.question.year - left.question.year);
}
