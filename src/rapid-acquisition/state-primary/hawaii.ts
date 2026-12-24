import { parseCsv } from "../state-legislative-roster";
import type { StateGeneralSource } from "../state-legislative-general-results";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Hawaii Office of Elections, certified results of the August 8, 2026
 * primary: the statewide summary text file listed under "Certified Text
 * Files" (tab-separated, after a "#FormatVersion" line), one row per
 * candidate with the statewide total. It replaces the file the House primary
 * layer retained before certification (`hi-2026-primary-summary`), which the
 * publisher has since re-issued at the same address.
 *
 * Each party has its own ballot, and the contest party column names it: D, R,
 * G (Green), L (Libertarian) or N (the nonpartisan ballot). Unopposed
 * candidates are printed. Names are "LAST, First"; House districts are Roman
 * numerals ("Dist II"). The file marks no one as a nominee. The certified
 * summary postdates the August 11 recounts, which left two Republican
 * primaries tied:
 *
 * - Senate 20, 1,212 each. The office published the result of the drawing of
 *   lots (HRS 11-157), which names Bob McDermott; the contest marks him.
 * - House 43, 842 each. The Hawaii Supreme Court (Souza v. Nago, 2026-09-04)
 *   set the drawing aside and completed the primary on the November ballot.
 *   The certified general file carries that vote as "State Representative,
 *   Dist 43", with two candidates and no party; it is read here as the
 *   primary's second round and skipped by the general adapter.
 *
 * The August 10, 2024 primary is read for the 12 Senate seats elected that
 * year. Its summary is the older format: UTF-16 and comma-separated after a
 * "Format#1" line, with the same column names. "State Senator, Dist 5 Vacancy"
 * filled the rest of a term.
 */
const SUMMARY = "hi-2026-primary-certified-summary-txt", SENATE_20_DRAWING = "hi-2026-primary-senate-20-drawing-pdf", GENERAL_SUMMARY = "hi-2026-general-summary-txt", HOUSE_43 = "\"State Representative, Dist 43\"";
const SOURCES: readonly StateGeneralSource[] = [
  { id: SUMMARY, url: "https://elections.hawaii.gov/wp-content/results/2026%20Primary/summary.txt", path: "data/source/rapid/state-primary/hi/2026-primary-certified-summary.txt", cycleYear: 2026, electionDate: "2026-08-08", note: "Certified statewide summary text file: governor, 2 U.S. House, State Senate and State House contests per party." },
  { id: SENATE_20_DRAWING, url: "https://elections.hawaii.gov/wp-content/uploads/Results-from-State-Senate-20-Drawing.pdf", path: "data/source/rapid/state-primary/hi/2026-primary-senate-20-drawing.pdf", cycleYear: 2026, electionDate: "2026-08-08", note: "Result of the August 15, 2026 drawing of lots that settled the tied Republican primary in Senate District 20.", pdfLayoutExtract: true },
  { id: GENERAL_SUMMARY, url: "https://elections.hawaii.gov/wp-content/results/2026%20General/summary.txt", path: "data/source/rapid/state-general/hi/2026-general-summary.txt", cycleYear: 2026, electionDate: "2026-11-03", note: "The general-election file the general adapter retains; read here only for the Republican primary in House District 43, which was completed on that ballot." },
];

const fail = (code: string): never => { throw new Error(`HAWAII_PRIMARY_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value.trim()) ? Number(value.trim()) : fail(`INTEGER_INVALID:${value}`);
const ROMAN: Readonly<Record<string, string>> = { I: "1", II: "2" };
const PARTIES: Readonly<Record<string, string>> = { D: "Democratic", R: "Republican", G: "Green", L: "Libertarian", N: "Nonpartisan", W: "We the People" };
const unquote = (value: string): string => value.trim().replace(/^"(.*)"$/, "$1").replace(/""/g, "\"");
/** "KANUHA, Dru Mamo" becomes "Dru Mamo Kanuha". */
function displayName(value: string): string {
  const [last, first] = value.split(",").map((part) => part.trim());
  const title = (text: string): string => text.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_match, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`);
  return first ? `${first} ${title(last!)}` : value.trim();
}

const officeOf = (title: string): Pick<RawPrimaryContest, "office" | "district" | "special"> | null => {
  if (title === "Governor") return { office: "governor", district: null };
  const house = title.match(/^U\.S\. Representative, Dist ([IV]+)$/);
  if (house) return { office: "us_house", district: ROMAN[house[1]!] ?? fail(`HOUSE_DISTRICT:${title}`) };
  const match = title.match(/^State (Senator|Representative), Dist (\d+)( Vacancy)?$/);
  return match ? { office: match[1] === "Senator" ? "state_upper" : "state_lower", district: match[2]!, ...(match[3] ? { special: true } : {}) } : null;
};

/** The candidate the drawing of lots chose, as the summary spells the name. */
function drawnName(drawing: Buffer): string {
  const text = drawing.toString("utf8").replace(/\s+/g, " ");
  if (!text.includes("State Senate District 20 Republican contest resulted in a tie between")) fail("DRAWING_CONTEST");
  return displayName(text.match(/The result of the drawing is: ([A-Z' -]+, [A-Za-z.]+)/)?.[1] ?? fail("DRAWING_RESULT"));
}

/** The 2024 summary's lines in the 2026 file's shape: tabs between the cells, and its version line. */
function tabbed2024(bytes: Buffer): string[] {
  const [version, ...rows] = bytes.toString("utf16le").slice(1).split(/\r?\n/);
  if (version !== "Format#1") fail("FORMAT_VERSION");
  return ["#FormatVersion 1", ...parseCsv(rows.join("\n")).map((row) => row.join("\t"))];
}

function parse(bytes: Buffer, source: StateGeneralSource, readSource: (sourceId: string) => Buffer): RawPrimaryContest[] {
  if (source.id === SENATE_20_DRAWING) return [];
  const lines = bytes[0] === 0xff && bytes[1] === 0xfe ? tabbed2024(bytes) : bytes.toString("utf8").replace(/^﻿/, "").split(/\r?\n/);
  if (!lines[0]!.startsWith("#FormatVersion 1")) fail("FORMAT_VERSION");
  const header = lines[1]!.split("\t").map((cell) => cell.replace(/^#/, "").trim());
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const titleCol = column("Contest Title"), partyCol = column("Contest Party"), nameCol = column("Candidate Name"), votesCol = column("Total Votes");
  const contests = new Map<string, Omit<RawPrimaryContest, "candidates"> & { candidates: { name: string; votes: number; winner?: boolean }[] }>();
  for (const line of lines.slice(2)) {
    if (line.trim() === "" || (source.id === GENERAL_SUMMARY && !line.includes(HOUSE_43))) continue;
    const row = line.split("\t");
    const title = unquote(row[titleCol] ?? fail("ROW_SHORT"));
    const base = officeOf(title);
    if (!base) continue;
    const code = source.id === GENERAL_SUMMARY ? "R" : row[partyCol]!.trim(), rawParty = PARTIES[code] ?? fail(`PARTY_UNKNOWN:${title}:${code}`);
    const key = `${title}|${code}`;
    const entry = contests.get(key) ?? { ...base, rawParty, ...(source.id === GENERAL_SUMMARY ? { stage: "runoff" as const } : {}), candidates: [] };
    entry.candidates.push({ name: displayName(unquote(row[nameCol]!)), votes: integer(row[votesCol]!) });
    contests.set(key, entry);
  }
  const tied = contests.get("State Senator, Dist 20|R");
  if (tied) {
    contests.set("State Senator, Dist 20|R", { ...tied, settledBySourceId: SENATE_20_DRAWING });
    const name = drawnName(readSource(SENATE_20_DRAWING));
    (tied.candidates.find((candidate) => candidate.name === name) ?? fail(`DRAWN_NAME_UNKNOWN:${name}`)).winner = true;
  }
  return [...contests.values()];
}

export const HAWAII_PRIMARY: StatePrimaryAdapter = {
  stateCode: "HI",
  authority: "Hawaii Office of Elections, certified primary results",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { [SUMMARY]: 114, [SENATE_20_DRAWING]: 0, [GENERAL_SUMMARY]: 1 },
  parse,
};

const SUMMARY_2024 = "hi-2024-primary-summary-txt";
/** Read into `state-primary-results-2023-2025-v1`, never into the 2026 package. */
export const HAWAII_SENATE_2024_PRIMARY: StatePrimaryAdapter = {
  stateCode: "HI",
  authority: "Hawaii Office of Elections, primary results",
  system: "partisan",
  sources: [{ id: SUMMARY_2024, url: "https://files.hawaii.gov/elections/files/results/2024/Primary/summary.txt", path: "data/source/rapid/state-primary/hi/2024-primary-summary.txt", cycleYear: 2024, electionDate: "2024-08-10", note: "Statewide summary text file of the August 10, 2024 primary; the State Senate contests per party are read." }],
  expectedContests: { [SUMMARY_2024]: 21 },
  parse: (bytes, source, readSource) => parse(bytes, source, readSource).filter((contest) => contest.office === "state_upper"),
};
