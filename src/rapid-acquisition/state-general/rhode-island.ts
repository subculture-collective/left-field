import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Rhode Island Board of Elections results JSON, one file per office
 * (ri.gov, 2024 general election, last updated 2024-11-22). Contests read
 * "Senator in General Assembly District 1" and "Representative in General
 * Assembly District 1"; candidate names carry a party prefix ("DEM Jacob
 * Bissaillon") that duplicates party_code and is removed. Every contest has
 * a "Write-in" row. Both chambers serve two-year terms.
 *
 * For 2026 the Board of Elections moved results to its statewide results
 * site (electionresults.ri.gov, election "2026StatewideGeneralElection");
 * ri.gov has no 2026 pages. The ballot-items API returns every contest with
 * its statewide totals in one JSON document. The election record reads
 * `isOfficialResults: true` (as of 2026-11-25), and the Board's precinct
 * summary report posted 2026-12-01 is headed "OFFICIAL RESULTS". Contest
 * titles are unchanged; candidate names carry a party suffix ("Jacob
 * Bissaillon (DEM)") that duplicates the party record's abbreviation and is
 * removed. Every contest has one "Write-in" option flagged isWriteIn.
 */
const SOURCES: readonly (StateGeneralSource & { chamber?: "upper" | "lower" })[] = [
  { id: "ri-2024-general-senator-json", url: "https://rigov.s3.amazonaws.com/election/results/2024/general_election/ga_senator.json", path: "data/source/rapid/state-general/ri/2024-general-senator.json", cycleYear: 2024, electionDate: "2024-11-05", note: "38 Senate contests.", chamber: "upper" },
  { id: "ri-2024-general-representative-json", url: "https://rigov.s3.amazonaws.com/election/results/2024/general_election/ga_representative.json", path: "data/source/rapid/state-general/ri/2024-general-representative.json", cycleYear: 2024, electionDate: "2024-11-05", note: "75 House contests.", chamber: "lower" },
  { id: "ri-2026-general-ballot-items-json", url: "https://electionresults.ri.gov/results/public/api/elections/rhodeisland/2026StatewideGeneralElection/ballot-items", path: "data/source/rapid/state-general/ri/2026-general-ballot-items.json", cycleYear: 2026, electionDate: "2026-11-03", note: "38 Senate contests and 75 House contests from the Board of Elections results API; the election is marked official and the Board's precinct summary report of 2026-12-01 is headed OFFICIAL RESULTS." },
];

type Document = { contests: { name: string; candidates: { name: string; party_code: string; votes: string | number }[] }[] };
const fail = (code: string): never => { throw new Error(`RHODE_ISLAND_GENERAL_${code}`); };
const integer = (value: string | number): number => /^\d+$/.test(String(value).trim()) ? Number(String(value).trim()) : fail(`INTEGER_INVALID:${value}`);

const CONTEST = /^(Senator|Representative) in General Assembly District (\d+)$/;
type Text = { languageId: string; text: string }[];
type BallotItem = { name: Text; voteTotal: number; summaryResults: { ballotOptions: { name: Text; voteCount: number; party: { abbreviation: string } | null; isWriteIn: boolean; isQualifiedWriteIn: boolean }[] } };
const english = (names: Text): string => (names.find((name) => name.languageId === "en") ?? names[0] ?? fail("NAME_MISSING")).text.replace(/\s+/g, " ").trim();

function parseBallotItems(bytes: Buffer): RawGeneralContest[] {
  const document = JSON.parse(bytes.toString("utf8")) as { data: BallotItem[]; totalRecordCount: number };
  if (document.data.length !== document.totalRecordCount) fail("PAGINATION_INCOMPLETE");
  return document.data.flatMap((item): RawGeneralContest[] => {
    const contest = english(item.name);
    const match = contest.match(CONTEST);
    if (!match) return /General Assembly/.test(contest) ? fail(`CONTEST_UNRECOGNIZED:${contest}`) : [];
    const candidates = item.summaryResults.ballotOptions.map((option) => {
      const writeIn = option.isWriteIn || option.isQualifiedWriteIn;
      const label = english(option.name);
      if (writeIn) return { name: label, rawParty: "", votes: option.voteCount, writeIn };
      const party = option.party?.abbreviation.trim() || fail(`PARTY_MISSING:${contest}:${label}`);
      if (!label.endsWith(` (${party})`)) fail(`PARTY_SUFFIX_MISMATCH:${contest}:${label}`);
      return { name: label.slice(0, -` (${party})`.length), rawParty: party === "NON" ? "" : party, votes: option.voteCount, writeIn };
    });
    if (candidates.reduce((sum, candidate) => sum + candidate.votes, 0) !== item.voteTotal) fail(`TOTAL_MISMATCH:${contest}`);
    return [{ chamber: match[1] === "Senator" ? "upper" : "lower", district: match[2]!, candidates }];
  });
}

function parse(bytes: Buffer, source: StateGeneralSource): RawGeneralContest[] {
  const spec = SOURCES.find((candidate) => candidate.id === source.id) ?? fail(`SOURCE_UNKNOWN:${source.id}`);
  if (!spec.chamber) return parseBallotItems(bytes);
  const document = JSON.parse(bytes.toString("utf8")) as Document;
  return document.contests.map((contest) => {
    const match = contest.name.match(CONTEST);
    if (!match || (match[1] === "Senator") !== (spec.chamber === "upper")) fail(`CONTEST_UNRECOGNIZED:${contest.name}`);
    return {
      chamber: spec.chamber!, district: match![2]!,
      candidates: contest.candidates.map((candidate) => {
        const writeIn = /^write-?in$/i.test(candidate.name.trim());
        const party = candidate.party_code.trim();
        const name = candidate.name.trim().replace(new RegExp(`^${party}\\s+`), "");
        return { name, rawParty: writeIn || party === "NON" ? "" : party, votes: integer(candidate.votes), writeIn };
      }),
    };
  });
}

export const RHODE_ISLAND_GENERAL: StateGeneralAdapter = {
  stateCode: "RI",
  authority: "Rhode Island Board of Elections, 2024 general election results and 2026 general election results API",
  sources: SOURCES.map(({ id, url, path, cycleYear, electionDate, note }) => ({ id, url, path, cycleYear, electionDate, note })),
  expectedContests: { "ri-2024-general-senator-json": 38, "ri-2024-general-representative-json": 75, "ri-2026-general-ballot-items-json": 113 },
  parse,
};
