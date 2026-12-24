import { readWorkbookSheet } from "../intake/workbook";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Georgia Secretary of State, certified 2024 general election "Total Votes"
 * workbook (results.sos.ga.gov, isOfficialResults). One row per candidate per
 * contest plus a "Total Votes" row; party is a column and also embedded in the
 * ballot name ("Ben Watson (I) (Rep)", where "(I)" marks the incumbent).
 * State Senate districts 1–56 and State House districts 1–180 were all on
 * the ballot. No write-in or blank rows exist in this sheet.
 *
 * The certified 2026 workbook has the same layout and again carries all 56
 * Senate and 180 House districts. Contests on Gwinnett County's bilingual
 * ballot have a Spanish title after a slash ("State Senate - District 5/
 * Senador Estatal del Distrito 5"); the district is read from the English part.
 *
 * House District 151 went to a runoff on December 1, 2026. The runoff workbook
 * only settles who won: its leader is recorded as that contest's winner, and
 * the district's margin stays the November one.
 */
const RUNOFF_2026 = "ga-2026-general-runoff-total-votes-workbook";
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "ga-2024-general-total-votes-workbook",
    url: "https://results.sos.ga.gov/cdn/results/09378a07-e6cf-4f66-be7c-ca4aa534f99a/Total%20Votes%20Results_3675bf50-5eeb-4407-b538-c04b909ccd08.xlsx",
    path: "data/source/rapid/state-general/ga/2024-general-total-votes.xlsx",
    cycleYear: 2024,
    electionDate: "2024-11-05",
    note: "Certified statewide totals for every contest; both chambers.",
  },
  {
    id: "ga-2026-general-total-votes-workbook",
    url: "https://results.sos.ga.gov/cdn/results/09378a07-e6cf-4f66-be7c-ca4aa534f99a/Total%20Votes%20Results_b4156d6b-fdd0-46b8-885a-2cb1b8c0349b.xlsx",
    path: "data/source/rapid/state-general/ga/2026-general-total-votes.xlsx",
    cycleYear: 2026,
    electionDate: "2026-11-03",
    note: "Certified statewide totals for every contest; both chambers, 56 Senate and 180 House contests. House District 151 had no majority and went to the December 1, 2026 runoff, which this file does not carry.",
  },
  {
    id: RUNOFF_2026,
    url: "https://results.sos.ga.gov/cdn/results/09378a07-e6cf-4f66-be7c-ca4aa534f99a/Total%20Votes%20Results_2df9711a-a7d3-4430-b762-4d14b7388bc1.xlsx",
    path: "data/source/rapid/state-general/ga/2026-general-runoff-total-votes.xlsx",
    cycleYear: 2026,
    electionDate: "2026-12-01",
    note: "House District 151 runoff, December 1, 2026, official results. Names the winner of the November contest; its vote totals are not read.",
  },
];

const fail = (code: string): never => { throw new Error(`GEORGIA_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);

function parse(bytes: Buffer): RawGeneralContest[] {
  const sheet = readWorkbookSheet(bytes, "Total Votes");
  const headers = ["Office Name", "Contest ID", "Ballot Name", "Choice ID", "Party", "Total"];
  headers.forEach((header, index) => { if (sheet.at(index + 1, 1) !== header) fail(`HEADER_INVALID:${header}`); });
  const groups = new Map<string, { office: string; rows: string[][] }>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const fields = headers.map((_header, index) => sheet.at(index + 1, row));
    const office = fields[0]!;
    if (!/^State (Senate|House of Representatives) - District \d+(?:\/ .+)?$/.test(office)) continue;
    const key = `${office}\0${fields[1]}`;
    const group = groups.get(key) ?? { office, rows: [] };
    group.rows.push(fields);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const chamber = group.office.startsWith("State Senate") ? "upper" as const : "lower" as const;
    const district = group.office.match(/ - District (\d+)/)![1]!;
    const totalRows = group.rows.filter((row) => row[2] === "Total Votes");
    if (totalRows.length !== 1) fail(`TOTAL_ROW_INVALID:${group.office}`);
    const candidates = group.rows.filter((row) => row[2] !== "Total Votes").map((row) => {
      const name = row[2]!.replace(/\s*\((?:I|Rep|Dem|Lib|Grn|Ind)\)/g, "").trim();
      return { name, rawParty: row[4]!, votes: integer(row[5]!) };
    });
    if (candidates.reduce((sum, candidate) => sum + candidate.votes, 0) !== integer(totalRows[0]![5]!)) fail(`TOTAL_MISMATCH:${group.office}`);
    return { chamber, district, candidates };
  });
}

export const GEORGIA_GENERAL: StateGeneralAdapter = {
  stateCode: "GA",
  authority: "Georgia Secretary of State, certified 2024 general election results",
  sources: SOURCES,
  expectedContests: { "ga-2024-general-total-votes-workbook": 236, "ga-2026-general-total-votes-workbook": 236, [RUNOFF_2026]: 0 },
  parse: (bytes, source, readSource) => {
    if (source.id === RUNOFF_2026) return [];
    const contests = parse(bytes);
    if (source.cycleYear !== 2026) return contests;
    const runoffs = new Map(parse(readSource(RUNOFF_2026)).map((contest) => [`${contest.chamber}|${contest.district}`, contest]));
    return contests.map((contest) => {
      const runoff = runoffs.get(`${contest.chamber}|${contest.district}`);
      return runoff ? { ...contest, winners: [[...runoff.candidates].sort((left, right) => right.votes! - left.votes!)[0]!.name] } : contest;
    });
  },
};
