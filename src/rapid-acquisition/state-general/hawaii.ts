import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";
import { HAWAII_PRIMARY, HAWAII_SENATE_2024_PRIMARY } from "../state-primary/hawaii";
import { leftOffBallot, legislativeNominees } from "./left-off-ballot";

/**
 * Hawaii Office of Elections, 2024 general election summary (UTF-16 CSV after
 * a "Format#1" line). Contests read "State Senator, Dist 3" and "State
 * Representative, Dist 12"; candidate names carry the party in parentheses
 * ("(D) KANUHA, Dru Mamo").
 *
 * Only contested general-election races appear: a candidate nobody opposes in
 * November is elected at the primary (Haw. Const. art. III, sec. 4), and the
 * seat has no general row. Those seats are read from the primary summaries as
 * contests without a count (left-off-ballot.ts). A nonpartisan candidate who
 * did not qualify for November does not change that. An older contest never
 * stands in for one, so the 2022 file is not read.
 *
 * The 2026 file moved to elections.hawaii.gov and changed format: plain
 * text, tab-separated, after a "#FormatVersion 1" line, with the same column
 * names. A seat filled for the rest of a term reads "State Senator, Dist 18
 * (Vacancy)" and is reported as a special general.
 *
 * House District 43 in the 2026 file is not a general contest and is skipped.
 * The Republican primary tied, and the Hawaii Supreme Court (Souza v. Nago,
 * 2026-09-04) set aside the drawing of lots and completed that primary on the
 * general ballot; the winner was unopposed and deemed elected at the primary
 * (Haw. Const. art. III, sec. 4). The certified summary PDF titles it "State
 * Representative, Dist 43, Primary Election"; the text file prints the plain
 * title with two candidates and no party prefix. That runoff names the one
 * nominee, so the seat is read as settled in the primary.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "hi-2024-general-summary-txt", url: "https://files.hawaii.gov/elections/files/results/2024/General/summary.txt", path: "data/source/rapid/state-general/hi/2024-general-summary.txt", cycleYear: 2024, electionDate: "2024-11-05", note: "35 contested House and 8 contested Senate races." },
  { id: "hi-2026-general-summary-txt", url: "https://elections.hawaii.gov/wp-content/results/2026%20General/summary.txt", path: "data/source/rapid/state-general/hi/2026-general-summary.txt", cycleYear: 2026, electionDate: "2026-11-03", note: "30 contested House and 6 contested Senate races; Senate districts 18 and 19 are vacancy contests for the rest of a term. House District 43 is a completed Republican primary and is skipped." },
];

/** Contests on a general file that complete a primary, by source and contest title. */
const PRIMARY_CONTESTS: ReadonlySet<string> = new Set(["hi-2026-general-summary-txt:State Representative, Dist 43"]);

/** The year's general file and primary adapter, which together say which seats the primary settled. */
const YEARS = [
  { general: SOURCES[0]!, primary: HAWAII_SENATE_2024_PRIMARY },
  { general: SOURCES[1]!, primary: HAWAII_PRIMARY },
] as const;
const fail = (code: string): never => { throw new Error(`HAWAII_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value.trim()) ? Number(value.trim()) : fail(`INTEGER_INVALID:${value}`);
/** "(D) KANUHA, Dru Mamo" becomes ["Dru Mamo Kanuha", "D"]. */
function candidate(value: string): [string, string] {
  const match = value.trim().match(/^\(([A-Z]+)\)\s*(.*)$/);
  const party = match?.[1] ?? "", rest = (match?.[2] ?? value).trim();
  const [last, first] = rest.split(",").map((part) => part.trim());
  const title = (text: string): string => text.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_m, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`);
  return [first ? `${first} ${title(last!)}` : rest, party];
}

function parse(bytes: Buffer, source: StateGeneralSource): RawGeneralContest[] {
  // 2024 is UTF-16 and comma-separated; 2026 is plain text and tab-separated.
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe, swap = (value: string): string => utf16 ? value : value.replace(/[,\t]/g, (char) => char === "," ? "\t" : ",");
  const text = utf16 ? bytes.toString("utf16le").replace(/^﻿/, "") : bytes.toString("utf8");
  const table = parseCsv(swap(text.split(/\r?\n/).slice(1).join("\n"))).map((row) => row.map(swap));
  const header = (table[0] ?? fail("EMPTY")).map((cell) => cell.replace(/^#/, "").trim());
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const titleCol = column("Contest Title"), nameCol = column("Candidate Name"), votesCol = column("Total Votes");
  const contests = new Map<string, RawGeneralContest & { candidates: { name: string; rawParty: string; votes: number }[] }>();
  for (const row of table.slice(1)) {
    const title = (row[titleCol] ?? "").trim();
    const match = title.match(/^State (Senator|Representative), Dist (\d+)( \(Vacancy\))?$/);
    if (!match || PRIMARY_CONTESTS.has(`${source.id}:${title}`)) continue;
    const entry = contests.get(title) ?? { chamber: match[1] === "Senator" ? "upper" as const : "lower" as const, district: match[2]!, ...(match[3] ? { electionKind: "special_general" as const } : {}), candidates: [] };
    const [name, rawParty] = candidate(row[nameCol]!);
    entry.candidates.push({ name, rawParty, votes: integer(row[votesCol]!) });
    contests.set(title, entry);
  }
  return [...contests.values()];
}

export const HAWAII_GENERAL: StateGeneralAdapter = {
  stateCode: "HI",
  authority: "Hawaii Office of Elections, general election summaries",
  sources: [...SOURCES, ...YEARS.flatMap(({ primary }) => primary.sources).filter((source) => !SOURCES.some((own) => own.id === source.id))],
  expectedContests: { "hi-2024-general-summary-txt": 43, "hi-2026-general-summary-txt": 37, "hi-2024-primary-summary-txt": 4, "hi-2026-primary-certified-summary-txt": 29, "hi-2026-primary-senate-20-drawing-pdf": 0 },
  parse: (bytes, source, readSource) => {
    const year = YEARS.find(({ general, primary }) => general.id === source.id || primary.sources.some((own) => own.id === source.id)) ?? fail(`SOURCE_UNKNOWN:${source.id}`);
    const nominees = legislativeNominees(year.primary, readSource).filter((nominee) => nominee.rawParty !== "Nonpartisan");
    return [...(source.id === year.general.id ? parse(bytes, source) : []), ...leftOffBallot(nominees, parse(readSource(year.general.id), year.general), source, year.general.electionDate)];
  },
};
