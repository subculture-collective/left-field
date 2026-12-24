import type { StateGeneralSource } from "../state-legislative-general-results";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Mississippi Secretary of State, official recapitulation of the March 10, 2026 federal primary, one PDF per
 * party. No state office or legislative seat was on the 2026 ballot; the file covers U.S. Senate and the four
 * House districts. Unopposed candidates are printed.
 *
 * Each candidate row runs across county-column pages; only the last page of a sweep has a TOTAL column, and its
 * last figure is the statewide total. A candidate row that overflows into a later sweep with no office heading
 * (the Democratic file prints Jeffrey Hulum III, 4th District, on pages 9-17) belongs to the last office heading
 * seen, so the office carries across pages. No contest went to the April 7 runoff: the Secretary of State lists
 * no 2026 runoff results.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "ms-2026-primary-republican-recap-pdf", url: "https://www.sos.ms.gov/content/documents/elections/2026/republican%20primary%202026.pdf", path: "data/source/rapid/state-primary/ms/2026-primary-republican-recap.pdf", cycleYear: 2026, electionDate: "2026-03-10", note: "Official Republican recapitulation: U.S. Senate and House.", pdfLayoutExtract: true },
  { id: "ms-2026-primary-democratic-recap-pdf", url: "https://www.sos.ms.gov/content/documents/elections/2026/Recap%20report%20Democratic%20Primary%202026.pdf", path: "data/source/rapid/state-primary/ms/2026-primary-democratic-recap.pdf", cycleYear: 2026, electionDate: "2026-03-10", note: "Official Democratic recapitulation: U.S. Senate and House.", pdfLayoutExtract: true },
];

const fail = (code: string): never => { throw new Error(`MISSISSIPPI_PRIMARY_${code}`); };

function parse(bytes: Buffer, source: StateGeneralSource): RawPrimaryContest[] {
  const party = source.id.includes("republican") ? "Republican" : "Democrat";
  const contests = new Map<string, { base: Pick<RawPrimaryContest, "office" | "district">; totals: Map<string, number> }>();
  let office: string | null = null;
  for (const page of bytes.toString("utf8").split("\f")) {
    const totalPage = /\bTOTAL\s*$/m.test(page);
    for (const line of page.split(/\r?\n/)) {
      if (/^\s*United States-Senate\s*$/.test(line)) { office = "senate"; continue; }
      const house = line.match(/^\s*US House Of Rep (\d+)-\d+(?:st|nd|rd|th) Congressional\s*$/);
      if (house) { office = String(Number(house[1])); continue; }
      const row = line.match(/^(\S.*?)\s{2,}(Republican|Democrat)\s{2,}(.+)$/);
      if (!row) continue;
      if (row[2] !== party) fail(`PARTY:${source.id}:${row[1]}`);
      if (office === null) fail(`ROW_BEFORE_OFFICE:${source.id}:${row[1]}`);
      const key = office!;
      const entry = contests.get(key) ?? { base: key === "senate" ? { office: "us_senate" as const, district: null } : { office: "us_house" as const, district: key }, totals: new Map<string, number>() };
      contests.set(key, entry);
      const name = row[1]!.trim();
      if (!totalPage) { if (!entry.totals.has(name)) entry.totals.set(name, -1); continue; }
      const last = row[3]!.trim().split(/\s+/).at(-1)!;
      if (!/^\d+$/.test(last)) fail(`TOTAL:${source.id}:${name}`);
      if ((entry.totals.get(name) ?? -1) >= 0) fail(`DUPLICATE_TOTAL:${source.id}:${name}`);
      entry.totals.set(name, Number(last));
    }
  }
  return [...contests.values()].map(({ base, totals }) => ({
    ...base, rawParty: party,
    candidates: [...totals].map(([name, votes]) => (votes < 0 ? fail(`TOTAL_MISSING:${source.id}:${name}`) : { name, votes })),
  }));
}

export const MISSISSIPPI_PRIMARY: StatePrimaryAdapter = {
  stateCode: "MS",
  authority: "Mississippi Secretary of State, official recapitulation of the 2026 federal primary",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { "ms-2026-primary-republican-recap-pdf": 5, "ms-2026-primary-democratic-recap-pdf": 5 },
  parse: (bytes, source) => parse(bytes, source),
};

/**
 * Mississippi Secretary of State, the August 8, 2023 primaries for all 52 Senate and 122 House seats, which sit until
 * January 2028. The first round is the official statewide recapitulation, one PDF per party, laid out like the 2026
 * one; every candidate's county figures are added up and must equal the printed total. Unopposed candidates are
 * printed, so a party with no contest in a district had no candidate there. The Democratic PDF holds the same report
 * twice; both copies are read and must agree. (The file named "Certified Results" prints zeros for all of Hinds
 * County and is not used.)
 *
 * A nomination takes a majority. Six went to the August 29 runoff, for which the state publishes only each county's
 * signed recapitulation, as a scan. The build reads a reviewed transcription beside each scan (PDF page, district,
 * candidate, county total): every total was read from the page image and equals the sum of its precinct cells. A
 * district in more than one county is the sum of its counties' sheets, read under the first of them.
 */
const RECAP_2023 = "https://www.sos.ms.gov/elections/electionResults/";
const runoffScan = (party: "Democratic" | "Republican", county: string, districts: string): StateGeneralSource => ({
  id: `ms-2023-primary-runoff-${party.toLowerCase()}-${county.toLowerCase()}-pdf`, url: `${RECAP_2023}2023${party}PrimaryRunoff/${county}.pdf`,
  path: `data/source/rapid/state-primary/ms/2023-primary-runoff-${party.toLowerCase()}-${county.toLowerCase()}.pdf`,
  cycleYear: 2023, electionDate: "2023-08-29", note: `${county} County's signed recapitulation of the ${party} runoff: House ${districts}.`, transcription: true,
});
const LEGISLATIVE_2023: readonly StateGeneralSource[] = [
  { id: "ms-2023-primary-democratic-recap-pdf", url: `${RECAP_2023}2023DemocraticPrimary/2023%20Democratic%20Primary%20Official%20Results%202.pdf`, path: "data/source/rapid/state-primary/ms/2023-primary-democratic-recap.pdf", cycleYear: 2023, electionDate: "2023-08-08", note: "Official Democratic recapitulation; the legislative contests are read.", pdfLayoutExtract: true },
  { id: "ms-2023-primary-republican-recap-pdf", url: `${RECAP_2023}2023RepublicanPrimary/2023%20Republican%20Primary%20Official%20Results.pdf`, path: "data/source/rapid/state-primary/ms/2023-primary-republican-recap.pdf", cycleYear: 2023, electionDate: "2023-08-08", note: "Official Republican recapitulation; the legislative contests are read.", pdfLayoutExtract: true },
  runoffScan("Democratic", "Hinds", "66, 69 and 72"), runoffScan("Democratic", "Madison", "72"),
  runoffScan("Republican", "Alcorn", "2"), runoffScan("Republican", "George", "105"), runoffScan("Republican", "Greene", "105"), runoffScan("Republican", "Perry", "105"), runoffScan("Republican", "Harrison", "115"),
];

function parseRecap2023(report: string, source: StateGeneralSource): RawPrimaryContest[] {
  const party = source.id.includes("republican") ? "Republican" : "Democrat";
  const contests = new Map<string, { base: Pick<RawPrimaryContest, "office" | "district">; votes: Map<string, { sum: number; total: number | null }> }>();
  // Each set of county pages prints the whole ballot again and ends in a page with the TOTAL column. An office whose
  // candidates run over a page keeps no heading there, so it carries from the same place in the pages before.
  let office = "", carried = "";
  for (const page of report.split("\f")) {
    const totalPage = /\bTOTAL\s*$/m.test(page);
    office = carried;
    for (const line of page.split(/\r?\n/)) {
      const heading = line.match(/^\s+(State Of Mississippi|State Senate \d+|State House Of Rep \d+|District Attorney \d+|Public Service Commissioner|Transportation Commissioner)-\S/);
      if (heading) { office = heading[1]!; continue; }
      const row = line.match(/^(\S.*?)\s{2,}(Republican|Democrat)\s{2,}(.+)$/);
      if (!row) continue;
      if (row[2] !== party) fail(`PARTY:${source.id}:${row[1]}`);
      if (office === "") fail(`ROW_BEFORE_OFFICE:${source.id}:${row[1]}`);
      const seat = office.match(/^State (Senate|House Of Rep) (\d+)$/);
      if (!seat) continue;
      const entry = contests.get(office) ?? { base: { office: seat[1] === "Senate" ? "state_upper" as const : "state_lower" as const, district: String(Number(seat[2])) }, votes: new Map() };
      contests.set(office, entry);
      const name = row[1]!.trim(), cells = row[3]!.trim().split(/\s+/), votes = entry.votes.get(name) ?? { sum: 0, total: null };
      entry.votes.set(name, votes);
      if (totalPage) {
        if (votes.total !== null) fail(`DUPLICATE_TOTAL:${source.id}:${office}:${name}`);
        votes.total = Number(cells.pop());
      }
      // "X": the office was not on that county's ballot.
      for (const cell of cells) if (cell !== "X") votes.sum += /^\d+$/.test(cell) ? Number(cell) : fail(`CELL:${source.id}:${office}:${name}:${cell}`);
    }
    if (totalPage) carried = office;
  }
  return [...contests].map(([key, { base, votes }]) => ({
    ...base, rawParty: party,
    candidates: [...votes].map(([name, { sum, total }]) => (sum === total ? { name, votes: total } : fail(`TOTAL_MISMATCH:${source.id}:${key}:${name}:${sum}:${total}`))),
  }));
}

function parse2023(bytes: Buffer, source: StateGeneralSource, readSource: (sourceId: string) => Buffer): RawPrimaryContest[] {
  if (!source.transcription) {
    // Every copy of the report opens with its own "Page : 1".
    const copies = bytes.toString("utf8").split(/(?<=\f)(?=[^\f]*Page : 1\s*\f)/).filter((copy) => /\bTOTAL\s*$/m.test(copy)).map((copy) => parseRecap2023(copy, source));
    if (copies.some((copy) => JSON.stringify(copy) !== JSON.stringify(copies[0]))) fail(`COPIES_DIFFER:${source.id}`);
    return copies[0] ?? fail(`EMPTY:${source.id}`);
  }
  const party = source.id.includes("republican") ? "Republican" : "Democrat";
  const rowsOf = (file: Buffer): { district: string; name: string; votes: number }[] => file.toString("utf8").trim().split("\n").slice(1).map((line) => {
    const [, district, name, votes] = line.split("\t");
    return district && name && /^\d+$/.test(votes ?? "") ? { district, name, votes: Number(votes) } : fail(`TRANSCRIPTION_ROW:${source.id}:${line}`);
  });
  const sheets = LEGISLATIVE_2023.filter((sheet) => sheet.transcription && sheet.id.includes("republican") === (party === "Republican")).map((sheet) => ({ id: sheet.id, rows: rowsOf(readSource(sheet.id)) }));
  return [...new Set(rowsOf(bytes).map(({ district }) => district))]
    .filter((district) => sheets.find(({ rows }) => rows.some((row) => row.district === district))!.id === source.id)
    .map((district) => {
      const votes = new Map<string, number>();
      for (const row of sheets.flatMap(({ rows }) => rows).filter((one) => one.district === district)) votes.set(row.name, (votes.get(row.name) ?? 0) + row.votes);
      return { office: "state_lower" as const, district, rawParty: party, stage: "runoff" as const, candidates: [...votes].map(([name, total]) => ({ name, votes: total })) };
    });
}

export const MISSISSIPPI_LEGISLATIVE_PRIMARY: StatePrimaryAdapter = {
  stateCode: "MS",
  authority: "Mississippi Secretary of State, official recapitulations of the 2023 primary and runoff",
  system: "partisan",
  sources: LEGISLATIVE_2023,
  expectedContests: {
    "ms-2023-primary-democratic-recap-pdf": 73, "ms-2023-primary-republican-recap-pdf": 125,
    "ms-2023-primary-runoff-democratic-hinds-pdf": 3, "ms-2023-primary-runoff-democratic-madison-pdf": 0,
    "ms-2023-primary-runoff-republican-alcorn-pdf": 1, "ms-2023-primary-runoff-republican-george-pdf": 1, "ms-2023-primary-runoff-republican-greene-pdf": 0, "ms-2023-primary-runoff-republican-perry-pdf": 0, "ms-2023-primary-runoff-republican-harrison-pdf": 1,
  },
  parse: parse2023,
};
