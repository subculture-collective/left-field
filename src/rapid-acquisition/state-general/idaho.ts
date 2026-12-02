import { readWorkbookSheet } from "../intake/workbook";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Idaho Secretary of State, 2024 general election raw race results by
 * precinct (sheet raw_races). Legislative rows have RaceType "Legislative".
 * Each district elects a State Senator and two House members in separate
 * seats, "State Representative District 1 Seat A" and "Seat B"; the Open
 * States roster labels those seats "1A" and "1B", so the seat letter joins
 * the district label. Both chambers serve two-year terms. Named write-ins
 * read "Name (Write-In)"; "Overvotes" and "Undervotes" rows are dropped.
 *
 * For 2026 the Secretary of State moved results to the statewide results site
 * (results.voteidaho.gov, election "nov2026"), and no raw_races workbook was
 * posted. The ballot-items API returns every contest with its statewide
 * totals in one JSON document; the election record reads
 * `isOfficialResults: true` (as of 2026-11-23), and the State Board of
 * Canvassers certified the election on 2026-11-24. Contest titles match the
 * 2024 workbook's. Each candidate carries a party record; the legislative
 * items list no write-in lines.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "id-2024-general-raw-races-workbook", url: "https://archive.sos.idaho.gov/elections/data/results/2024/raw_races_general.xlsx", path: "data/source/rapid/state-general/id/2024-general-raw-races.xlsx", cycleYear: 2024, electionDate: "2024-11-05", note: "70 House seat contests and 35 Senate contests." },
  { id: "id-2026-general-ballot-items-json", url: "https://results.voteidaho.gov/results/public/api/elections/id/nov2026/ballot-items", path: "data/source/rapid/state-general/id/2026-general-ballot-items.json", cycleYear: 2026, electionDate: "2026-11-03", note: "70 House seat contests and 35 Senate contests from the Secretary of State's results API; the election is marked official and was certified by the State Board of Canvassers on 2026-11-24." },
];

const fail = (code: string): never => { throw new Error(`IDAHO_GENERAL_${code}`); };
const integer = (value: string): number => { const trimmed = value.trim(); return trimmed === "" ? 0 : /^\d+$/.test(trimmed) ? Number(trimmed) : fail(`INTEGER_INVALID:${value}`); };

const RACE = /^State (Senator|Representative) District (\d+)(?: Seat ([AB]))?$/;
type Text = { languageId: string; text: string }[];
type BallotItem = { name: Text; voteTotal: number; summaryResults: { ballotOptions: { name: Text; voteCount: number; party: { name: Text } | null; isWriteIn: boolean; isQualifiedWriteIn: boolean }[] } };
const english = (names: Text): string => (names.find((name) => name.languageId === "en") ?? names[0] ?? fail("NAME_MISSING")).text.replace(/\s+/g, " ").trim();

function parseBallotItems(bytes: Buffer): RawGeneralContest[] {
  const document = JSON.parse(bytes.toString("utf8")) as { data: BallotItem[]; totalRecordCount: number };
  if (document.data.length !== document.totalRecordCount) fail("PAGINATION_INCOMPLETE");
  return document.data.flatMap((item): RawGeneralContest[] => {
    const race = english(item.name);
    const match = race.match(RACE);
    if (!match) return /^State (Senator|Representative)\b/.test(race) ? fail(`RACE_UNRECOGNIZED:${race}`) : [];
    const chamber = match[1] === "Senator" ? "upper" as const : "lower" as const;
    if (chamber === "lower" && !match[3]) fail(`SEAT_MISSING:${race}`);
    const candidates = item.summaryResults.ballotOptions.map((option) => {
      const writeIn = option.isWriteIn || option.isQualifiedWriteIn;
      if (!writeIn && !option.party) fail(`PARTY_MISSING:${race}:${english(option.name)}`);
      return { name: english(option.name), rawParty: writeIn || !option.party ? "" : english(option.party.name), votes: option.voteCount, writeIn };
    });
    if (candidates.reduce((sum, candidate) => sum + candidate.votes, 0) !== item.voteTotal) fail(`TOTAL_MISMATCH:${race}`);
    return [{ chamber, district: `${match[2]}${chamber === "lower" ? match[3] : ""}`, candidates }];
  });
}

function parse(bytes: Buffer): RawGeneralContest[] {
  const sheet = readWorkbookSheet(bytes, "raw_races");
  const header = Array.from({ length: sheet.maxColumn }, (_value, index) => sheet.at(index + 1, 1));
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index + 1 : fail(`COLUMN_MISSING:${name}`); };
  const typeCol = column("RaceType"), raceCol = column("Race"), partyCol = column("Party"), nameCol = column("Candidate"), votesCol = column("Votes");
  const contests = new Map<string, { chamber: "upper" | "lower"; district: string; candidates: Map<string, { name: string; rawParty: string; votes: number; writeIn: boolean }> }>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    if (sheet.at(typeCol, row) !== "Legislative") continue;
    const race = sheet.at(raceCol, row).replace(/\s+/g, " ").trim();
    const match = race.match(RACE);
    if (!match) fail(`RACE_UNRECOGNIZED:${race}`);
    const raw = sheet.at(nameCol, row).replace(/\s+/g, " ").trim();
    if (raw === "Overvotes" || raw === "Undervotes") continue;
    const chamber = match![1] === "Senator" ? "upper" as const : "lower" as const;
    if (chamber === "lower" && !match![3]) fail(`SEAT_MISSING:${race}`);
    const entry = contests.get(race) ?? { chamber, district: `${match![2]}${chamber === "lower" ? match![3] : ""}`, candidates: new Map() };
    const writeIn = /\(Write-In\)$/i.test(raw);
    const candidate = entry.candidates.get(raw) ?? { name: raw.replace(/\s*\(Write-In\)$/i, ""), rawParty: writeIn ? "" : sheet.at(partyCol, row), votes: 0, writeIn };
    candidate.votes += integer(sheet.at(votesCol, row));
    entry.candidates.set(raw, candidate);
    contests.set(race, entry);
  }
  return [...contests.values()].map((entry) => ({ chamber: entry.chamber, district: entry.district, candidates: [...entry.candidates.values()] }));
}

export const IDAHO_GENERAL: StateGeneralAdapter = {
  stateCode: "ID",
  authority: "Idaho Secretary of State, 2024 general election raw results and 2026 general election results API",
  sources: SOURCES,
  expectedContests: { "id-2024-general-raw-races-workbook": 105, "id-2026-general-ballot-items-json": 105 },
  parse: (bytes, source) => source.path.endsWith(".json") ? parseBallotItems(bytes) : parse(bytes),
};
