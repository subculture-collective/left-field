import { gunzipSync } from "node:zlib";

import { readWorkbookSheet } from "./intake/workbook";
import { readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";

/**
 * Union elections at private workplaces, from the National Labor Relations
 * Board's own reports of cases closed each month and year.
 *
 * The union is counted as the winner when the Board certified it, and
 * otherwise when it got more votes than were cast against it. The second half
 * matters for the hundred or so votes on joining an existing unit, which the
 * Board reports as a "certification of results" whichever way they went.
 * Polls on ending a union-shop clause (UD cases) are left out.
 */
export const UNION_ELECTIONS = {
  manifestId: "nlrb-union-elections-upstream-manifest",
  rowsId: "nlrb-union-elections",
  directory: "data/source/union-elections",
  page: "https://www.nlrb.gov/reports/agency-performance/election-reports",
} as const;
export const UNION_ELECTIONS_HEADER = "CASE|KIND|HELD|CLOSED|STATE|CITY|EMPLOYER|UNION|ELIGIBLE|FOR|AGAINST|WON";

/** RC: workers or a union asked for the vote. RM: the employer did. RD: workers asked to end the union. */
export type ElectionKind = "RC" | "RM" | "RD";
export interface UnionElection {
  readonly caseNumber: string; readonly kind: ElectionKind;
  /** ISO dates. A few reports leave out the day of the vote. */
  readonly held: string | null; readonly closed: string;
  readonly stateCode: string; readonly city: string; readonly employer: string;
  /** The certified union, or every union on the ballot. */
  readonly union: string;
  readonly eligible: number; readonly votesFor: number; readonly votesAgainst: number; readonly won: boolean;
}

const fail = (code: string): never => { throw new Error(`UNION_ELECTIONS_${code}`); };
const isoFromSerial = (value: string): string | null => { if (!value) return null; if (!/^\d{5}(?:\.\d+)?$/.test(value)) return fail(`DATE:${value}`); return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(value)) * 86_400_000).toISOString().slice(0, 10); };
const count = (value: string): number => value === "" ? 0 : /^\d+(?:\.0+)?$/.test(value) ? Number(value) : fail(`COUNT:${value}`);
const tidy = (value: string): string => value.replace(/\|/g, "/").replace(/\s+/g, " ").trim();

export interface ElectionReport { readonly elections: readonly UnionElection[]; /** What the Board's own summary table counts. */ readonly stated: number }
/** One of the Board's monthly or yearly workbooks. Each of its tables starts with a "Region" row that names the columns. */
export function parseElectionReport(bytes: Buffer, sheetName: string): ElectionReport {
  const sheet = readWorkbookSheet(bytes, sheetName), elections: UnionElection[] = [];
  let columns = new Map<string, number>(), stated = 0;
  for (let row = 1; row <= sheet.maxRow; row++) {
    const first = sheet.at(1, row);
    if (first === "Total Elections") { stated = count(sheet.at(2, row)); continue; }
    if (first === "Region") { columns = new Map(); for (let column = 1; column <= sheet.maxColumn; column++) { const name = sheet.at(column, row); if (name && !columns.has(name)) columns.set(name, column); } continue; }
    const cell = (...names: readonly string[]): string => { const column = names.map((name) => columns.get(name)).find((at) => at !== undefined); return column === undefined ? "" : tidy(sheet.at(column, row)); };
    const caseNumber = cell("Case Number");
    if (!/^\d{2}-[A-Z]{2}-\d+$/.test(caseNumber)) continue;
    const kind = cell("Case Type");
    if (kind === "UD") continue;
    if (kind !== "RC" && kind !== "RM" && kind !== "RD") fail(`KIND:${caseNumber}:${kind}`);
    const unions = [cell("Labor Org 1 Name"), cell("Labor Org 2 Name"), cell("Labor Org3", "Labor Org 3 Name")].filter(Boolean);
    const votesFor = count(cell("Votes for Labor Org 1")) + count(cell("Votes for Labor Org 2")) + count(cell("Votes For Labor Org3", "Votes for Labor Org 3")), votesAgainst = count(cell("Valid Votes Against"));
    const certified = cell("Cert of Rep (Win)") === "WON", refused = cell("Cert of Results (Loss)") === "LOSS";
    if (!certified && !refused) fail(`RESULT:${caseNumber}`);
    const won = certified && !refused ? true : votesFor > votesAgainst;
    elections.push({ caseNumber, kind: kind as ElectionKind, held: isoFromSerial(cell("Election Held Date")), closed: isoFromSerial(cell("Closed Date")) ?? fail(`CLOSED:${caseNumber}`), stateCode: cell("Dispute Unit State"), city: cell("Dispute Unit City"), employer: cell("Case Name"), union: (won ? cell("Union To Certify") : "") || unions.join(" / "), eligible: count(cell("Num Eligible Voters")), votesFor, votesAgainst, won });
  }
  return { elections, stated };
}

const order = (left: UnionElection, right: UnionElection): number => left.closed.localeCompare(right.closed) || left.caseNumber.localeCompare(right.caseNumber) || right.eligible - left.eligible;
const lineOf = (row: UnionElection): string => [row.caseNumber, row.kind, row.held ?? "", row.closed, row.stateCode, row.city, row.employer, row.union, row.eligible, row.votesFor, row.votesAgainst, row.won ? 1 : 0].join("|");
export const unionElectionsText = (rows: readonly UnionElection[]): string => `${[UNION_ELECTIONS_HEADER, ...[...rows].sort(order).map(lineOf)].join("\n")}\n`;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function parseUnionElections(text: string): readonly UnionElection[] {
  const [header, ...lines] = text.trimEnd().split("\n");
  if (header !== UNION_ELECTIONS_HEADER) fail("HEADER");
  return lines.map((line) => {
    const cells = line.split("|") as [string, string, string, string, string, string, string, string, string, string, string, string];
    const [caseNumber, kind, held, closed, stateCode, city, employer, union, eligible, votesFor, votesAgainst, won] = cells;
    if (cells.length !== 12 || !["RC", "RM", "RD"].includes(kind) || (held && !DAY.test(held)) || !DAY.test(closed) || !/^[A-Z]{2}$/.test(stateCode) || !/^[01]$/.test(won)) fail(`ROW:${caseNumber}`);
    return { caseNumber, kind: kind as ElectionKind, held: held || null, closed, stateCode, city, employer, union, eligible: count(eligible), votesFor: count(votesFor), votesAgainst: count(votesAgainst), won: won === "1" };
  });
}
export const readUnionElections = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): readonly UnionElection[] => parseUnionElections(gunzipSync(readRetainedSource(lock, UNION_ELECTIONS.rowsId, root).bytes).toString("utf8"));
