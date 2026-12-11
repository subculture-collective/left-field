import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";

/**
 * Alaska Division of Elections, official general election results.
 *
 * Alaska has used ranked-choice general elections since 2022. Both files give
 * first-choice totals only, so the baseline for an Alaska seat is the
 * first-round margin, not the final-round result; in the handful of
 * contests that went to later rounds the two can differ. Where the
 * first-choice leader lost the final round, the official "RCV Detailed
 * Report" for that contest is retained too, and the winner it names is
 * recorded on the contest. In 2026 that is House District 30 and Senate
 * District M, of the twelve contests no candidate won outright.
 *
 * - 2026: "GA_ENR_Precinct_State_of_Alaska.csv", the 2024 layout under a new
 *   name and directory (enr/26GENR/results). All 40 House districts and the
 *   ten odd-lettered Senate districts (A, C, ... S). It is the canvass
 *   certified on 2026-11-23; the recounts of House Districts 6, 29 and 30
 *   finished by 2026-12-02 are published only as PDFs and moved no candidate
 *   by more than five votes, so their totals are not read.
 * - 2024: "ENRbyPrecinct.csv", one row per candidate per precinct or counting
 *   group ("District 16 - Absentee"), summed per candidate. All 40 House
 *   districts and the ten even-lettered Senate districts (B, D, ... T).
 * - 2022: "ElectionSummaryReportRPT.xml", a report-server export with one
 *   ContestIdGroup per contest; each candidate block carries the name, the
 *   party (Textbox14) and the total (vot8). Read only for the odd-lettered
 *   Senate districts (A, C, ... S), which were not on the 2024 ballot.
 *
 * Senate districts are letters, as in the roster. Party codes include NON
 * (nonpartisan) and UND (undeclared); write-ins appear only in 2022, since
 * the precinct files leave them out.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "ak-2026-general-enr-by-precinct-csv", url: "https://www.elections.alaska.gov/enr/26GENR/results/GA_ENR_Precinct_State_of_Alaska.csv", path: "data/source/rapid/state-general/ak/2026-general-enr-by-precinct.csv", cycleYear: 2026, electionDate: "2026-11-03", note: "40 House and 10 odd-lettered Senate contests, first-choice totals." },
  { id: "ak-2026-general-house-30-rcv-recount-pdf", url: "https://www.elections.alaska.gov/enr/26GENR/results/HD30%20Recount.pdf", path: "data/source/rapid/state-general/ak/2026-general-house-30-rcv-recount.pdf", cycleYear: 2026, electionDate: "2026-11-03", note: "Names the House District 30 winner after the final round and recount; its vote totals are not read.", pdfLayoutExtract: true },
  { id: "ak-2026-general-senate-m-rcv-pdf", url: "https://www.elections.alaska.gov/enr/26GENR/results/RCV-SenM.pdf", path: "data/source/rapid/state-general/ak/2026-general-senate-m-rcv.pdf", cycleYear: 2026, electionDate: "2026-11-03", note: "Names the Senate District M winner after the final round; its vote totals are not read.", pdfLayoutExtract: true },
  { id: "ak-2024-general-enr-by-precinct-csv", url: "https://www.elections.alaska.gov/results/24GENR/ENRbyPrecinct.csv", path: "data/source/rapid/state-general/ak/2024-general-enr-by-precinct.csv", cycleYear: 2024, electionDate: "2024-11-05", note: "40 House and 10 even-lettered Senate contests, first-choice totals." },
  { id: "ak-2022-general-summary-xml", url: "https://elections.alaska.gov/results/22GENR/ElectionSummaryReportRPT.xml", path: "data/source/rapid/state-general/ak/2022-general-summary.xml", cycleYear: 2022, electionDate: "2022-11-08", note: "Read only for the 10 odd-lettered Senate contests, first-choice totals." },
];

const ODD_LETTERS = new Set(["A", "C", "E", "G", "I", "K", "M", "O", "Q", "S"]);
const fail = (code: string): never => { throw new Error(`ALASKA_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value.trim()) ? Number(value.trim()) : fail(`INTEGER_INVALID:${value}`);
const decode = (value: string): string => value.replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'");
/** "Sheldon, Mike" becomes "Mike Sheldon". */
const displayName = (value: string): string => { const [last, first] = value.split(",").map((part) => part.trim()); return first ? `${first} ${last}` : value.trim(); };

function parse2024(bytes: Buffer): RawGeneralContest[] {
  const table = parseCsv(bytes.toString("utf8"));
  const header = table[0] ?? fail("EMPTY");
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const contestCol = column("Contest_title"), nameCol = column("candidate_name"), partyCol = column("Party_Code"), votesCol = column("total_votes");
  const contests = new Map<string, { chamber: "upper" | "lower"; district: string; candidates: Map<string, { name: string; rawParty: string; votes: number }> }>();
  for (const row of table.slice(1)) {
    const title = row[contestCol]!.trim();
    const match = title.match(/^(House|Senate) District ([0-9]+|[A-T])$/);
    if (!match) continue;
    const entry = contests.get(title) ?? { chamber: match[1] === "Senate" ? "upper" as const : "lower" as const, district: match[2]!, candidates: new Map() };
    const name = row[nameCol]!.trim(), rawParty = row[partyCol]!.trim();
    const candidate = entry.candidates.get(`${name}|${rawParty}`) ?? { name, rawParty, votes: 0 };
    candidate.votes += integer(row[votesCol]!);
    entry.candidates.set(`${name}|${rawParty}`, candidate);
    contests.set(title, entry);
  }
  return [...contests.values()].map((entry) => ({ chamber: entry.chamber, district: entry.district, candidates: [...entry.candidates.values()] }));
}

function parse2022(bytes: Buffer): RawGeneralContest[] {
  const xml = bytes.toString("utf8").replace(/^﻿/, "");
  const contests: RawGeneralContest[] = [];
  for (const group of xml.matchAll(/<ContestIdGroup contestId="Senate District ([A-T])\s*">([\s\S]*?)<\/ContestIdGroup>/g)) {
    const district = group[1]!;
    if (!ODD_LETTERS.has(district)) continue;
    const candidates = [...group[2]!.matchAll(/<candidateNameTextBox4 candidateNameTextBox4="([^"]*)">\s*<Textbox2 Textbox2="Party" Textbox14="([^"]*)" \/>[\s\S]*?<Textbox13 vot8="(\d+)"/g)].map((match) => {
      const raw = decode(match[1]!).trim(), writeIn = /^write-?in$/i.test(raw);
      return { name: writeIn ? "Write-in" : displayName(raw), rawParty: writeIn ? "" : match[2]!.trim(), votes: integer(match[3]!), writeIn };
    });
    if (candidates.length === 0) fail(`NO_CANDIDATES:${district}`);
    contests.push({ chamber: "upper", district, candidates });
  }
  return contests;
}

const FINAL_ROUNDS_2026: readonly string[] = ["ak-2026-general-house-30-rcv-recount-pdf", "ak-2026-general-senate-m-rcv-pdf"];

/** The district and winner an RCV Detailed Report names. */
function parseFinalRound(bytes: Buffer): Readonly<{ key: string; winner: string }> {
  const text = bytes.toString("utf8");
  const title = text.match(/^(House|Senate) District ([0-9]+|[A-T])\s*$/m) ?? fail("FINAL_ROUND_TITLE");
  const elected = [...text.matchAll(/^(.+) is elected because /gm)];
  if (elected.length !== 1 || !/^Official results\s*$/m.test(text)) fail(`FINAL_ROUND_WINNER:${title[0].trim()}`);
  return { key: `${title[1] === "Senate" ? "upper" : "lower"}|${title[2]}`, winner: elected[0]![1]!.trim() };
}

function parse2026(bytes: Buffer, readSource: (sourceId: string) => Buffer): RawGeneralContest[] {
  const winners = new Map(FINAL_ROUNDS_2026.map((id) => { const report = parseFinalRound(readSource(id)); return [report.key, report.winner] as const; }));
  const contests = parse2024(bytes).map((contest) => {
    const key = `${contest.chamber}|${contest.district}`, winner = winners.get(key);
    winners.delete(key);
    return winner === undefined ? contest : { ...contest, winners: [winner] };
  });
  if (winners.size > 0) fail(`FINAL_ROUND_UNMATCHED:${[...winners.keys()].join(",")}`);
  return contests;
}

export const ALASKA_GENERAL: StateGeneralAdapter = {
  stateCode: "AK",
  authority: "Alaska Division of Elections, official general election results (first-choice totals)",
  sources: SOURCES,
  expectedContests: { "ak-2026-general-enr-by-precinct-csv": 50, "ak-2026-general-house-30-rcv-recount-pdf": 0, "ak-2026-general-senate-m-rcv-pdf": 0, "ak-2024-general-enr-by-precinct-csv": 50, "ak-2022-general-summary-xml": 10 },
  // Dispatch on the file format, so a later ENRbyPrecinct.csv parses like 2024 without a code change.
  parse: (bytes, source, readSource) => FINAL_ROUNDS_2026.includes(source.id) ? [] : source.path.endsWith(".csv") ? (source.cycleYear === 2026 ? parse2026(bytes, readSource) : parse2024(bytes)) : source.path.endsWith(".xml") ? parse2022(bytes) : fail(`FORMAT_UNKNOWN:${source.id}`),
};
