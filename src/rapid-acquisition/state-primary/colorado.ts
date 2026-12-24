import { COLORADO_ABSTRACT, COLORADO_PRIMARY_PAGE } from "../candidate-contacts";
import { readWorkbookSheet } from "../intake/workbook";
import { assignWords, count } from "../state-general/layout-columns";
import type { StateGeneralSource } from "../state-legislative-general-results";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Colorado Secretary of State, official results of the June 30, 2026 primary:
 * one workbook row per office, party, candidate and county. Unopposed
 * candidates are printed, so every party that fielded a candidate has a
 * contest. Votes are summed over counties per candidate.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "co-2026-primary-state-results-xlsx", url: "https://www.coloradosos.gov/pubs/elections/Results/2026/2026PrimaryElectionStateResults.xlsx", path: "data/source/rapid/state-primary/co/2026-primary-state-results.xlsx", cycleYear: 2026, electionDate: "2026-06-30", note: "Every office, party and county; the state results workbook published after the canvass." },
];

const fail = (code: string): never => { throw new Error(`COLORADO_PRIMARY_${code}`); };

const officeOf = (raw: string): Pick<RawPrimaryContest, "office" | "district"> | null => {
  if (raw === "United States Senator") return { office: "us_senate", district: null };
  if (raw === "Governor") return { office: "governor", district: null };
  const match = raw.match(/^(United States Representative|State Senator|State Representative) - District (\d+)$/);
  if (!match) return null;
  return { office: match[1] === "United States Representative" ? "us_house" : match[1] === "State Senator" ? "state_upper" : "state_lower", district: match[2]! };
};

function parse(bytes: Buffer): RawPrimaryContest[] {
  const sheet = readWorkbookSheet(bytes, "2026PrimaryElectionStateResults");
  if (["Office", "Party", "Candidate Name", "County", "Total Votes"].some((label, index) => sheet.at(index + 1, 1) !== label)) fail("HEADER");
  const contests = new Map<string, { base: Pick<RawPrimaryContest, "office" | "district">; party: string; votes: Map<string, number>; totals: Map<string, number> }>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const office = officeOf(sheet.at(1, row));
    if (!office) continue;
    const party = sheet.at(2, row).replace(/ Party$/, ""), label = sheet.at(3, row), county = sheet.at(4, row), votes = sheet.at(5, row);
    if (!/^\d+$/.test(votes)) fail(`VOTES:${row}`);
    const key = `${sheet.at(1, row)}|${party}`;
    const entry = contests.get(key) ?? { base: office, party, votes: new Map<string, number>(), totals: new Map<string, number>() };
    // Each candidate's county rows are followed by a "<name> Total Votes" row with a blank county. A few county
    // rows also leave the county blank (State Senate 7), so only the label tells the two apart.
    const total = label.match(/^(.+) Total Votes$/);
    if (total) {
      if (county !== "") fail(`TOTAL_WITH_COUNTY:${row}`);
      entry.totals.set(total[1]!, Number(votes));
    } else entry.votes.set(label, (entry.votes.get(label) ?? 0) + Number(votes));
    contests.set(key, entry);
  }
  return [...contests.values()].map(({ base, party, votes, totals }) => {
    for (const [name, count] of totals) if (votes.get(name) !== count) fail(`TOTAL_MISMATCH:${base.office}:${base.district}:${party}:${name}`);
    return { ...base, rawParty: party, candidates: [...votes].map(([name, count]) => ({ name, votes: count })) };
  });
}

export const COLORADO_PRIMARY: StatePrimaryAdapter = {
  stateCode: "CO",
  authority: "Colorado Secretary of State, official primary results",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { "co-2026-primary-state-results-xlsx": 178 },
  parse: (bytes) => parse(bytes),
};

/**
 * Colorado Secretary of State, the June 25, 2024 primary as printed in the 2023-2024 Biennial Abstract of Votes
 * Cast (its "Primary Election Results - June 25, 2024" pages), read from the pdftotext layout extract. The abstract
 * prints one table per office and party ballot, county rows over candidate columns and a "Total" row; unopposed
 * candidates are printed. Only the 31 State Senator tables are read: Colorado's other parties held no 2024
 * primary for the Senate. The Secretary of State publishes no workbook for this primary. The page is a table of
 * two-line headers, so a header word goes under the column whose cell centre (between the previous column's right
 * edge and its own) is nearest, and every county row must add up to its total and every column to the Total row.
 * It does not mark nominees, and it prints no write-in lines for these contests.
 */
const ABSTRACT_2024 = "co-2024-primary-biennial-abstract-pdf";
const SENATE_2024: StateGeneralSource[] = [{
  id: ABSTRACT_2024, url: "https://www.coloradosos.gov/pubs/elections/Results/2024/2024BiennialAbstract.pdf", path: "data/source/rapid/state-primary/co/2024-biennial-abstract.pdf", cycleYear: 2024, electionDate: "2024-06-25",
  note: "2023-2024 Biennial Abstract of Votes Cast, linked from the Secretary of State's results archive page; its June 25, 2024 primary pages hold the 31 State Senator tables, Democratic and Republican.", pdfLayoutExtract: true, withoutAddresses: COLORADO_ABSTRACT.blank,
}];

const BALLOTS: Readonly<Record<string, string>> = { Democratic: "DEM", Republican: "REP" };
const LABEL_EDGE = 12;

function parseAbstract(bytes: Buffer): RawPrimaryContest[] {
  const lines = bytes.toString("utf8").split("\n");
  const contests: RawPrimaryContest[] = [];
  let primary = false, ballot: string | null = null;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (/Election Results - /.test(line)) primary = line.trim() === COLORADO_PRIMARY_PAGE;
    ballot = line.match(/^\s*(\w+) Party Ballot\s*$/)?.[1] ?? ballot;
    const district = primary ? line.match(/^ {4}State Senator - District (\d+)\s*$/)?.[1] : undefined;
    if (!district) continue;
    const party = ballot === null ? fail("BALLOT_MISSING") : BALLOTS[ballot] === undefined ? fail(`BALLOT_UNKNOWN:${ballot}`) : ballot, marker = `(${BALLOTS[party]})`;
    const header: string[] = [];
    let at = index + 1;
    while (!/^\S.*?\s{2,}\d[\d,]*(\s+\d[\d,]*)*\s*$/.test(lines[at] ?? fail(`HEADER_END:${district}`))) header.push(lines[at++]!);
    const rows: { label: string; figures: number[] }[] = [];
    for (; /^\S.*?\s{2,}\d/.test(lines[at] ?? ""); at++) {
      const match = lines[at]!.match(/^(\S.*?)\s{2,}(\d[\d,]*(?:\s+\d[\d,]*)*)\s*$/) ?? fail(`ROW:${district}:${lines[at]}`);
      rows.push({ label: match[1]!, figures: match[2]!.split(/\s+/).map((figure) => count(figure) ?? fail(`FIGURE:${district}:${figure}`)) });
      if (match[1] === "Total") break;
    }
    const total = rows[rows.length - 1];
    if (total?.label !== "Total" || header[0]?.startsWith("County") !== true) fail(`TABLE:${district}:${party}`);
    const columns = total.figures.length, edges = [...lines[at]!.matchAll(/\d[\d,]*/g)].map((match) => match.index! + match[0].length);
    const anchors = edges.map((edge, column) => ((column === 0 ? LABEL_EDGE : edges[column - 1]!) + edge) / 2);
    const words = header.map((row, rowIndex) => assignWords(anchors, rowIndex === 0 ? row.replace(/^County/, "      ") : row));
    const names = anchors.map((_, column) => words.map((row) => row[column]!).filter(Boolean).join(" "));
    if (names[columns - 1] !== "Total") fail(`TOTAL_HEADER:${district}:${party}`);
    const candidates = names.slice(0, columns - 1).map((text, column) => {
      if (!text.endsWith(marker) || text.indexOf("(") !== text.length - marker.length) fail(`CANDIDATE_HEADER:${district}:${party}:${text}`);
      return { name: text.slice(0, -marker.length).trim(), votes: total.figures[column]! };
    });
    const sum = (figures: readonly number[]): number => figures.reduce((all, one) => all + one, 0);
    for (const row of rows.slice(0, -1)) if (sum(row.figures.slice(0, -1)) !== row.figures[columns - 1]) fail(`ROW_SUM:${district}:${party}:${row.label}`);
    for (let column = 0; column < columns; column++) if (sum(rows.slice(0, -1).map((row) => row.figures[column]!)) !== total.figures[column]) fail(`COLUMN_SUM:${district}:${party}:${column}`);
    if (rows.some((row) => row.figures.length !== columns)) fail(`COLUMNS:${district}:${party}`);
    contests.push({ office: "state_upper", district, rawParty: party, candidates });
    index = at;
  }
  return contests;
}

/** Read into `state-primary-results-2023-2025-v1`, never into the 2026 package. */
export const COLORADO_SENATE_2024_PRIMARY: StatePrimaryAdapter = {
  stateCode: "CO",
  authority: "Colorado Secretary of State, abstract of votes cast",
  system: "partisan",
  sources: SENATE_2024,
  expectedContests: { [ABSTRACT_2024]: 31 },
  parse: parseAbstract,
};
