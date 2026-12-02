import { readWorkbookSheet } from "../intake/workbook";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Arkansas Secretary of State, 2024 general election precinct-level results
 * workbook (one row per candidate per precinct). Contests read "State
 * Representative District 61" and "State Senate District 08"; party codes
 * appear as both DEM/REP and D/R. All 100 House districts and 18 of the 35
 * Senate districts were on the 2024 ballot. The 2022 Senate results exist
 * only through the vendor's results API, whose party codes are numeric with
 * no published key, so senators elected in 2022 stay unscored.
 *
 * 2026: the Secretary of State published no workbook and moved to a new election night reporting site
 * (arkansas.tally-enr.com, the Secretary of State's listed source for 2012-2026 results; its own downloads are
 * suspended during the vendor change). The November 3, 2026 general is read from three JSON responses of that
 * site's results API: the contest results (statewide and county totals per candidate), the contest list (contest
 * and candidate names, write-in flags) and the election info (the party table the candidates' party ids refer
 * to). All three must be flagged official by the publisher, and county totals must sum to the statewide total.
 * Contest names vary by county clerk ("State Representative District 01", "State Representative, District 7",
 * "STATE REPRESENTATIVE DIST 84"). Names drop the ballot's party prefix ("REP Mark A. Nichols", "R REP LES
 * WARREN"), which must agree with the party id, and any office title ("Senator Tyler Dees"). All 100 House
 * districts and the 17 Senate districts last elected in 2022 were on the ballot, with two specials for unexpired
 * terms: House 8 (named so by the publisher) and Senate 1 (a seat filled in 2024, special primary August 18,
 * 2026; the publisher's contest name does not mark it).
 */
const API = "https://enr-results-api.totalresults.com";
const GENERAL_2026 = "11b07106-031e-4d7c-911a-d01fb473d6dd";
const RESULTS_2026 = "ar-2026-general-contest-results-json", LIST_2026 = "ar-2026-general-contest-list-json", INFO_2026 = "ar-2026-general-election-info-json";
const SOURCES: readonly StateGeneralSource[] = [
  { id: "ar-2024-general-precinct-results-workbook", url: "https://www.sos.arkansas.gov/uploads/elections/2024_General_Election_and_Nonpartisan_Judicial_Runoff_Election_Precinct_Level_Results.xlsx", path: "data/source/rapid/state-general/ar/2024-general-precinct-results.xlsx", cycleYear: 2024, electionDate: "2024-11-05", note: "100 House and 18 Senate contests." },
  { id: RESULTS_2026, url: `${API}/Contest/GetContestResults?cId=arkansas&electionID=${GENERAL_2026}`, path: "data/source/rapid/state-general/ar/2026-general-contest-results.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Vote totals, flagged official by the publisher: 100 House and 17 Senate contests, plus the special general for Senate 1 (unexpired term). The same-day special for House 8's unexpired term is left out: its full-term contest is read." },
  { id: LIST_2026, url: `${API}/Contest/GetContestSearchList?cId=arkansas&electionID=${GENERAL_2026}`, path: "data/source/rapid/state-general/ar/2026-general-contest-list.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Same election: contest and candidate names for the results' ids." },
  { id: INFO_2026, url: `${API}/Election/GetElectionInfo?cId=arkansas&electionID=${GENERAL_2026}`, path: "data/source/rapid/state-general/ar/2026-general-election-info.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Same election: election info with the party table for the candidates' party ids." },
];

const fail = (code: string): never => { throw new Error(`ARKANSAS_GENERAL_${code}`); };
const integer = (value: string): number => { const trimmed = value.trim(); return trimmed === "" ? 0 : /^\d+$/.test(trimmed) ? Number(trimmed) : fail(`INTEGER_INVALID:${value}`); };

function parse(bytes: Buffer): RawGeneralContest[] {
  const sheet = readWorkbookSheet(bytes, "Sheet1");
  const header = Array.from({ length: sheet.maxColumn }, (_value, index) => sheet.at(index + 1, 1));
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index + 1 : fail(`COLUMN_MISSING:${name}`); };
  const contestCol = column("contest"), choiceCol = column("choice"), partyCol = column("party"), votesCol = column("total votes");
  const contests = new Map<string, { chamber: "upper" | "lower"; district: string; candidates: Map<string, { name: string; rawParty: string; votes: number; writeIn: boolean }> }>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const contest = sheet.at(contestCol, row).replace(/\s+/g, " ").trim();
    const match = contest.match(/^State (Representative|Senate) District (\d+)$/);
    if (!match) continue;
    const entry = contests.get(contest) ?? { chamber: match[1] === "Senate" ? "upper" as const : "lower" as const, district: String(Number(match[2])), candidates: new Map() };
    const name = sheet.at(choiceCol, row).replace(/\s+/g, " ").trim(), writeIn = /^write-?ins?$/i.test(name);
    const candidate = entry.candidates.get(name) ?? { name, rawParty: writeIn ? "" : sheet.at(partyCol, row).trim(), votes: 0, writeIn };
    candidate.votes += integer(sheet.at(votesCol, row));
    entry.candidates.set(name, candidate);
    contests.set(contest, entry);
  }
  return [...contests.values()].map((entry) => ({ chamber: entry.chamber, district: entry.district, candidates: [...entry.candidates.values()] }));
}

type Envelope<T> = { electionID: string; isOfficial: boolean; response: T };
type Choice = { choiceID: string; totalVotes: number; partyID: string };
type ResultContest = { choices: Choice[]; writeInChoices?: Choice[]; locations?: Record<string, { choices: Choice[]; writeinChoices?: Choice[] }> };
type ListContest = { contestName: string; contestTypeCode: string; voteFor: number; choices: Record<string, { name: string; partyID: string; isWriteIn: boolean }> };
const CONTEST_2026 = /^State (Senate|Representative),? (?:District|Dist\.?) (\d+)( Special Election \(Unexpired Term\))?$/i;
const BALLOT_PREFIX = /^(?:(REP|DEM|LIB|IND|GRN)|([RDLI]) (?:REP|SEN)) /;
const PREFIX_PARTY: Readonly<Record<string, string>> = { REP: "Republican", R: "Republican", DEM: "Democratic", D: "Democratic", LIB: "Libertarian", L: "Libertarian", IND: "Independent", I: "Independent", GRN: "Green" };
const TITLE = /^(?:State Representative|State Rep\.?|Rep\.|Representative|State Senator|Senator) /i;
/** Senate seats on the 2026 ballot for an unexpired term that the publisher's contest name does not mark. */
const SPECIAL_SENATE_2026: ReadonlySet<string> = new Set(["1"]);

function parse2026(bytes: Buffer, readSource: (sourceId: string) => Buffer): RawGeneralContest[] {
  const results = JSON.parse(bytes.toString("utf8")) as Envelope<{ contests: Record<string, ResultContest> }>;
  const list = JSON.parse(readSource(LIST_2026).toString("utf8")) as Envelope<{ contests: Record<string, ListContest> }>;
  const info = JSON.parse(readSource(INFO_2026).toString("utf8")) as Envelope<{ id: string; date: string; parties: Record<string, { partyName: string }> }>;
  if (results.electionID !== GENERAL_2026 || list.electionID !== GENERAL_2026 || info.response.id !== GENERAL_2026 || !info.response.date.startsWith("2026-11-03")) fail("ELECTION:2026");
  if (!results.isOfficial || !list.isOfficial || !info.isOfficial) fail("NOT_OFFICIAL:2026");
  const contests = Object.entries(list.response.contests).flatMap(([contestId, contest]): RawGeneralContest[] => {
    const title = contest.contestName.replace(/\s+/g, " ").trim(), match = title.match(CONTEST_2026);
    if (!match) return /^State (Senate|Representative)$/.test(contest.contestTypeCode) ? fail(`CONTEST_NAME:${title}`) : [];
    if (contest.voteFor !== 1) fail(`VOTE_FOR:${title}`);
    const chamber = /^Senate$/i.test(match[1]!) ? "upper" as const : "lower" as const, district = String(Number(match[2]));
    const result = results.response.contests[contestId] ?? fail(`RESULTS_MISSING:${title}`);
    const counties = new Map<string, number>();
    for (const location of Object.values(result.locations ?? {})) for (const choice of [...location.choices, ...(location.writeinChoices ?? [])]) counties.set(choice.choiceID, (counties.get(choice.choiceID) ?? 0) + choice.totalVotes);
    const candidates = [...result.choices, ...(result.writeInChoices ?? [])].map((choice) => {
      const named = contest.choices[choice.choiceID] ?? fail(`CHOICE:${title}:${choice.choiceID}`);
      if (!Number.isSafeInteger(choice.totalVotes) || choice.totalVotes < 0) fail(`VOTES:${title}:${named.name}`);
      if (counties.size > 0 && counties.get(choice.choiceID) !== choice.totalVotes) fail(`COUNTY_RECONCILIATION:${title}:${named.name}`);
      const rawParty = info.response.parties[named.partyID]?.partyName ?? fail(`PARTY:${title}:${named.name}`);
      const ballotName = named.name.replace(/\s+/g, " ").trim(), prefix = ballotName.match(BALLOT_PREFIX);
      if (prefix && PREFIX_PARTY[(prefix[1] ?? prefix[2])!] !== rawParty) fail(`PARTY_PREFIX:${title}:${named.name}`);
      return { name: ballotName.replace(BALLOT_PREFIX, "").replace(TITLE, ""), rawParty: named.isWriteIn ? "" : rawParty, votes: choice.totalVotes, ...(named.isWriteIn ? { writeIn: true } : {}) };
    });
    if (candidates.length !== Object.keys(contest.choices).length) fail(`CHOICE_COUNT:${title}`);
    const special = match[3] !== undefined || (chamber === "upper" && SPECIAL_SENATE_2026.has(district));
    return [{ chamber, district, ...(special ? { electionKind: "special_general" as const } : {}), candidates }];
  });
  // House 8 elected its next full term and, on the same ballot, the weeks left of the unexpired one. The full-term
  // contest is the seat's general; the same-day special would share its district and date, so it is left out.
  return contests.filter((contest) => contest.electionKind !== "special_general" || !contests.some((other) => other !== contest && other.chamber === contest.chamber && other.district === contest.district));
}

export const ARKANSAS_GENERAL: StateGeneralAdapter = {
  stateCode: "AR",
  authority: "Arkansas Secretary of State, 2024 general election precinct results and 2026 general election results (election night reporting site)",
  sources: SOURCES,
  expectedContests: { "ar-2024-general-precinct-results-workbook": 118, [RESULTS_2026]: 118, [LIST_2026]: 0, [INFO_2026]: 0 },
  parse: (bytes, source, readSource) => source.id === RESULTS_2026 ? parse2026(bytes, readSource) : source.id === LIST_2026 || source.id === INFO_2026 ? [] : parse(bytes),
};
