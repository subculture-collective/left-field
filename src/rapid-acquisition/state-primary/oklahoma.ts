import { OKLAHOMA_BOOK } from "../candidate-contacts";
import { parseCsv } from "../state-legislative-roster";
import type { StateGeneralSource } from "../state-legislative-general-results";
import type { PrimaryOffice, RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Oklahoma State Election Board. Returns are the race-level CSV export of the official results site (Export ->
 * Race Level Results - CSV) for the June 16, 2026 primary and the August 25, 2026 runoff primary; the Board's
 * 2026 results pages link that site as the official results. The export sits behind the site's public app login,
 * so the files were saved from it once (through enrapi/GetExtract/CSV/<date>) and retained; the URL recorded is
 * the page the export belongs to. Party comes from race_party; "(UNEXPIRED TERM)" races are special primaries.
 *
 * Oklahoma does not put a party's primary on the ballot when only one candidate files, so those nominations come
 * from the Board's 2026 candidate list book (filings April 1-3, compiled April 3, the official proof for printing
 * ballots): a party with exactly one filer for an office, and no contest in the primary returns, is reported as
 * an unopposed nomination. The book predates the withdrawal deadline, so the Board's list of withdrawals is read with
 * it: a filer who withdrew before the primary is taken out by filing number. Independents have no primary and are
 * skipped.
 */
const BOOK_ID = "ok-2026-candidate-list-book-pdf", WITHDRAWALS_ID = "ok-2026-candidate-withdrawals-html", PRIMARY_ID = "ok-2026-primary-state-results-csv";
const SOURCES: readonly StateGeneralSource[] = [
  { id: "ok-2026-primary-state-results-csv", url: "https://results.okelections.gov/OKER/?elecDate=20260616#export-race-level-csv", path: "data/source/rapid/state-primary/ok/2026-primary-state-results.csv", cycleYear: 2026, electionDate: "2026-06-16", note: "Official results site export, race level; contested primaries only." },
  { id: "ok-2026-primary-runoff-state-results-csv", url: "https://results.okelections.gov/OKER/?elecDate=20260825#export-race-level-csv", path: "data/source/rapid/state-primary/ok/2026-primary-runoff-state-results.csv", cycleYear: 2026, electionDate: "2026-08-25", note: "Official results site export, race level, runoff primary." },
  { id: BOOK_ID, withoutAddresses: OKLAHOMA_BOOK.blank, url: "https://oklahoma.gov/content/dam/ok/en/elections/candidate-filing-archives/2026-candidate-filing-archives/2026-candidate-list-book.pdf", path: "data/source/rapid/state-primary/ok/2026-candidate-list-book.pdf", cycleYear: 2026, electionDate: "2026-06-16", note: "Candidate list book, filings April 1-3, 2026; read for parties with a single filer, whose primary is not on the ballot.", pdfLayoutExtract: true },
  { id: WITHDRAWALS_ID, url: "https://oklahoma.gov/elections/candidates/candidate-filing-archives/2026-candidate-filing-archives1/2026-candidate-withdrawals.html", path: "data/source/rapid/state-primary/ok/2026-candidate-withdrawals.html", cycleYear: 2026, electionDate: "2026-06-16", note: "Candidates who withdrew after filing in April 2026, with their filing numbers and dates." },
];

const fail = (code: string): never => { throw new Error(`OKLAHOMA_PRIMARY_${code}`); };
const PARTIES: Readonly<Record<string, string>> = { REP: "Republican", DEM: "Democratic", LIB: "Libertarian" };

/** "FOR STATE SENATOR DISTRICT 17 (UNEXPIRED TERM)" and the book's headings to office, district and special. */
const officeOf = (raw: string): { office: PrimaryOffice; district: string | null; special: boolean } | null => {
  const special = /\((?:UNEXPIRED TERM|unexpired)\)/.test(raw), text = raw.replace(/\s*\((?:UNEXPIRED TERM|unexpired)\)/, "").trim();
  if (text === "GOVERNOR") return { office: "governor", district: null, special };
  if (text === "UNITED STATES SENATOR") return { office: "us_senate", district: null, special };
  const match = text.match(/^(UNITED STATES REPRESENTATIVE|STATE SENATOR|STATE REPRESENTATIVE) DISTRICT (\d+)$/);
  if (!match) return null;
  return { office: match[1] === "UNITED STATES REPRESENTATIVE" ? "us_house" : match[1] === "STATE SENATOR" ? "state_upper" : "state_lower", district: String(Number(match[2])), special };
};

const contestKey = (office: string, district: string | null, special: boolean, party: string): string => `${office}|${district ?? ""}|${special}|${party}`;

function parseReturns(bytes: Buffer, source: StateGeneralSource, only?: PrimaryOffice): RawPrimaryContest[] {
  const rows = parseCsv(bytes.toString("utf8")), header = rows.shift() ?? fail("EMPTY");
  const col = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN:${name}`); };
  const description = col("race_description"), raceParty = col("race_party"), name = col("cand_name"), total = col("cand_tot_votes");
  const channels = [col("cand_absmail_votes"), col("cand_early_votes"), col("cand_elecday_votes")];
  const contests = new Map<string, RawPrimaryContest & { candidates: { name: string; votes: number }[] }>();
  for (const row of rows) {
    if (row.length < header.length) continue;
    const office = officeOf(row[description]!.replace(/^FOR /, ""));
    if (!office || (only !== undefined && office.office !== only)) continue;
    const party = PARTIES[row[raceParty]!] ?? fail(`PARTY:${row[raceParty]}`);
    const votes = Number(row[total]);
    if (!Number.isSafeInteger(votes) || votes < 0 || channels.reduce((sum, channel) => sum + Number(row[channel]), 0) !== votes) fail(`VOTE_RECONCILIATION:${row[name]}`);
    const key = contestKey(office.office, office.district, office.special, party);
    const contest = contests.get(key) ?? { office: office.office, district: office.district, rawParty: party, ...(office.special ? { special: true } : {}), ...(source.id.includes("runoff") ? { stage: "runoff" as const } : {}), candidates: [] };
    if (contest.candidates.some((candidate) => candidate.name === row[name])) fail(`DUPLICATE_CANDIDATE:${row[name]}`);
    contest.candidates.push({ name: row[name]!, votes });
    contests.set(key, contest);
  }
  return [...contests.values()];
}

/** Candidate list book, pdftotext layout: office heading, "DISTRICT n - counties", party line, "00123 NAME". The book also prints each filer's city ("00123 NAME   City, OK"); the retained copy has it taken off. */
type Filers = { base: NonNullable<ReturnType<typeof officeOf>>; party: string; names: string[]; numbers: number[] };
const DISTRICTED = /^(UNITED STATES REPRESENTATIVE|STATE SENATOR|STATE REPRESENTATIVE)$/;

function bookFilers(text: string, unexpired: readonly string[] = []): Map<string, Filers> {
  const filers = new Map<string, Filers>();
  let heading: string | null = null, office: ReturnType<typeof officeOf> = null, party: string | null = null, last: string[] | null = null, lastIndex = -1;
  // A page break leaves a form feed at the start of the next page's first line.
  for (const line of text.replace(/\f/g, "\n").split(/\r?\n/)) {
    // Office headings are centred far to the right; a wrapped ballot name is indented only a few columns.
    const centered = line.match(/^\s{15,}([A-Z][A-Z ]+[A-Z])\s*$/);
    if (centered) { heading = centered[1]!; office = DISTRICTED.test(heading) ? null : officeOf(heading); party = null; last = null; continue; }
    const district = line.match(/^DISTRICT (\d+)( \(unexpired\))?(?: - |\s*$)/);
    if (district && heading && DISTRICTED.test(heading)) { const name = `${heading} DISTRICT ${district[1]}`; office = officeOf(`${name}${district[2] || unexpired.includes(name) ? " (unexpired)" : ""}`); party = null; last = null; continue; }
    if (district) { office = null; continue; }
    const partyLine = line.match(/^(Republican|Democrat|Libertarian|Independent)\s*$/);
    if (partyLine) { party = partyLine[1] === "Democrat" ? "Democratic" : partyLine[1]!; last = null; continue; }
    // Ballot names are upper case and may hold runs of spaces ("JADAN   A. TERRAZAS"); the city that follows, at
    // times after a single space ("BARRY DWAINE CHRISTIAN Sayre"), is title case, every word with a lower-case letter.
    // The retained copy has the city taken off (the book prints no street address, only that), so it may be missing.
    const filer = line.match(/^(\d{5})\s+(\S.*?)(?:\s+(?:[A-Z][a-z]+(?:[A-Z][a-z]+)*\.? )*[A-Z][a-z]+(?:[A-Z][a-z]+)*, OK)?\s*$/);
    if (filer && office && party) {
      const key = contestKey(office.office, office.district, office.special, party);
      const entry = filers.get(key) ?? { base: office, party, names: [], numbers: [] };
      entry.names.push(filer[2]!.replace(/\s+/g, " ")); entry.numbers.push(Number(filer[1]));
      filers.set(key, entry); last = entry.names; lastIndex = entry.names.length - 1; continue;
    }
    // A long ballot name wraps onto an indented line with no filing number.
    const wrap = line.match(/^\s{4,14}([A-Z][A-Z.,' -]+?)\s*$/);
    if (wrap && last && office && party) { last[lastIndex] = `${last[lastIndex]} ${wrap[1]}`; last = null; continue; }
    if (line.trim() !== "") last = null;
  }
  return filers;
}

export interface OklahomaWithdrawal { readonly number: number; readonly name: string; readonly date: string }
/** The Board's list of withdrawals, a web page for 2026 and a PDF for 2024: "00516  Payton Guthrie  State Representative, District 21  4/7/2026". */
export function oklahomaWithdrawals(bytes: Buffer): OklahomaWithdrawal[] {
  const text = bytes.toString("utf8"), table = /<table>[\s\S]*?<\/table>/.exec(text)?.[0];
  const lines = (table?.replace(/<\/tr>/g, "\n").replace(/<\/td>/g, "   ").replace(/<[^>]+>/g, "") ?? text).split("\n");
  const rows = lines.flatMap((line) => {
    const match = /^\s*(\d{3,5})\s{2,}(\S.*?)\s{2,}\S.*?\s{2,}(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(line);
    return match ? [{ number: Number(match[1]), name: match[2]!, date: `${match[5]}-${match[3]!.padStart(2, "0")}-${match[4]!.padStart(2, "0")}` }] : [];
  });
  return rows.length > 0 ? rows : fail("WITHDRAWALS_EMPTY");
}

type Book = Readonly<{ book: string; withdrawals: string; primary: string; primaryDate: string; only?: PrimaryOffice; /** Offices filled for the rest of a term that the book does not mark, as the returns do. */ unexpired?: readonly string[] }>;
const BOOK_2026: Book = { book: BOOK_ID, withdrawals: WITHDRAWALS_ID, primary: PRIMARY_ID, primaryDate: "2026-06-16" };
const plain = (name: string): string => name.toUpperCase().replace(/[^A-Z ]/g, "").replace(/\s+/g, " ").trim();

function parse(bytes: Buffer, source: StateGeneralSource, readSource: (sourceId: string) => Buffer, year: Book = BOOK_2026): RawPrimaryContest[] {
  if (source.id === year.withdrawals) return [];
  if (source.id !== year.book) return parseReturns(bytes, source, year.only);
  const returns = parseReturns(readSource(year.primary), { ...source, id: year.primary }, year.only);
  const contested = new Set(returns.map((contest) => contestKey(contest.office, contest.district, contest.special ?? false, contest.rawParty!)));
  const filers = bookFilers(bytes.toString("utf8"), year.unexpired);
  // Every candidate on a primary ballot filed, so the book must list each one under the same office and party;
  // this checks the book reading itself. The book may list more (a filer who withdrew by April 7).
  for (const contest of returns) {
    const listed = filers.get(contestKey(contest.office, contest.district, contest.special ?? false, contest.rawParty!))?.names ?? [];
    for (const candidate of contest.candidates) if (!listed.some((name) => plain(name) === plain(candidate.name))) fail(`BOOK_MISSING_CANDIDATE:${contest.office}:${contest.district}:${contest.rawParty}:${candidate.name}`);
  }
  const listed = new Map([...filers.values()].flatMap((entry) => entry.numbers.map((number, index) => [number, entry.names[index]!] as const)));
  const gone = new Set(oklahomaWithdrawals(readSource(year.withdrawals)).filter((row) => row.date < year.primaryDate).map((row) => {
    if (plain(listed.get(row.number) ?? "") !== plain(row.name)) fail(`WITHDRAWAL_NOT_IN_BOOK:${row.number}:${row.name}`);
    return row.number;
  }));
  return [...filers.entries()].flatMap(([key, { base, party, names, numbers }]): RawPrimaryContest[] => {
    const entry = { base, party, names: names.filter((_name, index) => !gone.has(numbers[index]!)) };
    if (entry.party === "Independent" || entry.names.length !== 1 || (year.only !== undefined && base.office !== year.only)) return [];
    if (contested.has(key)) fail(`SOLE_FILER_CONTESTED:${key}`);
    return [{ office: entry.base.office, district: entry.base.district, rawParty: entry.party, ...(entry.base.special ? { special: true } : {}), candidates: [{ name: entry.names[0]!, votes: null, winner: true }] }];
  });
}

export const OKLAHOMA_PRIMARY: StatePrimaryAdapter = {
  stateCode: "OK",
  authority: "Oklahoma State Election Board, official primary results and 2026 candidate list book",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { "ok-2026-primary-state-results-csv": 76, "ok-2026-primary-runoff-state-results-csv": 17, [BOOK_ID]: 132, [WITHDRAWALS_ID]: 0 },
  parse: (bytes, source, readSource) => parse(bytes, source, readSource),
};

/**
 * Oklahoma State Election Board, State Senate contests of the June 18, 2024 primary and the August 27, 2024 runoff
 * primary, from the same race-level CSV export of the official results site as the 2026 adapter (it is read the
 * same way: party from race_party, "(UNEXPIRED TERM)" races are special, the channel votes must add up to each
 * candidate's total). The exports also hold every federal, county, city and school contest, which are left out, as
 * are the other state offices. Like 2026, Oklahoma prints only contested party primaries, so sole filers come from the
 * Board's 2024 candidate list book (filings April 3-5) and its list of withdrawals.
 */
const BOOK_2024: Book = { book: "ok-2024-candidate-list-book-pdf", withdrawals: "ok-2024-candidate-withdrawals-pdf", primary: "ok-2024-primary-state-results-csv", primaryDate: "2024-06-18", only: "state_upper", unexpired: ["STATE SENATOR DISTRICT 46", "STATE SENATOR DISTRICT 48"] };
const ARCHIVE_2024 = "https://oklahoma.gov/content/dam/ok/en/elections/candidate-filing-archives/2024-candidate-filing-archives";
const SOURCES_2024: readonly StateGeneralSource[] = [
  { id: "ok-2024-primary-state-results-csv", url: "https://results.okelections.gov/OKER/?elecDate=20240618#export-race-level-csv", path: "data/source/rapid/state-primary/ok/2024-primary-state-results.csv", cycleYear: 2024, electionDate: "2024-06-18", note: "Official results site export, race level (20240618_StateResults.csv); contested primaries only." },
  { id: "ok-2024-primary-runoff-state-results-csv", url: "https://results.okelections.gov/OKER/?elecDate=20240827#export-race-level-csv", path: "data/source/rapid/state-primary/ok/2024-primary-runoff-state-results.csv", cycleYear: 2024, electionDate: "2024-08-27", note: "Official results site export, race level (20240827_StateResults.csv), runoff primary." },
  { id: BOOK_2024.book, withoutAddresses: OKLAHOMA_BOOK.blank, url: `${ARCHIVE_2024}/2024listbook.pdf`, path: "data/source/rapid/state-primary/ok/2024-candidate-list-book.pdf", cycleYear: 2024, electionDate: "2024-06-18", note: "Candidate list book, filings April 3-5, 2024; read for Senate parties with a single filer, whose primary is not on the ballot.", pdfLayoutExtract: true },
  { id: BOOK_2024.withdrawals, url: `${ARCHIVE_2024}/2024-candidate-withdrawals/2024-candidate-withdrawals.pdf`, path: "data/source/rapid/state-primary/ok/2024-candidate-withdrawals.pdf", cycleYear: 2024, electionDate: "2024-06-18", note: "Candidates who withdrew after filing in April 2024, with their filing numbers and dates.", pdfLayoutExtract: true },
];

export const OKLAHOMA_SENATE_2024_PRIMARY: StatePrimaryAdapter = {
  stateCode: "OK",
  authority: "Oklahoma State Election Board, official 2024 primary and runoff results",
  system: "partisan",
  sources: SOURCES_2024,
  expectedContests: { "ok-2024-primary-state-results-csv": 17, "ok-2024-primary-runoff-state-results-csv": 4, [BOOK_2024.book]: 19, [BOOK_2024.withdrawals]: 0 },
  parse: (bytes, source, readSource) => parse(bytes, source, readSource, BOOK_2024),
};
