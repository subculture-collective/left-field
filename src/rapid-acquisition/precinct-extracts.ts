import { gunzipSync } from "node:zlib";

import { readRetainedSource, type SourceLock } from "./intake/source-lock";
import { isCandidateRow, type PrecinctOffice, type PrecinctRow } from "./precinct-vote-allocation";

/**
 * Precinct returns kept to fill what MIT's files leave out: only the rows for
 * president, governor and the legislature, as the source prints them, in one
 * tab-separated file for each state and election. `retain-precinct-extracts.ts`
 * makes them from the files named here.
 *
 * North Carolina's file replaces MIT's 2024 one: it counts early and absentee
 * votes in the voter's own precinct, where MIT's counts them for whole
 * counties. The others only show which district a precinct votes in, for seats
 * with no race on the 2024 or 2022 ballot, so how their votes were counted
 * does not matter.
 */
export type ExtractUse = "ballots_2024" | "other_year";
export interface PrecinctExtract {
  readonly id: string;
  readonly stateCode: string;
  readonly election: string;
  readonly use: ExtractUse;
  readonly path: string;
  readonly url: string;
  readonly publisher: string;
  /** Files at the source, when it has one for each county: a folder and what their names end in. */
  readonly files: { readonly repository: string; readonly commit: string; readonly pattern: string } | null;
}

const DIRECTORY = "data/source/rapid/district-presidential-2024";
const openElections = (stateCode: string, commit: string, election: string, kind: string, folder: string, pattern: string): PrecinctExtract => {
  const state = stateCode.toLowerCase(), repository = `openelections/openelections-data-${state}`;
  return {
    id: `openelections-${state}-${election}-${kind}-precinct-extract`, stateCode, election, use: "other_year",
    path: `${DIRECTORY}/${state}/${election}-${kind}-precinct-extract.tsv.gz`, url: `https://github.com/${repository}/tree/${commit}/${folder}`,
    publisher: "OpenElections", files: { repository, commit, pattern },
  };
};

export const PRECINCT_EXTRACTS: readonly PrecinctExtract[] = [
  {
    id: "nc-2024-general-precinct-sort-extract", stateCode: "NC", election: "2024-11-05", use: "ballots_2024", path: `${DIRECTORY}/nc/2024-11-05-general-precinct-sort-extract.tsv.gz`,
    url: "https://s3.amazonaws.com/dl.ncsbe.gov/ENRS/2024_11_05/results_precinct_sort/STATEWIDE_PRECINCT_SORT.txt", publisher: "North Carolina State Board of Elections", files: null,
  },
  openElections("AL", "e75af582f297bcda7c8c9a8c42f8be6825f0a26c", "2026-11-03", "general", "2026", "^2026/.*20261103__al__general.*precinct\\.csv$"),
  openElections("IN", "39c7616faf621ec2d04cddbb1f893092f8807fbe", "2026-11-03", "general", "2026/counties", "^2026/counties/20261103__in__general__.*precinct\\.csv$"),
  openElections("MI", "eb841b402b153a0f731923c9c06df0bda305c081", "2022-11-08", "general", "2022", "^2022/.*20221108__mi__general.*precinct\\.csv$"),
  openElections("MI", "eb841b402b153a0f731923c9c06df0bda305c081", "2026-11-03", "general", "2026", "^2026/.*20261103__mi__general.*precinct\\.csv$"),
  openElections("MS", "4ae751d7e73e1b947c5d7ee999ec43d6c15c1c6d", "2023-11-07", "general", "2023", "^2023/20231107__ms__general__precinct\\.csv$"),
  openElections("NM", "5b2e975c707bf1938f4ddb52ace5992eb437c093", "2024-11-05", "general", "2024", "^2024/20241105__nm__general__precinct\\.csv$"),
  openElections("NY", "eb0c1e678ac280e0233a9feb0dc5fff5e4c10986", "2024-11-05", "general", "2024/counties", "^2024/counties/20241105__ny__general__.*precinct\\.csv$"),
  openElections("OK", "ddac63cde3f917a0bef21424b139c6bd39114553", "2026-11-03", "general", "2026", "^2026/20261103__ok__general__precinct\\.csv$"),
  openElections("OK", "ddac63cde3f917a0bef21424b139c6bd39114553", "2026-06-16", "primary", "2026", "^2026/20260616__ok__primary__precinct\\.csv$"),
  openElections("OK", "ddac63cde3f917a0bef21424b139c6bd39114553", "2026-08-25", "runoff", "2026", "^2026/20260825__ok__primary__runoff__precinct\\.csv$"),
];

export const EXTRACT_COLUMNS = ["county", "precinct", "office", "district", "party", "candidate", "votes"] as const;
export type ExtractRow = Readonly<Record<(typeof EXTRACT_COLUMNS)[number], string>>;

/** Which race a source's office name means; the governor's race shows how many people voted. */
export function extractOffice(value: string): { office: PrecinctOffice; district: string } | null {
  const office = value.trim().toUpperCase().replace(/\s+/g, " ");
  if (/^(US )?PRESIDENT\b/.test(office)) return { office: "president", district: "" };
  if (office === "GOVERNOR" || office === "GOVERNOR AND LIEUTENANT GOVERNOR") return { office: "us_house", district: "statewide" };
  const race = office.match(/^(US HOUSE OF REPRESENTATIVES|U\.S\. HOUSE|STATE HOUSE|STATE ASSEMBLY|STATE REPRESENTATIVE|NC HOUSE OF REPRESENTATIVES|STATE SENATE|STATE SENATOR|NC STATE SENATE)(?: \(UNEXPIRED TERM\))?(?: DISTRICT 0*(\d+))?$/);
  if (!race) return null;
  return { office: /^U\.?S/.test(race[1]!) ? "us_house" : race[1]!.includes("SENAT") ? "upper" : "lower", district: race[2] ?? "" };
}

export const readExtract = (root: string, lock: SourceLock, extract: PrecinctExtract): ExtractRow[] => {
  const [head, ...lines] = gunzipSync(readRetainedSource(lock, extract.id, root).bytes).toString("utf8").trimEnd().split("\n");
  if (head !== EXTRACT_COLUMNS.join("\t")) throw new Error(`PRECINCT_EXTRACT_COLUMNS:${extract.id}`);
  return lines.map((line) => { const cells = line.split("\t"); return Object.fromEntries(EXTRACT_COLUMNS.map((name, index) => [name, cells[index] ?? ""])) as ExtractRow; });
};

export const countyLetters = (name: string): string => name.normalize("NFD").toUpperCase().replace(/ COUNTY$/, "").replace(/[^A-Z]/g, "");
/** "Sun*" and other marks for a count too small to print still show that the race was on the ballot. */
const votesOf = (value: string): number => value === "*" ? 1 : Number(value.replace(/,/g, "") || 0);

/** An extract's rows in the shape the precinct collector takes. `countyOf` gives a county's FIPS code from its name. */
export function* extractRows(rows: readonly ExtractRow[], countyOf: ReadonlyMap<string, string>): Generator<PrecinctRow> {
  for (const row of rows) {
    const race = extractOffice(row.office), county = countyOf.get(countyLetters(row.county));
    if (!county) throw new Error(`PRECINCT_EXTRACT_COUNTY:${row.county}`);
    if (!race || !isCandidateRow(row.candidate)) continue;
    const district = race.district || row.district.replace(/^0+(?=\d)/, "").trim(), votes = votesOf(row.votes), candidate = row.candidate.toUpperCase();
    if (race.office !== "president" && district === "" || !Number.isFinite(votes)) continue;
    yield {
      county, jurisdiction: row.county.toUpperCase(), precinct: row.precinct, office: race.office, district, candidate, total: true, votes,
      side: race.office === "president" ? candidate.includes("HARRIS") ? "democratic" : candidate.includes("TRUMP") ? "republican" : "other" : row.party.startsWith("D") ? "democratic" : row.party.startsWith("R") ? "republican" : "other",
    };
  }
}
