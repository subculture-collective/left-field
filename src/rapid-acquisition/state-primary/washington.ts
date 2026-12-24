import { readWorkbookSheet } from "../intake/workbook";
import { washingtonPreference } from "../state-general/washington";
import type { StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Washington Secretary of State, certified results of the August 4, 2026
 * primary: the "All Results Excel" report of the state results site
 * (results.votewa.gov), whose "Summary Results" sheet has one statewide-total
 * row per candidate. The site marks the election as official results; the
 * older results.vote.wa.gov CSV exports are not published for 2026.
 *
 * Washington's top-two primary puts every candidate on one ballot, so contests
 * carry no party; each candidate carries the preference the ballot prints. Each legislative district elects a State Senator and two
 * State Representatives, Pos. 1 and Pos. 2, as separate contests; the ledger
 * matches a holder to a position by name. "Write-In" rows are write-ins; the
 * "Ballots Cast", "Over Votes" and "Under Votes" rows are not candidates. The
 * report marks no one as advancing. No U.S. Senate or governor seat was on the
 * 2026 ballot.
 *
 * The August 6, 2024 primary is read from the CSV export of the older results
 * site (results.vote.wa.gov), whose legislative file has one statewide-total
 * row per candidate with the percentage of the contest's votes. Only the 25
 * State Senate contests are read: the House seats were filled again in 2026.
 * The file prints no contest total, so each printed percentage must match the
 * candidate's share of the votes summed from the rows.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "wa-2026-primary-all-results-xlsx", url: "https://results.votewa.gov/cdn/results/01000000-f977-1a83-1ed4-08ddd69e9e69/All%20Results_4683b446-288e-4580-9432-178f87de4afa.xlsx", path: "data/source/rapid/state-primary/wa/2026-primary-all-results.xlsx", cycleYear: 2026, electionDate: "2026-08-04", note: "Official results (the site gives August 18, 2026 as the certification date; last published October 29), All Results Excel report: 10 House, 98 House-position and 24 Senate contests." },
];

const fail = (code: string): never => { throw new Error(`WASHINGTON_PRIMARY_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);
/** The preference a candidate states ("Democratic", "No Party Preference"); a write-in line states none. */
const partyOf = (printed: string, writeIn: boolean): { party?: string } => { const party = writeIn ? "" : washingtonPreference(printed); return party === "" ? {} : { party }; };
const NOT_CANDIDATES = new Set(["Ballots Cast", "Over Votes", "Under Votes"]);

const officeOf = (contest: string): Pick<RawPrimaryContest, "office" | "district" | "position"> | null => {
  const house = contest.match(/^U\.S\. Representative - Congressional District (\d+)$/);
  if (house) return { office: "us_house", district: house[1]! };
  const legislative = contest.match(/^State (Senator|Representative Pos\. ([12])) - Legislative District (\d+)$/);
  if (!legislative) return null;
  return legislative[2] ? { office: "state_lower", district: legislative[3]!, position: legislative[2] } : { office: "state_upper", district: legislative[3]! };
};

function parse(bytes: Buffer): RawPrimaryContest[] {
  const sheet = readWorkbookSheet(bytes, "Summary Results");
  if (["Office Name", "Contest ID", "Ballot Name", "Choice ID", "Party", "Total"].some((label, index) => sheet.at(index + 1, 1) !== label)) fail("HEADER");
  const contests = new Map<string, { base: Pick<RawPrimaryContest, "office" | "district" | "position">; candidates: { name: string; votes: number; writeIn: boolean; party?: string }[] }>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const contest = sheet.at(1, row).replace(/\s+/g, " ").trim();
    if (contest === "") continue;
    const base = officeOf(contest);
    if (!base) continue;
    const name = sheet.at(3, row);
    if (NOT_CANDIDATES.has(name)) continue;
    const entry = contests.get(contest) ?? { base, candidates: [] };
    const writeIn = /^write-?in$/i.test(name);
    entry.candidates.push({ name, votes: integer(sheet.at(6, row)), writeIn, ...partyOf(sheet.at(5, row), writeIn) });
    contests.set(contest, entry);
  }
  return [...contests.values()].map(({ base, candidates }) => ({ ...base, rawParty: null, candidates }));
}

function parseSenateCsv(bytes: Buffer): RawPrimaryContest[] {
  const table = parseCsv(bytes.toString("utf8").replace(/^\uFEFF/, ""));
  const header = table[0] ?? fail("EMPTY");
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const raceCol = column("Race"), nameCol = column("Candidate"), partyCol = column("Party"), votesCol = column("Votes"), percentCol = column("PercentageOfTotalVotes");
  const contests = new Map<string, { district: string; candidates: { name: string; votes: number; writeIn: boolean; percent: number; party?: string }[] }>();
  for (const row of table.slice(1)) {
    const race = row[raceCol]!.replace(/\s+/g, " ").trim();
    const match = race.match(/^legislative district (\d+) - state (senator|representative pos\. [12])$/i);
    if (!match) fail(`RACE_UNRECOGNIZED:${race}`);
    if (match![2]!.toLowerCase() !== "senator") continue;
    const entry = contests.get(match![1]!) ?? { district: match![1]!, candidates: [] };
    const name = row[nameCol]!.trim(), writeIn = /^write-?in$/i.test(name);
    entry.candidates.push({ name, votes: integer(row[votesCol]!), writeIn, percent: Number(row[percentCol]), ...partyOf(row[partyCol]!.replace("&amp;", "&"), writeIn) });
    contests.set(match![1]!, entry);
  }
  return [...contests.values()].map(({ district, candidates }) => {
    const total = candidates.reduce((sum, candidate) => sum + candidate.votes, 0);
    for (const candidate of candidates) if (!(Math.abs((candidate.votes / total) * 100 - candidate.percent) <= 0.01)) fail(`PERCENT_MISMATCH:${district}:${candidate.name}`);
    return { office: "state_upper" as const, district, rawParty: null, candidates: candidates.map(({ name, votes, writeIn, party }) => ({ name, votes, ...(writeIn ? { writeIn } : {}), ...(party ? { party } : {}) })) };
  });
}

export const WASHINGTON_PRIMARY: StatePrimaryAdapter = {
  stateCode: "WA",
  authority: "Washington Secretary of State, certified primary results",
  system: "top_two",
  sources: SOURCES,
  expectedContests: { "wa-2026-primary-all-results-xlsx": 132 },
  parse: (bytes) => parse(bytes),
};

/** Read into `state-primary-results-2023-2025-v1`, never into the 2026 package. */
export const WASHINGTON_SENATE_2024_PRIMARY: StatePrimaryAdapter = {
  stateCode: "WA",
  authority: "Washington Secretary of State, primary results export",
  system: "top_two",
  sources: [
    { id: "wa-2024-primary-legislative-csv", url: "https://results.vote.wa.gov/results/20240806/export/20240806_Legislative.csv", path: "data/source/rapid/state-primary/wa/2024-primary-legislative.csv", cycleYear: 2024, electionDate: "2024-08-06", note: "Legislative results export of the August 6, 2024 primary; the 25 State Senate contests are read." },
  ],
  expectedContests: { "wa-2024-primary-legislative-csv": 25 },
  parse: (bytes) => parseSenateCsv(bytes),
};
