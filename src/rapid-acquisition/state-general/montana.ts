import { readWorkbookSheet } from "../intake/workbook";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Montana Secretary of State, general election precinct-by-precinct
 * workbooks (one row per candidate per precinct). Races read "STATE
 * REPRESENTATIVE DISTRICT 70" and "STATE SENATOR DISTRICT 35"; the 2022 file
 * also has two "... UNEXPIRED TERM" Senate races. Column layouts differ by
 * year and are located by header. All 100 House districts are elected every
 * two years; Senate terms are four years, half each cycle, so 2022 supplies
 * the districts not on the 2024 ballot. Write-ins are not in these files.
 *
 * 2026: the precinct workbook sits behind a download path that refuses this
 * network, so 2026 reads the legislative canvass PDF (the "Legislative" file,
 * wpfd file 78072, under the 2026 General canvass on
 * sosmt.gov/elections/results; its preview copy is the one path this network
 * may fetch), from its pdftotext layout extract. It prints one block per
 * district ("HD 01", "SD 08"): one row per candidate with the party, the
 * county figures and a total, and only the surname under it (long surnames
 * wrap or are clipped, and two are misspelt). Full names come from the
 * Secretary of State's results service candidate list: each canvass candidate
 * is matched to the one listed candidate of the same office, district and
 * party whose surname the printed one matches, and every listed candidate must
 * be used once. Write-ins are in a separate canvass and are not read, as in
 * earlier cycles.
 */
const LEGISLATIVE_2026 = "mt-2026-general-legislative-canvass-pdf", CANDIDATES_2026 = "mt-2026-general-candidate-list-json";
const SOURCES: readonly StateGeneralSource[] = [
  { id: LEGISLATIVE_2026, url: "https://sosmt.gov/wp-content/uploads/wpfd/preview_files/2026-General-Election-Report-State-Canvass-Legislative(6d13c2f44f841673e9097c2137cf6def).pdf", path: "data/source/rapid/state-general/mt/2026-general-legislative-canvass.pdf", cycleYear: 2026, electionDate: "2026-11-03", note: "2026 legislative general election canvass (State Board of Canvassers): 100 House and 25 Senate contests, surnames only.", pdfLayoutExtract: true },
  { id: CANDIDATES_2026, url: "https://esersws.mt.gov/ResultsAjax.svc/GetCandidates?ElectionType=General&ElectionID=0", path: "data/source/rapid/state-general/mt/2026-general-candidates-20261204.json", cycleYear: 2026, electionDate: "2026-11-03", note: "The Secretary of State's 2026 general candidate list (full names), read only to name the canvass candidates; fetched 2026-12-04." },
  { id: "mt-2024-general-precinct-by-precinct-workbook", url: "https://sosmt.gov/docs/32/results/66992/2024_general_precinct_by_precinct", path: "data/source/rapid/state-general/mt/2024-general-precinct-by-precinct.xlsx", cycleYear: 2024, electionDate: "2024-11-05", note: "100 House and 25 Senate contests." },
  { id: "mt-2022-general-precinct-by-precinct-workbook", url: "https://sosmt.gov/docs/32/results/66993/2022_general_precinct_by_precinct", path: "data/source/rapid/state-general/mt/2022-general-precinct-by-precinct.xlsx", cycleYear: 2022, electionDate: "2022-11-08", note: "100 House (superseded by 2024) and 27 Senate contests, two for unexpired terms." },
];

const fail = (code: string): never => { throw new Error(`MONTANA_GENERAL_${code}`); };
const integer = (value: string): number => { const trimmed = value.trim(); return trimmed === "" ? 0 : /^\d+$/.test(trimmed) ? Number(trimmed) : fail(`INTEGER_INVALID:${value}`); };

const letters = (value: string): string => value.toUpperCase().replace(/[^A-Z]/g, "");
const PARTIES: Readonly<Record<string, string>> = { Democrat: "Democratic", Republican: "Republican", Libertarian: "Libertarian", Independent: "Independent", Green: "Green" };
const SUFFIX = /\s+(JR|SR|II|III|IV)\.?$/;
type Listed = { name: string; used: boolean };
/** Surnames the 2026 canvass misprints, by office, party and printed text: the list's spelling is the candidate's. */
const MISPRINTED: Readonly<Record<string, string>> = { "STATE REPRESENTATIVE DISTRICT 71|Republican|NORDWICH": "NORDWICK", "STATE SENATOR DISTRICT 12|Republican|NIKOLAKAOS": "NIKOLAKAKOS" };

/**
 * The listed full name ends in the printed surname; or one part of a hyphenated or wrapped printed surname is the
 * listed family name ("ZINN" / "BRITTAIN" for STACY ZINN); or the printed surname is the start of the listed family
 * name, which the report clips to its cell ("BOGDENRIC" / "HARD" for BOGDEN-RICHARDS).
 */
const surnameMatches = (listedName: string, printed: string): boolean => {
  const name = listedName.replace(SUFFIX, "");
  if (letters(name).endsWith(letters(printed))) return true;
  const family = letters(name.split(" ").at(-1) ?? "");
  return family.startsWith(letters(printed)) || printed.includes("-") && printed.split("-").some((part) => part !== "" && part === family);
};

/** The 2026 candidate list's legislative candidates, grouped by office title and party ("STATE SENATOR DISTRICT 8|Democratic"). */
function listedCandidates(bytes: Buffer): Map<string, Listed[]> {
  const groups = new Map<string, Listed[]>();
  for (const row of (JSON.parse(bytes.toString("utf8")) as { d: { Party: string; desc: string; name: string }[] }).d) {
    if (!/^STATE (REPRESENTATIVE|SENATOR) DISTRICT \d+$/.test(row.desc)) continue;
    const key = `${row.desc}|${PARTIES[row.Party] ?? fail(`LIST_PARTY:${row.desc}:${row.Party}`)}`;
    groups.set(key, [...(groups.get(key) ?? []), { name: row.name.replace(/\s+/g, " ").trim(), used: false }]);
  }
  return groups;
}

const PAGE_FURNITURE = /MONTANA SECRETARY OF STATE|LEGISLATIVE GENERAL ELECTION CANVASS|^\s*\d+ of \d+\s*$/;

/** The legislative canvass: per district, one party row (county figures, total) per candidate, the surname under it. */
function parseCanvass(text: string, listed: Map<string, Listed[]>): RawGeneralContest[] {
  if (!/2026 LEGISLATIVE GENERAL ELECTION CANVASS/.test(text)) fail("CANVASS_TITLE_MISSING");
  const contests: RawGeneralContest[] = [];
  let block: { chamber: "HD" | "SD"; district: string; rows: { party: string; votes: number; surname: string }[] } | null = null;
  let row: { party: string; votes: number; surname: string } | null = null;
  const close = () => {
    if (!block) return;
    const desc = `STATE ${block.chamber === "HD" ? "REPRESENTATIVE" : "SENATOR"} DISTRICT ${block.district}`;
    const candidates = block.rows.map((entry) => {
      const group = listed.get(`${desc}|${entry.party}`) ?? fail(`NOT_LISTED:${desc}:${entry.party}`);
      if (entry.surname === "") fail(`SURNAME_MISSING:${desc}:${entry.party}`);
      const printed = MISPRINTED[`${desc}|${entry.party}|${entry.surname}`] ?? entry.surname;
      const found = group.filter((listedEntry) => !listedEntry.used && surnameMatches(listedEntry.name, printed));
      if (found.length !== 1) fail(`NAME_${found.length === 0 ? "UNMATCHED" : "AMBIGUOUS"}:${desc}:${entry.party}:${entry.surname}`);
      found[0]!.used = true;
      return { name: found[0]!.name, rawParty: entry.party, votes: entry.votes };
    });
    contests.push({ chamber: block.chamber === "HD" ? "lower" : "upper", district: block.district, candidates });
  };
  for (const line of text.split("\n").filter((entry) => !PAGE_FURNITURE.test(entry))) {
    const head = line.match(/^\s+(HD|SD) (\d+)\s+Total\s*$/);
    if (head) { close(); block = { chamber: head[1] as "HD" | "SD", district: String(Number(head[2])), rows: [] }; row = null; continue; }
    if (!block) { if (line.trim() !== "") fail(`OUTSIDE_BLOCK:${line.trim()}`); continue; }
    const party = line.match(/^(Democratic|Republican|Libertarian|Independent|Green)\s+(\d[\d ]*)$/);
    if (party) {
      const figures = party[2]!.trim().split(/\s+/).map(Number), total = figures.at(-1)!;
      if (figures.length < 2 || figures.slice(0, -1).reduce((sum, value) => sum + value, 0) !== total) fail(`SUM:${block.chamber}${block.district}:${line.trim()}`);
      row = { party: party[1]!, votes: total, surname: "" };
      block.rows.push(row);
      continue;
    }
    if (line.trim() === "") { row = null; continue; }
    // Lines before the first party row name the counties; lines after one carry its surname, wrapped. Wrapped
    // lines are kept apart with a hyphen, since a wrap can drop the printed one ("ZINN" / "BRITTAIN").
    if (row) row.surname += `${row.surname === "" ? "" : "-"}${line.trim().toUpperCase().replace(/[^A-Z-]/g, "")}`;
  }
  close();
  const unused = [...listed.entries()].flatMap(([key, group]) => group.filter((entry) => !entry.used).map((entry) => `${key}:${entry.name}`));
  if (unused.length > 0) fail(`LISTED_UNUSED:${unused.join(",")}`);
  return contests;
}

function parseWorkbook(bytes: Buffer): RawGeneralContest[] {
  const sheet = readWorkbookSheet(bytes, "Sheet1");
  const header = Array.from({ length: sheet.maxColumn }, (_value, index) => sheet.at(index + 1, 1));
  const find = (...names: string[]): number => { const index = header.findIndex((name) => names.includes(name)); return index >= 0 ? index + 1 : fail(`COLUMN_MISSING:${names.join("|")}`); };
  const raceCol = find("Race Name"), partyCol = find("Party"), votesCol = find("Votes"), lastCol = find("Last Name");
  const ballotCol = header.indexOf("Name On Ballot") + 1, firstCol = header.indexOf("First Name") + 1;
  const contests = new Map<string, { chamber: "upper" | "lower"; district: string; candidates: Map<string, { name: string; rawParty: string; votes: number }> }>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const race = sheet.at(raceCol, row).replace(/\s+/g, " ").trim();
    const match = race.match(/^STATE (REPRESENTATIVE|SENATOR) DISTRICT (\d+)(?: UNEXPIRED TERM)?$/);
    if (!match) continue;
    const entry = contests.get(race) ?? { chamber: match[1] === "SENATOR" ? "upper" as const : "lower" as const, district: match[2]!, candidates: new Map() };
    const name = (ballotCol > 0 ? sheet.at(ballotCol, row) : `${firstCol > 0 ? sheet.at(firstCol, row) : ""} ${sheet.at(lastCol, row)}`).replace(/\s+/g, " ").trim();
    const rawParty = sheet.at(partyCol, row).trim();
    const candidate = entry.candidates.get(`${name}|${rawParty}`) ?? { name, rawParty, votes: 0 };
    candidate.votes += integer(sheet.at(votesCol, row));
    entry.candidates.set(`${name}|${rawParty}`, candidate);
    contests.set(race, entry);
  }
  return [...contests.values()].map((entry) => ({ chamber: entry.chamber, district: entry.district, candidates: [...entry.candidates.values()] }));
}

export const MONTANA_GENERAL: StateGeneralAdapter = {
  stateCode: "MT",
  authority: "Montana Secretary of State, general election precinct results",
  sources: SOURCES,
  expectedContests: { [LEGISLATIVE_2026]: 125, [CANDIDATES_2026]: 0, "mt-2024-general-precinct-by-precinct-workbook": 125, "mt-2022-general-precinct-by-precinct-workbook": 127 },
  parse: (bytes, source, readSource) => source.id === CANDIDATES_2026 ? [] : source.id === LEGISLATIVE_2026 ? parseCanvass(bytes.toString("utf8"), listedCandidates(readSource(CANDIDATES_2026))) : parseWorkbook(bytes),
};
