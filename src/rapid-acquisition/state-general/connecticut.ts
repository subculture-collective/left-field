import { CONNECTICUT_LOOKUP } from "../candidate-contacts";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";

/**
 * Connecticut Secretary of the State, Election History database export
 * (electionhistory.ct.gov, event 582, 2024 November general), one file per
 * office: State Senator (office 48) and State Representative (office 49).
 * Both chambers serve two-year terms.
 *
 * Rows are one per candidate per party line per division per vote channel,
 * and every result appears twice: at "City/Town" level and at "Polling Place"
 * level. Only City/Town rows are read, because polling-place rows omit
 * centrally counted ballots. Connecticut uses fusion voting, so a candidate's
 * votes are summed across party lines and attributed to the Democratic or
 * Republican line when present. "Write In" party rows are write-ins;
 * "Total Votes Cast", "Total Ballots Cast" and the ballot-question rows
 * (blank office) are dropped. In House districts 48 and 101 the published
 * "Total Votes Cast" differs from the candidate sum by 31 and 1 votes; the
 * margin uses the candidate sum.
 *
 * 2026: the State Board of Canvassers completed the official canvass on
 * 2026-11-25, but the Election History database had not loaded the November
 * general by 2026-12-02 and the Statement of Vote is due in early 2027. The
 * 2026 returns are therefore the Secretary of the State's election management
 * system public reporting files (ctemspublic.tgstg.net, election 108), which
 * the site labels "Official Results" (`IO: "True"` in the report-status file;
 * the parser refuses the file otherwise). The site republishes the same data
 * under a new version folder every few minutes and drops old folders, so the
 * retained URLs name the version folder that was live at retention. The
 * state-votes file holds one vote total per office per candidate party line;
 * the lookup file names offices (type S is Senate, A is House), candidates
 * and parties. A cross-endorsed candidate has one candidate id per party
 * line under the same name, so lines are grouped by name within the office.
 * Party ids missing from the lookup's party list (minor parties) keep their
 * id as the label. For 2024 the same files (election 91) match the Election
 * History export in all 187 contests but House 48, where they carry the 31
 * votes noted above.
 */
const searchUrl = (office: number): string =>
  `https://electionhistory.ct.gov/api/download_search.csv?search=${encodeURIComponent(JSON.stringify({ global: { events: [582] }, ballotQuestions: { text: "", types: [], number: "", divisions: [] }, contests: { candidates: [], divisions: [], offices: [{ id: office }] }, specialElectionsOnly: false, voterStats: false, stages: [] }))}`;

const EMS_2026 = "https://ctemspublic.tgstg.net/ng-app/data/election/108/58186";
const EMS_LOOKUP_ID = "ct-2026-general-ems-lookup-json", EMS_STATUS_ID = "ct-2026-general-ems-report-status-json";

const SOURCES: readonly StateGeneralSource[] = [
  { id: "ct-2024-general-state-senator-csv", url: searchUrl(48), path: "data/source/rapid/state-general/ct/2024-general-state-senator.csv", cycleYear: 2024, electionDate: "2024-11-05", note: "36 Senate contests." },
  { id: "ct-2024-general-state-representative-csv", url: searchUrl(49), path: "data/source/rapid/state-general/ct/2024-general-state-representative.csv", cycleYear: 2024, electionDate: "2024-11-05", note: "151 House contests." },
  { id: "ct-2026-general-ems-state-votes-json", url: `${EMS_2026}/stateVotes_Electiondata.json`, path: "data/source/rapid/state-general/ct/2026-general-ems-state-votes.json", cycleYear: 2026, electionDate: "2026-11-03", note: "36 Senate and 151 House contests; official results after the 2026-11-25 canvass, from the Secretary of the State's public reporting site." },
  { id: EMS_LOOKUP_ID, withoutAddresses: CONNECTICUT_LOOKUP.blank, url: `${EMS_2026}/Lookupdata.json`, path: "data/source/rapid/state-general/ct/2026-general-ems-lookup.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Companion: office, candidate and party names for the state-votes file; reports no contests." },
  { id: EMS_STATUS_ID, url: `${EMS_2026}/reports_Electiondata.json`, path: "data/source/rapid/state-general/ct/2026-general-ems-report-status.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Companion: the site's official-results flag for the state-votes file; reports no contests." },
];

const ACCOUNTING_ROWS = new Set(["Total Votes Cast", "Total Ballots Cast", "Yes", "No"]);
const fail = (code: string): never => { throw new Error(`CONNECTICUT_GENERAL_${code}`); };
const integer = (value: string): number => value === "" ? 0 : /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);

type Candidate = { name: string; lines: Map<string, number> };

/** Sums a candidate's party lines; the Democratic or Republican line, when present, sets the party. */
function candidatesOf(candidates: Iterable<Candidate>): RawGeneralContest["candidates"] {
  return [...candidates].map((candidate) => {
    const lines = [...candidate.lines.entries()].sort((left, right) => right[1] - left[1]);
    const votes = lines.reduce((sum, [, count]) => sum + count, 0);
    const writeIn = candidate.lines.has("Write In") && lines.every(([line]) => line === "Write In");
    const major = ["Democratic", "Republican"].filter((party) => candidate.lines.has(party)).sort((left, right) => (candidate.lines.get(right) ?? 0) - (candidate.lines.get(left) ?? 0));
    const rawParty = writeIn ? "" : major.length === 2 ? `${major[0]} (also ${major[1]} line)` : major[0] ?? lines[0]![0];
    return { name: candidate.name, rawParty, ...(major.length > 0 ? { party: major[0] as "Democratic" | "Republican" } : {}), votes, writeIn };
  });
}

function parse(bytes: Buffer): RawGeneralContest[] {
  const table = parseCsv(bytes.toString("utf8").replace(/^﻿/, ""));
  const header = table[0] ?? fail("EMPTY");
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const officeCol = column("office_name"), districtCol = column("district_name"), divisionCol = column("division_type"), candidateIdCol = column("candidate_id"), nameCol = column("candidate_name"), partyCol = column("candidate_party_name"), votesCol = column("votes"), seatsCol = column("number_seats"), typeCol = column("election_type");
  const contests = new Map<string, { chamber: "upper" | "lower"; district: string; seats: number; candidates: Map<string, Candidate> }>();
  for (const row of table.slice(1)) {
    const office = row[officeCol]!;
    if (office === "") continue;
    if (row[typeCol] !== "General") fail(`ELECTION_TYPE:${row[typeCol]}`);
    if (row[divisionCol] !== "City/Town") continue;
    const name = row[nameCol]!;
    if (ACCOUNTING_ROWS.has(name)) continue;
    const chamber = office === "State Senator" ? "upper" as const : office === "State Representative" ? "lower" as const : fail(`OFFICE_UNKNOWN:${office}`);
    const district = row[districtCol]!;
    const key = `${chamber}|${district}`;
    const entry = contests.get(key) ?? { chamber, district, seats: integer(row[seatsCol]!), candidates: new Map<string, Candidate>() };
    const candidate = entry.candidates.get(row[candidateIdCol]!) ?? { name, lines: new Map<string, number>() };
    const line = row[partyCol]!.trim();
    candidate.lines.set(line, (candidate.lines.get(line) ?? 0) + integer(row[votesCol]!));
    entry.candidates.set(row[candidateIdCol]!, candidate);
    contests.set(key, entry);
  }
  return [...contests.values()].map((entry) => ({ chamber: entry.chamber, district: entry.district, seats: entry.seats, candidates: candidatesOf(entry.candidates.values()) }));
}

type EmsLookup = { election: { DT: string }; officeList: Record<string, { NM: string; OT: string; D: string }>[]; partyIds: Record<string, { NM: string }>; candidateIds: Record<string, { NM: string; P: string }> };

function parseEms(bytes: Buffer, source: StateGeneralSource, readSource: (sourceId: string) => Buffer): RawGeneralContest[] {
  const json = (buffer: Buffer): unknown => JSON.parse(buffer.toString("utf8"));
  if ((json(readSource(EMS_STATUS_ID)) as { IO?: string }).IO !== "True") fail("EMS_NOT_OFFICIAL");
  const lookup = json(readSource(EMS_LOOKUP_ID)) as EmsLookup, votes = json(bytes) as Record<string, Record<string, { V: string }>[]>;
  const [month, day, year] = lookup.election.DT.split("/");
  if (`${year}-${month}-${day}` !== source.electionDate) fail(`EMS_ELECTION_DATE:${lookup.election.DT}`);
  return lookup.officeList.flatMap((item) => Object.entries(item)).flatMap(([officeId, office]) => {
    const chamber = office.OT === "S" ? "upper" as const : office.OT === "A" ? "lower" as const : undefined;
    if (!chamber) return [];
    if (!/^State (Senator|Representative) \d+$/.test(office.NM) || !/^\d+$/.test(office.D)) fail(`EMS_OFFICE:${office.NM}`);
    const candidates = new Map<string, Candidate>();
    for (const [candidateId, result] of (votes[officeId] ?? fail(`EMS_OFFICE_WITHOUT_VOTES:${office.NM}`)).flatMap((line) => Object.entries(line))) {
      const listed = lookup.candidateIds[candidateId] ?? fail(`EMS_CANDIDATE_UNKNOWN:${candidateId}`);
      const candidate = candidates.get(listed.NM) ?? { name: listed.NM, lines: new Map<string, number>() };
      const line = lookup.partyIds[listed.P]?.NM.replace(/ Party$/, "").trim() ?? `Party ${listed.P}`;
      candidate.lines.set(line, (candidate.lines.get(line) ?? 0) + integer(result.V));
      candidates.set(listed.NM, candidate);
    }
    return [{ chamber, district: office.D, seats: 1, candidates: candidatesOf(candidates.values()) }];
  });
}

export const CONNECTICUT_GENERAL: StateGeneralAdapter = {
  stateCode: "CT",
  authority: "Connecticut Secretary of the State, Election History database",
  sources: SOURCES,
  expectedContests: { "ct-2024-general-state-senator-csv": 36, "ct-2024-general-state-representative-csv": 151, "ct-2026-general-ems-state-votes-json": 187, [EMS_LOOKUP_ID]: 0, [EMS_STATUS_ID]: 0 },
  parse: (bytes, source, readSource) => source.id === EMS_LOOKUP_ID || source.id === EMS_STATUS_ID ? [] : source.path.endsWith(".json") ? parseEms(bytes, source, readSource) : parse(bytes),
};
