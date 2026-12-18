import type { StateGeneralSource } from "../state-legislative-general-results";
import type { PrimaryOffice, RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Arizona Secretary of State, official canvass of the July 21, 2026 primary,
 * certified August 6, 2026. The Secretary of State's sites refuse this
 * project's network (HTTP 403), so the PDF is retained from the Internet
 * Archive's capture of the official URL
 * (apps.azsos.gov/election/2026/canvass/20260806_Primary_Canvass.pdf), byte
 * for byte as archived.
 *
 * The PDF is a scan with no text layer. The build reads a reviewed
 * transcription of pages 1 to 11 (one row per candidate: page, office,
 * district, party code, name as printed, write-in flag, the canvass's
 * asterisk for a nominee, statewide total): U.S. House, governor and both
 * legislative chambers. There was no U.S. Senate race. The rows were typed
 * from the page images and then compared with a separate tesseract 5.5
 * reading at 400 dpi: all 246 names, parties, write-in flags and asterisks
 * agree, and so do 239 totals. Tesseract garbled the other seven (Mark Lamb,
 * Kiana Maria Sears, Catherine Miranda, Patricia Contreras, Edgar Soto, John
 * Skirbst, Marc Graham). All 246 totals equal the sum of the row's county
 * figures on the scan.
 *
 * Each state House district nominates two candidates per party. A party with
 * no candidate has no rows. A write-in needs a minimum vote to be nominated,
 * so a write-in can lead a contest without the asterisk. Certified write-ins
 * are named and are ordinary lines here.
 */
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "az-2026-primary-canvass-pdf",
    url: "https://web.archive.org/web/20260828005914id_/https://apps.azsos.gov/election/2026/canvass/20260806_Primary_Canvass.pdf",
    path: "data/source/rapid/state-primary/az/2026-primary-canvass.pdf",
    cycleYear: 2026,
    electionDate: "2026-07-21",
    note: "U.S. House, governor and legislative primaries, read from a reviewed transcription of the scanned canvass certified August 6, 2026.",
    transcription: true,
  },
];

const fail = (code: string): never => { throw new Error(`ARIZONA_PRIMARY_${code}`); };
const HEADER = "page\toffice\tdistrict\tparty\tcandidate\twrite_in\twinner\tvotes";
const PARTIES: Readonly<Record<string, string>> = { DEM: "Democratic", REP: "Republican", GRN: "Green", LBT: "Libertarian", NOL: "No Labels" };
/** Districts per office; the governor has none. */
const DISTRICTS: Readonly<Record<string, number>> = { us_house: 9, governor: 0, state_upper: 30, state_lower: 30 };

function parse(bytes: Buffer): RawPrimaryContest[] {
  const lines = bytes.toString("utf8").split("\n").filter((line) => line !== "");
  if (lines[0] !== HEADER) fail("HEADER");
  const contests = new Map<string, RawPrimaryContest & { candidates: { name: string; votes: number; winner?: true }[] }>();
  for (const line of lines.slice(1)) {
    const [page, office, district, party, name, writeIn, winner, votes, extra] = line.split("\t");
    const districts = DISTRICTS[office ?? ""] ?? fail(`OFFICE:${line}`);
    if (extra !== undefined || !/^(?:[1-9]|1[01])$/.test(page ?? "") || !name || !/^(?:yes|no)$/.test(writeIn ?? "") || !/^(?:yes|no)$/.test(winner ?? "") || !/^\d+$/.test(votes ?? "")) fail(`ROW:${line}`);
    if (districts === 0 ? district !== "" : !/^[1-9]\d?$/.test(district ?? "") || Number(district) > districts) fail(`DISTRICT:${line}`);
    const rawParty = PARTIES[party ?? ""] ?? fail(`PARTY:${line}`);
    const key = `${office}|${district}|${party}`;
    const contest = contests.get(key) ?? { office: office as PrimaryOffice, district: district || null, rawParty, seats: office === "state_lower" ? 2 : 1, candidates: [] };
    contest.candidates.push({ name: name!, votes: Number(votes), ...(winner === "yes" ? { winner: true as const } : {}) });
    contests.set(key, contest);
  }
  return [...contests.values()];
}

export const ARIZONA_PRIMARY: StatePrimaryAdapter = {
  stateCode: "AZ",
  authority: "Arizona Secretary of State, official canvass of the July 21, 2026 primary",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { "az-2026-primary-canvass-pdf": 149 },
  parse,
};
