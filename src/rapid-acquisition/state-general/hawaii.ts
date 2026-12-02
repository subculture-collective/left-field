import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";

/**
 * Hawaii Office of Elections, 2024 general election summary (UTF-16 CSV after
 * a "Format#1" line). Contests read "State Senator, Dist 3" and "State
 * Representative, Dist 12"; candidate names carry the party in parentheses
 * ("(D) KANUHA, Dru Mamo").
 *
 * Only contested general-election races appear: a seat settled in the
 * primary has no general row. Those seats stay unscored rather than borrowing
 * an older contest, so the 2022 file is not read (Senate terms are staggered,
 * and an older contest could stand in for a newer race decided in the
 * primary).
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
 * title with two candidates and no party prefix. Like any seat settled in the
 * primary, it has no general row here.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "hi-2024-general-summary-txt", url: "https://files.hawaii.gov/elections/files/results/2024/General/summary.txt", path: "data/source/rapid/state-general/hi/2024-general-summary.txt", cycleYear: 2024, electionDate: "2024-11-05", note: "35 contested House and 8 contested Senate races." },
  { id: "hi-2026-general-summary-txt", url: "https://elections.hawaii.gov/wp-content/results/2026%20General/summary.txt", path: "data/source/rapid/state-general/hi/2026-general-summary.txt", cycleYear: 2026, electionDate: "2026-11-03", note: "30 contested House and 6 contested Senate races; Senate districts 18 and 19 are vacancy contests for the rest of a term. House District 43 is a completed Republican primary and is skipped." },
];

/** Contests on a general file that complete a primary, by source and contest title. */
const PRIMARY_CONTESTS: ReadonlySet<string> = new Set(["hi-2026-general-summary-txt:State Representative, Dist 43"]);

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
  sources: SOURCES,
  expectedContests: { "hi-2024-general-summary-txt": 43, "hi-2026-general-summary-txt": 36 },
  parse: (bytes, source) => parse(bytes, source),
};
