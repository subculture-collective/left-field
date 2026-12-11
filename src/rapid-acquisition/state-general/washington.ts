import { readWorkbookSheet } from "../intake/workbook";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";

/**
 * Washington Secretary of State, results export (results.vote.wa.gov),
 * legislative file: one statewide-total row per candidate. Each district
 * elects a State Senator and two State Representatives, Pos. 1 and Pos. 2,
 * as separate contests; the score layer matches a holder to their position
 * by name. Senate terms are four years (half the districts each cycle), so
 * the 2022 file supplies the Senate districts not on the 2024 ballot.
 *
 * For 2026 the CSV export is not published; results are on the state results
 * site (results.votewa.gov), whose "All Results Excel" report has a "Summary
 * Results" sheet with one statewide-total row per candidate for every contest
 * on the ballot. Only the legislative contests are read; the "Ballots Cast",
 * "Over Votes" and "Under Votes" rows are not candidates. The report's file
 * name changes with each publish, so a reissue arrives at a new URL. The
 * Secretary of State certified the canvass on 2026-12-03; its signed canvass
 * (multi-county contests only) matches this report. All 98 House positions
 * and the 24 Senate districts last elected in 2022 (not district 27, a 2022
 * special) were on the ballot. Legislative District 25 Pos. 2, 80 votes
 * apart, went to a Pierce County hand recount on 2026-12-04, certified
 * 2026-12-07; these are its county-certified totals from before the recount,
 * which took one vote from the winner (Strickling 28,543). On 2026-12-11 the
 * state report still carried 28,544, so the one vote is not read.
 *
 * Washington's top-two general records a party preference, e.g.
 * "(Prefers Democratic Party)"; the preference is mapped to a caucus family.
 * WRITE-IN rows are write-ins. Race names vary in case between years.
 */
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "wa-2026-general-all-results-xlsx",
    url: "https://results.votewa.gov/cdn/results/01000000-f977-1a83-1ed4-08ddd69e9e69/All%20Results_c15a4bca-9546-4d20-883b-37a12377a4f9.xlsx",
    path: "data/source/rapid/state-general/wa/2026-general-all-results.xlsx",
    cycleYear: 2026,
    electionDate: "2026-11-03",
    note: "Official results (the Secretary of State certified the canvass on December 3, 2026; published December 4), All Results Excel report: 98 House position contests and 24 Senate contests. LD 25 Pos. 2 carries the county-certified totals from before its December 4 hand recount.",
  },
  {
    id: "wa-2024-general-legislative-csv",
    url: "https://results.vote.wa.gov/results/20241105/export/20241105_Legislative.csv",
    path: "data/source/rapid/state-general/wa/2024-general-legislative.csv",
    cycleYear: 2024,
    electionDate: "2024-11-05",
    note: "98 House position contests and 25 Senate contests.",
  },
  {
    id: "wa-2022-general-legislative-csv",
    url: "https://results.vote.wa.gov/results/20221108/export/20221108_Legislative.csv",
    path: "data/source/rapid/state-general/wa/2022-general-legislative.csv",
    cycleYear: 2022,
    electionDate: "2022-11-08",
    note: "98 House position contests (superseded by 2024) and 25 Senate contests.",
  },
];

const fail = (code: string): never => { throw new Error(`WASHINGTON_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);
const NOT_CANDIDATES = new Set(["Ballots Cast", "Over Votes", "Under Votes"]);

/** "(Prefers Democratic Party)" → "Democratic"; "(States No Party Preference)" → "No Party Preference". */
export const washingtonPreference = (value: string): string =>
  value.trim().replace(/^\((?:Prefers|States)\s+/i, "").replace(/\s+Party\)$/i, "").replace(/\)$/, "").trim();

function caucusOf(preference: string): "Democratic" | "Republican" | undefined {
  const key = preference.toLowerCase();
  if (key === "democratic" || key === "democrat") return "Democratic";
  if (key === "republican" || key === "gop") return "Republican";
  return undefined;
}

type Contest = { chamber: "upper" | "lower"; district: string; position?: string; candidates: { name: string; rawParty: string; party?: "Democratic" | "Republican" | "Independent" | "Other"; votes: number; writeIn: boolean }[] };

function addRow(contests: Map<string, Contest>, raceText: string, candidate: string, party: string, votes: number): void {
  const race = raceText.toUpperCase().replace(/\s+/g, " ").trim();
  const match = race.match(/^LEGISLATIVE DISTRICT (\d+) - STATE (SENATOR|REPRESENTATIVE POS\. ([12]))$/);
  if (!match) fail(`RACE_UNRECOGNIZED:${raceText}`);
  const key = race;
  const entry = contests.get(key) ?? { chamber: match![2] === "SENATOR" ? "upper" as const : "lower" as const, district: match![1]!, ...(match![3] ? { position: match![3] } : {}), candidates: [] };
  const name = candidate.trim(), writeIn = name.toUpperCase() === "WRITE-IN";
  const preference = writeIn ? "" : washingtonPreference(party);
  const caucus = caucusOf(preference);
  entry.candidates.push({ name: writeIn ? "Write-In" : name, rawParty: preference, ...(caucus ? { party: caucus } : preference === "" || /^no party/i.test(preference) || /^independent$/i.test(preference) ? { party: "Independent" as const } : { party: "Other" as const }), votes, writeIn });
  contests.set(key, entry);
}

function parseCsvExport(bytes: Buffer): RawGeneralContest[] {
  const table = parseCsv(bytes.toString("utf8").replace(/^﻿/, ""));
  const header = table[0] ?? fail("EMPTY");
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const raceCol = column("Race"), nameCol = column("Candidate"), partyCol = column("Party"), votesCol = column("Votes");
  const contests = new Map<string, Contest>();
  for (const row of table.slice(1)) addRow(contests, row[raceCol]!, row[nameCol]!, row[partyCol]!, integer(row[votesCol]!));
  return [...contests.values()];
}

/** "All Results Excel" report: Office Name, Contest ID, Ballot Name, Choice ID, Party, Total. */
function parseAllResultsWorkbook(bytes: Buffer): RawGeneralContest[] {
  const sheet = readWorkbookSheet(bytes, "Summary Results");
  if (["Office Name", "Contest ID", "Ballot Name", "Choice ID", "Party", "Total"].some((label, index) => sheet.at(index + 1, 1) !== label)) fail("HEADER");
  const contests = new Map<string, Contest>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const office = sheet.at(1, row);
    if (!/^legislative district\b/i.test(office.trim())) continue;
    const name = sheet.at(3, row);
    if (NOT_CANDIDATES.has(name)) continue;
    addRow(contests, office, name, sheet.at(5, row), integer(sheet.at(6, row)));
  }
  return [...contests.values()];
}

export const WASHINGTON_GENERAL: StateGeneralAdapter = {
  stateCode: "WA",
  authority: "Washington Secretary of State, general election results export",
  sources: SOURCES,
  expectedContests: { "wa-2026-general-all-results-xlsx": 122, "wa-2024-general-legislative-csv": 123, "wa-2022-general-legislative-csv": 123 },
  parse: (bytes, source) => source.path.endsWith(".xlsx") ? parseAllResultsWorkbook(bytes) : parseCsvExport(bytes),
};
