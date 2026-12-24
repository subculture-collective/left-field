import { unzipSync } from "fflate";

import { LOUISIANA_CANDIDATES } from "./candidate-contacts";
import type { StateGeneralSource } from "./state-legislative-general-results";
import { parseCsv } from "./state-legislative-roster";

/**
 * Louisiana's October 14, 2023 legislative ballot. Every party runs on it together, and a majority wins the seat; only
 * where nobody has one do the first two meet again in November. A candidate nobody files against is declared elected
 * and is not on the ballot at all. So of 144 seats, 68 had one candidate, 56 were won in October and 20 went to the
 * November 18 runoff.
 *
 * Two official files say which: the results workbook, and the Secretary of State's candidate list for the same
 * election, whose `Outcome` column marks the unopposed and those who withdrew or were disqualified. Every seat must be
 * on the list, and every remaining candidate of a contested seat must be in the workbook under the same name.
 */
export const LOUISIANA_OCTOBER_WORKBOOK: StateGeneralSource = {
  id: "la-2023-october-results-workbook", url: "https://s3-us-west-2.amazonaws.com/mediaresults.sos.la.gov/HumanReadableElectionResults/20231014/Election+Results+(10-14-2023).xlsx",
  path: "data/source/rapid/state-general/la/2023-october-results.xlsx", cycleYear: 2023, electionDate: "2023-10-14", note: "Official results of the October 14, 2023 election, every party on one ballot: 76 legislative contests.",
};
/** The office ids are the Secretary of State's own for this election: 105 House and 39 Senate districts. */
const OFFICE_IDS = Array.from({ length: 144 }, (_, index) => 64564 + index).join(",");
export const LOUISIANA_OCTOBER_CANDIDATES: StateGeneralSource = {
  id: "la-2023-october-candidates-csv", url: "https://voterportal.sos.la.gov/CandidateInquiry/StatewideCandidate/Export", postBody: `electionId=325&officeIds=${encodeURIComponent(OFFICE_IDS)}&electionDate=10%2F14%2F2023`,
  path: "data/source/rapid/state-general/la/2023-october-candidates.csv", cycleYear: 2023, electionDate: "2023-10-14", note: "Secretary of State candidate list for the October 14, 2023 election, state legislature: party and outcome, including the 68 candidates declared elected unopposed. The list also prints each candidate's address, phone and email, so only a copy without them is kept.",
  withoutAddresses: LOUISIANA_CANDIDATES.blank,
};

export interface LouisianaOctoberContest {
  readonly chamber: "lower" | "upper";
  readonly district: string;
  /** `runoff`: nobody had a majority, so the first two met again in November. */
  readonly outcome: "unopposed" | "majority" | "runoff";
  /** Votes are null for a candidate elected unopposed, who was not on the ballot. */
  readonly candidates: readonly Readonly<{ name: string; party: string; votes: number | null }>[];
}

const fail = (code: string): never => { throw new Error(`LOUISIANA_${code}`); };
const decode = (text: string): string => text.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Rows of a results workbook's first sheet as arrays of cell text. The XML uses an `x:` namespace prefix the shared
 * workbook reader does not handle; cells carry no references, so position is column order.
 */
export function louisianaSheetRows(bytes: Buffer): string[][] {
  const files = unzipSync(new Uint8Array(bytes));
  const xml = Buffer.from(files["xl/worksheets/sheet1.xml"] ?? fail("SHEET1_MISSING")).toString("utf8");
  if (!xml.includes("<x:sheetData>")) fail("SHEET_SHAPE");
  return [...xml.matchAll(/<x:row\b[^>]*?(?:\/>|>([\s\S]*?)<\/x:row>)/g)].map((row) =>
    [...(row[1] ?? "").matchAll(/<x:c\b[^>]*?(?:\/>|>([\s\S]*?)<\/x:c>)/g)].map((cell) => decode(cell[1]?.match(/<x:(?:t|v)>([\s\S]*?)<\/x:(?:t|v)>/)?.[1] ?? "").trim()));
}

/** The contest whose heading is at `index`: a row of "Name (PARTY)" columns, a "Total Votes" row, then one row per parish, which must add up to it. */
export function louisianaContest(rows: readonly (readonly string[])[], index: number): { name: string; party: string; votes: number }[] {
  const where = rows[index]![0]!, names = rows[index + 1]!, totals = rows[index + 2]!;
  if (totals[0] !== "Total Votes") fail(`TOTAL_ROW:${where}`);
  return names.flatMap((label, column) => {
    if (column === 0 || label === "") return [];
    const match = label.match(/^(.+) \(([A-Z]+)\)$/) ?? fail(`CANDIDATE:${where}:${label}`), total = totals[column] ?? "";
    if (!/^\d+$/.test(total)) fail(`TOTAL:${where}:${label}`);
    let sum = 0;
    for (let row = index + 3; row < rows.length && (rows[row]![0] ?? "") !== ""; row++) {
      const value = rows[row]![column] ?? "";
      sum += /^\d+$/.test(value) ? Number(value) : fail(`PARISH_VOTES:${where}:${label}:${row}`);
    }
    return sum === Number(total) ? [{ name: match[1]!, party: match[2]!, votes: sum }] : fail(`RECONCILIATION:${where}:${label}`);
  });
}

const chamberOf = (office: string): "lower" | "upper" => office === "State Senator" ? "upper" : office === "State Representative" ? "lower" : fail(`OFFICE:${office}`);

/** The two files differ in quote marks and in the comma before "Jr." */
const namesOf = (candidates: readonly Readonly<{ name: string }>[]): string => candidates.map(({ name }) => name.replace(/[,'"]/g, "")).sort().join("|");

/** Reads both files; `list` is the retained copy without addresses. */
export function louisianaOctoberContests(workbook: Buffer, list: Buffer): LouisianaOctoberContest[] {
  const rows = louisianaSheetRows(workbook), counted = new Map<string, ReturnType<typeof louisianaContest>>();
  rows.forEach((row, index) => {
    const heading = row[0]?.match(/^(State Senator|State Representative) --\s*(\d+)(?:st|nd|rd|th) (?:Senatorial|Representative) District$/);
    if (heading) counted.set(`${chamberOf(heading[1]!)}|${heading[2]}`, louisianaContest(rows, index));
  });
  const [header, ...lines] = parseCsv(list.toString("utf8").replace(/^\uFEFF/, "")), at = (name: string): number => header!.indexOf(name) >= 0 ? header!.indexOf(name) : fail(`LIST_COLUMN:${name}`);
  const office = at("OfficeTitle"), seat = at("OfficeTitleDescription"), parts = [at("BallotFirstName"), at("BallotLastName"), at("BallotSuffix")], party = at("Party"), outcome = at("Outcome");
  const listed = new Map<string, { name: string; party: string; unopposed: boolean }[]>();
  for (const line of lines) {
    const district = line[seat]!.match(/^(\d+)(?:st|nd|rd|th) (?:Senatorial|Representative) District$/)?.[1] ?? fail(`LIST_DISTRICT:${line[seat]}`), key = `${chamberOf(line[office]!)}|${district}`;
    const standing = listed.get(key) ?? [];
    listed.set(key, standing);
    if (["Withdrew", "Other/Disq"].includes(line[outcome]!)) continue;
    if (!["", "Unopposed"].includes(line[outcome]!)) fail(`LIST_OUTCOME:${key}:${line[outcome]}`);
    // The list has a nickname in single quotes, the workbook in double ones.
    const name = parts.map((column) => line[column]!.trim()).filter(Boolean).join(" ").replace(/(^|\s)'(\S[^']*)'(?=\s|$)/g, "$1\"$2\"");
    standing.push({ name, party: line[party]!, unopposed: line[outcome] === "Unopposed" });
  }
  const contests = [...listed].map(([key, standing]): LouisianaOctoberContest => {
    const [chamber, district] = key.split("|") as ["lower" | "upper", string], votes = counted.get(key);
    if (!votes) return standing.length === 1 && standing[0]!.unopposed ? { chamber, district, outcome: "unopposed", candidates: [{ name: standing[0]!.name, party: standing[0]!.party, votes: null }] } : fail(`NOT_COUNTED:${key}`);
    const onBallot = namesOf(votes), filed = namesOf(standing);
    if (onBallot !== filed || standing.some(({ unopposed }) => unopposed)) fail(`CANDIDATES_DIFFER:${key}:${onBallot}:${filed}`);
    const total = votes.reduce((sum, candidate) => sum + candidate.votes, 0), most = Math.max(...votes.map((candidate) => candidate.votes));
    return { chamber, district, outcome: most * 2 > total ? "majority" : "runoff", candidates: votes };
  });
  for (const key of counted.keys()) if (!listed.has(key)) fail(`NOT_LISTED:${key}`);
  return contests;
}
