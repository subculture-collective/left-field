import { readWorkbookSheet, workbookInteger } from "../intake/workbook";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";

/**
 * New York State Board of Elections, Elections Database export (one row per
 * candidate per party line per county). Both chambers serve two-year terms,
 * so the 2024 general covers all 63 Senate and 150 Assembly districts.
 *
 * New York uses fusion voting: a candidate's votes are summed across every
 * party line, and the candidate is attributed to the Democratic or Republican
 * line when one is present. Three candidates ran on both major lines; each
 * is attributed to whichever of the two lines drew more votes, with the
 * other line kept in rawParty. "Scattering" is the write-in row; "Blank",
 * "Void" and "Total Votes" are ballot accounting rows and are dropped. The
 * export also contains the June primary and a February special, which are
 * skipped by election id.
 *
 * 2026: the database still held only the June primary (election id 164) on
 * December 18, 2026, but the Board posted its certified results as a
 * workbook on December 10 ("2026 GE Accessible Results CERTIFIED
 * 12092026.xlsx", linked from "Certified Results from the 2026 General
 * Election"). elections.ny.gov answers this project's network with a browser
 * challenge, so the file is retained from an Internet Archive capture of
 * December 11. It has one sheet per contest ("SD 1", "AD 1"): one row per
 * candidate and party line with each county's votes, the line's total, and
 * on the candidate's first row the candidate's total. Both totals are checked
 * against the rows, and the rows against the sheet's grand total.
 */
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "ny-2026-general-certified-results-workbook",
    url: "https://web.archive.org/web/20261211005056id_/https://elections.ny.gov/system/files/documents/2026/12/2026%20GE%20Accessible%20Results%20CERTIFIED%2012092026.xlsx",
    path: "data/source/rapid/state-general/ny/2026-general-certified-results.xlsx",
    cycleYear: 2026,
    electionDate: "2026-11-03",
    note: "63 Senate and 150 Assembly contests; Internet Archive capture of the Board's certified workbook.",
  },
  {
    id: "ny-2024-general-legislative-contests-csv",
    url: "https://ny.elstats.civera.com/api/download_search.csv?search=%7B%22global%22%3A%7B%22years%22%3A%7B%22from%22%3A2024%2C%22to%22%3A2024%7D%7D%2C%22ballotQuestions%22%3A%7B%22text%22%3A%22%22%2C%22types%22%3A%5B%5D%2C%22number%22%3A%22%22%2C%22divisions%22%3A%5B%5D%7D%2C%22contests%22%3A%7B%22candidates%22%3A%5B%5D%2C%22offices%22%3A%5B%7B%22id%22%3A5%7D%2C%7B%22id%22%3A14%7D%5D%2C%22divisions%22%3A%5B%5D%7D%2C%22voterStats%22%3Afalse%2C%22stages%22%3A%5B%5D%2C%22specialElectionsOnly%22%3Afalse%7D",
    path: "data/source/rapid/state-general/ny/2024-legislative-contests.csv",
    cycleYear: 2024,
    electionDate: "2024-11-05",
    note: "State Senator (office 5) and Member of Assembly (office 14) contests for 2024; general election id 161.",
  },
];

const GENERAL_ELECTION_ID = "161";
const ACCOUNTING_ROWS = new Set(["Blank", "Void", "Total Votes", "Blank Enrollment", "Yes", "No"]);

const fail = (code: string): never => { throw new Error(`NEW_YORK_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);

type Candidate = { name: string; lines: Map<string, number>; writeIn: boolean };

/** One candidate across party lines: the votes are summed and the larger major line gives the party. */
function fused(candidate: Candidate): RawGeneralContest["candidates"][number] {
  const lines = [...candidate.lines.entries()].sort((left, right) => right[1] - left[1]);
  const votes = lines.reduce((sum, [, count]) => sum + count, 0);
  const major = ["Democratic", "Republican"].filter((party) => candidate.lines.has(party)).sort((left, right) => (candidate.lines.get(right) ?? 0) - (candidate.lines.get(left) ?? 0));
  const rawParty = candidate.writeIn ? "" : major.length === 2 ? `${major[0]} (also ${major[1]} line)` : major[0] ?? lines[0]![0];
  return { name: candidate.name, rawParty, party: major.length === 2 ? (major[0] as "Democratic" | "Republican") : undefined, votes, writeIn: candidate.writeIn };
}

function parseDatabaseExport(bytes: Buffer): RawGeneralContest[] {
  const table = parseCsv(bytes.toString("utf8"));
  const header = table[0] ?? fail("EMPTY");
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const electionCol = column("election_id"), officeCol = column("office_name"), districtCol = column("district_name"), contestCol = column("contest_id"), candidateIdCol = column("candidate_id"), nameCol = column("candidate_name"), partyCol = column("candidate_party_name"), votesCol = column("votes"), seatsCol = column("number_seats");
  const contests = new Map<string, { chamber: "lower" | "upper"; district: string; seats: number; candidates: Map<string, Candidate> }>();
  for (const row of table.slice(1)) {
    if (row[electionCol] !== GENERAL_ELECTION_ID) continue;
    const name = row[nameCol]!;
    if (ACCOUNTING_ROWS.has(name)) continue;
    const office = row[officeCol]!;
    const chamber = office === "State Senator" ? "upper" as const : office === "Member of Assembly" ? "lower" as const : fail(`OFFICE_UNKNOWN:${office}`);
    const key = row[contestCol]!;
    const entry = contests.get(key) ?? { chamber, district: row[districtCol]!, seats: integer(row[seatsCol]!), candidates: new Map<string, Candidate>() };
    if (entry.chamber !== chamber || entry.district !== row[districtCol]) fail(`CONTEST_INCONSISTENT:${key}`);
    const writeIn = name === "Scattering";
    const candidate = entry.candidates.get(row[candidateIdCol]!) ?? { name, lines: new Map<string, number>(), writeIn };
    const line = row[partyCol]!.trim();
    candidate.lines.set(line, (candidate.lines.get(line) ?? 0) + integer(row[votesCol]!));
    entry.candidates.set(row[candidateIdCol]!, candidate);
    contests.set(key, entry);
  }
  return [...contests.values()].map((entry) => ({
    chamber: entry.chamber, district: entry.district, seats: entry.seats,
    candidates: [...entry.candidates.values()].map(fused),
  }));
}

const CHAMBERS = [
  { chamber: "upper", sheet: "SD", office: "State Senator", districts: 63 },
  { chamber: "lower", sheet: "AD", office: "Member of Assembly", districts: 150 },
] as const;
/** The two major lines by the names the database uses, so both years read alike; other lines keep the Board's code. */
const LINES: Readonly<Record<string, string>> = { DEM: "Democratic", REP: "Republican", CON: "Conservative", WOR: "Working Families" };

function parseCertifiedWorkbook(bytes: Buffer): RawGeneralContest[] {
  return CHAMBERS.flatMap(({ chamber, sheet: prefix, office, districts }) => Array.from({ length: districts }, (_, index) => {
    const district = String(index + 1), sheet = readWorkbookSheet(bytes, `${prefix} ${district}`), where = `${prefix}${district}`;
    if (sheet.at(1, 1) !== `${office} - District ${district} - General Election - November 3, 2026`) fail(`SHEET_TITLE:${where}:${sheet.at(1, 1)}`);
    const lineTotal = sheet.maxColumn - 1, candidateTotal = sheet.maxColumn;
    if (sheet.at(1, 2) !== "Candidate Name (Party)" || sheet.at(lineTotal, 2) !== "Total Votes by Party" || sheet.at(candidateTotal, 2) !== "Total Votes by Candidate") fail(`SHEET_HEADER:${where}`);
    const votesAt = (column: number, row: number): number => workbookInteger(sheet.at(column, row), { blankAsZero: true });
    const candidates = new Map<string, Candidate & { printed: number | null }>();
    let counted = 0, grandTotal: number | null = null;
    for (let row = 3; row <= sheet.maxRow; row++) {
      const label = sheet.at(1, row).replace(/\s+/g, " ");
      if (label === "") continue;
      const votes = votesAt(lineTotal, row);
      const counties = Array.from({ length: lineTotal - 2 }, (_unused, offset) => votesAt(offset + 2, row)).reduce((sum, count) => sum + count, 0);
      if (counties !== votes) fail(`LINE_TOTAL:${where}:${label}:${counties}:${votes}`);
      if (label === "Total Votes by County") { grandTotal = votes; continue; }
      counted += votes;
      if (ACCOUNTING_ROWS.has(label)) continue;
      const writeIn = label === "Scattering", match = label.match(/^(.+) \(([A-Z]+)\)$/);
      if (!writeIn && !match) fail(`ROW_LABEL:${where}:${label}`);
      const name = writeIn ? label : match![1]!, line = writeIn ? "" : LINES[match![2]!] ?? match![2]!;
      const candidate = candidates.get(name) ?? { name, lines: new Map<string, number>(), writeIn, printed: null };
      if (candidate.lines.has(line)) fail(`LINE_REPEATED:${where}:${label}`);
      candidate.lines.set(line, votes);
      if (!writeIn && sheet.at(candidateTotal, row) !== "") candidate.printed = votesAt(candidateTotal, row);
      candidates.set(name, candidate);
    }
    if (grandTotal !== counted) fail(`GRAND_TOTAL:${where}:${counted}:${grandTotal}`);
    for (const { name, writeIn, lines, printed } of candidates.values()) {
      const votes = [...lines.values()].reduce((sum, count) => sum + count, 0);
      if (!writeIn && votes !== printed) fail(`CANDIDATE_TOTAL:${where}:${name}:${votes}:${printed}`);
    }
    return { chamber, district, seats: 1, candidates: [...candidates.values()].map(fused) };
  }));
}

export const NEW_YORK_GENERAL: StateGeneralAdapter = {
  stateCode: "NY",
  authority: "New York State Board of Elections, certified results",
  sources: SOURCES,
  expectedContests: { "ny-2026-general-certified-results-workbook": 213, "ny-2024-general-legislative-contests-csv": 213 },
  parse: (bytes, source) => source.cycleYear === 2026 ? parseCertifiedWorkbook(bytes) : parseDatabaseExport(bytes),
};
