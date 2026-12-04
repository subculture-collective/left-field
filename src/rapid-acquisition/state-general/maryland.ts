import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";

/**
 * Maryland State Board of Elections, 2022 general election "legislative
 * breakdown" file. Rows whose County is 00 ("State of Maryland") are
 * statewide candidate rows, with that candidate's votes spread across one
 * column per legislative district; a candidate's total is the row sum.
 *
 * Both chambers were elected in 2022 on four-year terms. Senate districts
 * elect one member; House of Delegates districts elect one, two or three,
 * so a House contest's seat count is the number of named winners the Board
 * marks. District labels are zero-padded in the file ("01A") and not in the
 * roster ("1A"). Each district has one aggregated "Other Write-Ins" row.
 *
 * 2026: both chambers again, on the same districts. On 2026-12-03 the Board's
 * results pages were headed "Official 2026 Gubernatorial General Election
 * Results", but its data page listed no general files yet
 * (GG26_LegislativeBreakDown.csv returned the site's 404 page), so the two
 * official chamber pages are retained: every district on one page per office,
 * each contest an `<h3>District 1A</h3><h4>Vote for up to 3</h4>` heading and a
 * table of name, party label, votes by ballot type, total and percentage. The
 * seat count is the "Vote for" number, checked against the Board's winner
 * marks. Write-in candidates who filed carry a "(Write-In)" suffix. The pages
 * carry a "Last refreshed" time and Cloudflare-obfuscated contact addresses
 * that differ on every fetch, so a probe reports them changed even when the
 * returns are not; supersede them with the breakdown CSV once it is posted.
 */
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "md-2022-general-legislative-breakdown-csv",
    url: "https://elections.maryland.gov/elections/archive/2022/election_data/GG22_LegislativeBreakDown.csv",
    path: "data/source/rapid/state-general/md/2022-general-legislative-breakdown.csv",
    cycleYear: 2022,
    electionDate: "2022-11-08",
    note: "47 Senate and 71 House of Delegates contests (141 delegate seats).",
  },
  { id: "md-2026-general-state-senator-results-html", url: "https://elections.maryland.gov/elections/2026/general_results/gen_results_2026_5.html", path: "data/source/rapid/state-general/md/2026-general-state-senator-results.html", cycleYear: 2026, electionDate: "2026-11-03", note: "Official results page for State Senator: all 47 Senate contests." },
  { id: "md-2026-general-house-of-delegates-results-html", url: "https://elections.maryland.gov/elections/2026/general_results/gen_results_2026_6.html", path: "data/source/rapid/state-general/md/2026-general-house-of-delegates-results.html", cycleYear: 2026, electionDate: "2026-11-03", note: "Official results page for House of Delegates: all 71 House contests (141 delegate seats)." },
];

const fail = (code: string): never => { throw new Error(`MARYLAND_GENERAL_${code}`); };
const integer = (value: string): number => { const trimmed = value.trim().replace(/,/g, ""); return trimmed === "" ? 0 : /^\d+$/.test(trimmed) ? Number(trimmed) : fail(`INTEGER_INVALID:${value}`); };
const unpad = (value: string): string => value.trim().replace(/^0+(?=\d)/, "");

function parse(bytes: Buffer): RawGeneralContest[] {
  const table = parseCsv(bytes.toString("utf8").replace(/^﻿/, ""));
  const header = table[0]!.map((cell) => cell.trim());
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const countyCol = column("County"), officeCol = column("Office Name"), districtCol = column("Office District"), nameCol = column("Candidate Name"), partyCol = column("Party"), winnerCol = column("Winner"), writeInCol = column("Write-In?");
  // One column per geographic piece: whole districts ("3") and House subdistricts ("1A"); a Senate district spans its subdistricts.
  const districtColumns = header.map((name, index) => [name.replace(/^Legislative District /, ""), index] as const).filter(([, index]) => header[index]!.startsWith("Legislative District "));
  if (districtColumns.length === 0) fail("DISTRICT_COLUMNS_MISSING");
  const belongs = (piece: string, chamber: "upper" | "lower", district: string): boolean => chamber === "lower" ? piece === district : piece.replace(/[A-C]$/, "") === district;
  const contests = new Map<string, { chamber: "upper" | "lower"; district: string; winners: number; candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] }>();
  for (const row of table.slice(1)) {
    if (row[countyCol]!.trim() !== "00") continue;
    const office = row[officeCol]!.trim();
    if (office !== "State Senator" && office !== "House of Delegates") continue;
    const chamber = office === "State Senator" ? "upper" as const : "lower" as const;
    const district = unpad(row[districtCol]!);
    const key = `${chamber}|${district}`;
    const entry = contests.get(key) ?? { chamber, district, winners: 0, candidates: [] };
    const writeIn = row[writeInCol]!.trim() === "Y";
    let votes = 0;
    for (const [piece, index] of districtColumns) {
      const value = integer(row[index] ?? "");
      if (value > 0 && !belongs(piece, chamber, district)) fail(`VOTES_OUTSIDE_DISTRICT:${chamber}:${district}:${piece}`);
      votes += value;
    }
    entry.candidates.push({ name: row[nameCol]!.trim(), rawParty: row[partyCol]!.trim(), votes, writeIn });
    if (!writeIn && row[winnerCol]!.trim() === "Y") entry.winners += 1;
    contests.set(key, entry);
  }
  return [...contests.values()].map(({ winners, ...entry }) => {
    if (winners < 1 || winners > 3 || (entry.chamber === "upper" && winners !== 1)) fail(`WINNERS_INVALID:${entry.chamber}:${entry.district}:${winners}`);
    return { ...entry, seats: winners };
  });
}

const text = (html: string): string => html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** One official results page per office (2026): `<h3>` district headings, each followed by its candidate table. */
function parseResultsPage(html: string): RawGeneralContest[] {
  if (!/<h1>\s*Official \d{4} [^<]*General Election Results/.test(html)) fail("PAGE_NOT_OFFICIAL");
  const office = text(/<h2>([^<]*)<\/h2>/.exec(html)?.[1] ?? "");
  const chamber = office === "State Senator" ? "upper" as const : office === "House of Delegates" ? "lower" as const : fail(`OFFICE_UNKNOWN:${office}`);
  return html.split("<h3>").slice(1).map((block) => {
    const district = (/^District (\d+[A-C]?)<\/h3>/.exec(block) ?? fail(`DISTRICT_INVALID:${block.slice(0, 40)}`))[1]!;
    const seats = Number((/<h4>Vote for (?:up to )?(\d+)\b/.exec(block) ?? fail(`VOTE_FOR_MISSING:${district}`))[1]);
    let winners = 0, sum = 0, total = -1;
    const candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] = [];
    for (const [, nameCell, partyCell, rest] of block.matchAll(/<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>([\s\S]*?)<\/tr>/g)) {
      const numbers = [...rest!.matchAll(/<td class="alignRight">([\s\S]*?)<\/td>/g)].map(([, cell]) => text(cell!));
      if (numbers.length < 2) fail(`ROW_INVALID:${district}`);
      const votes = integer(numbers[numbers.length - 2]!), name = text(nameCell!);
      if (name === "Totals") { total = votes; continue; }
      const writeIn = name === "Other Write-Ins" || /\(Write-In\)$/.test(name);
      if (nameCell!.includes("check.gif")) winners += writeIn ? fail(`WRITE_IN_WINNER:${district}`) : 1;
      candidates.push({ name: name.replace(/\s*\(Write-In\)$/, ""), rawParty: text(partyCell!), votes, writeIn });
      sum += votes;
    }
    if (total !== sum) fail(`TOTAL_MISMATCH:${chamber}:${district}:${total}:${sum}`);
    if (seats < 1 || seats > 3 || (chamber === "upper" && seats !== 1) || winners !== seats) fail(`WINNERS_INVALID:${chamber}:${district}:${seats}:${winners}`);
    return { chamber, district, seats, candidates };
  });
}

export const MARYLAND_GENERAL: StateGeneralAdapter = {
  stateCode: "MD",
  authority: "Maryland State Board of Elections, 2022 general election legislative breakdown and 2026 official results pages",
  sources: SOURCES,
  expectedContests: { "md-2022-general-legislative-breakdown-csv": 118, "md-2026-general-state-senator-results-html": 47, "md-2026-general-house-of-delegates-results-html": 71 },
  parse: (bytes, source) => source.path.endsWith(".html") ? parseResultsPage(bytes.toString("utf8")) : parse(bytes),
};
