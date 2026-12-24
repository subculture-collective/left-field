import { parseCsv } from "../state-legislative-roster";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { OKLAHOMA_PRIMARY, OKLAHOMA_SENATE_2024_PRIMARY, oklahomaWithdrawals } from "../state-primary/oklahoma";
import { leftOffBallot, legislativeNominees } from "./left-off-ballot";

/** Normal browser Export -> Race Level Results CSV. Unopposed candidates
 * do not appear on Oklahoma ballots. For 2026, and for the Senate seats
 * filled in 2024, the primary returns, the candidate list book and the list
 * of withdrawals say who the one nominee was (left-off-ballot.ts). */
export function parseOklahomaGeneral(bytes: Buffer): RawGeneralContest[] {
  const rows = parseCsv(bytes.toString("utf8")), header = rows.shift()!;
  const col = (name: string): number => { const i = header.indexOf(name); if(i < 0) throw new Error(`OK_GENERAL_COLUMN:${name}`); return i; };
  const description = col("race_description"), name = col("cand_name"), party = col("cand_party"), votes = col("cand_tot_votes");
  const channels = [col("cand_absmail_votes"), col("cand_early_votes"), col("cand_elecday_votes")];
  const races = new Map<string, {chamber: "upper" | "lower"; district: string; electionKind: "general" | "special_general"; candidates: {name: string; rawParty: string; votes: number}[]}>();
  for(const row of rows) {
    const m = row[description]!.match(/^FOR STATE (SENATOR|REPRESENTATIVE) DISTRICT (\d+)(?: (\(UNEXPIRED TERM\)))?$/); if(!m) continue;
    const count = Number(row[votes]); if(!Number.isSafeInteger(count) || count < 0 || channels.reduce((n,c)=>n + Number(row[c]),0) !== count) throw new Error("OK_GENERAL_VOTE_RECONCILIATION");
    const key = row[description]!, race = races.get(key) ?? {chamber:m[1] === "SENATOR" ? "upper" as const : "lower" as const,district:m[2]!,electionKind:m[3] ? "special_general" as const : "general" as const,candidates:[]};
    if(race.candidates.some(c=>c.name === row[name])) throw new Error("OK_GENERAL_DUPLICATE_CANDIDATE");
    race.candidates.push({name:row[name]!,rawParty:row[party]!,votes:count});races.set(key,race);
  }
  return [...races.values()];
}
const sources: StateGeneralSource[] = [
  {id:"ok-2026-general-state-results-csv",url:"https://results.okelections.gov/OKER/?elecDate=20261103#export-race-level-csv",path:"data/source/rapid/state-general/ok/2026-general-state-results.csv",cycleYear:2026,electionDate:"2026-11-03",note:"Official results browser export (site header \"Official Results\"), saved once through enrapi/GetExtract/CSV/20261103: 70 contests, 55 of 101 House seats and 15 Senate (14 of the 24 even-numbered seats plus the District 17 unexpired term); unopposed seats and seats settled in the primaries are omitted by the publisher."},
  ...[2024,2022].map(year=>({id:`ok-${year}-general-state-results-csv`,url:`https://results.okelections.gov/OKER/?elecDate=${year}${year===2024?"1105":"1108"}#export-race-level-csv`,path:`data/source/rapid/state-general/ok/${year}-general-state-results.csv`,cycleYear:year,electionDate:`${year}-11-${year===2024?"05":"08"}`,note:"Official results browser export; only races on the general ballot, unopposed seats omitted by the publisher."})),
];
const YEARS = [
  { general: sources[0]!, primary: OKLAHOMA_PRIMARY, withdrawals: "ok-2026-candidate-withdrawals-html" },
  { general: sources[1]!, primary: OKLAHOMA_SENATE_2024_PRIMARY, withdrawals: "ok-2024-candidate-withdrawals-pdf" },
];
function parse(bytes: Buffer, source: StateGeneralSource, readSource: (sourceId: string) => Buffer): RawGeneralContest[] {
  const year = YEARS.find(({ primary }) => primary.sources.some((own) => own.id === source.id));
  if (!year) return parseOklahomaGeneral(bytes);
  // A nominee may still withdraw before November; then the party has none.
  const withdrawn = new Set(oklahomaWithdrawals(readSource(year.withdrawals)).map((row) => row.name.toUpperCase()));
  const nominees = legislativeNominees(year.primary, readSource).filter((nominee) => !withdrawn.has(nominee.name.toUpperCase()));
  return leftOffBallot(nominees, parseOklahomaGeneral(readSource(year.general.id)), source, year.general.electionDate);
}
export const OKLAHOMA_GENERAL: StateGeneralAdapter = {stateCode:"OK",authority:"Oklahoma State Election Board, official general and primary results and candidate lists",sources:[...sources,...YEARS.flatMap(({primary})=>primary.sources)],expectedContests:{"ok-2026-general-state-results-csv":70,"ok-2024-general-state-results-csv":44,"ok-2022-general-state-results-csv":38,"ok-2026-primary-state-results-csv":18,"ok-2026-primary-runoff-state-results-csv":4,"ok-2026-candidate-list-book-pdf":34,"ok-2026-candidate-withdrawals-html":0,"ok-2024-primary-state-results-csv":7,"ok-2024-primary-runoff-state-results-csv":0,"ok-2024-candidate-list-book-pdf":6,"ok-2024-candidate-withdrawals-pdf":0},parse};
