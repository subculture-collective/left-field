import { readWorkbookSheet } from "./intake/workbook";
import { readRetainedSource, type SourceLock } from "./intake/source-lock";
import type { StatePrimaryContest } from "./state-primary-results-2026";

/**
 * The Democrats on California's and Washington's 2026 all-party U.S. House ballots.
 *
 * A top-two primary puts every party on one ballot, so the retained primary results carry no party. The certified
 * files behind them do print each candidate's: California's Statement of Vote names the registered party, Washington's
 * the party a candidate prefers. With it, a Democratic holder's share can be read among the Democrats alone, which is
 * what a partisan primary measures. Alaska's file prints party too, but its one seat is not read here.
 */
const CALIFORNIA_ID = "ca-2026-primary-sov-voter-nominated-xlsx", WASHINGTON_ID = "wa-2026-primary-all-results-xlsx";
export const ALL_PARTY_DEMOCRATS_SOURCE_IDS = [CALIFORNIA_ID, WASHINGTON_ID] as const;

const fail = (code: string): never => { throw new Error(`HOUSE_ALL_PARTY_${code}`); };

/** District number to the ballot names of its Democrats, read from columns found by header name. */
function democratsByDistrict(bytes: Buffer, sheetName: string, columns: { contest: string; name: string; party: string }, contestPattern: RegExp, isDemocrat: (party: string) => boolean): Map<string, Set<string>> {
  const sheet = readWorkbookSheet(bytes, sheetName), header = Array.from({ length: sheet.maxColumn }, (_value, index) => sheet.at(index + 1, 1));
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index + 1 : fail(`COLUMN_MISSING:${name}`); };
  const contest = column(columns.contest), name = column(columns.name), party = column(columns.party), found = new Map<string, Set<string>>();
  for (let row = 2; row <= sheet.maxRow; row++) {
    const district = sheet.at(contest, row).replace(/\s+/g, " ").trim().match(contestPattern)?.[1];
    if (!district || !isDemocrat(sheet.at(party, row))) continue;
    found.set(district, (found.get(district) ?? new Set()).add(sheet.at(name, row)));
  }
  return found;
}

/** `democratsOf(contest)` is the contest cut down to its Democrats; null for a state whose party labels are not read. */
export function readHouseAllPartyDemocrats2026(root: string, lock: SourceLock): (contest: StatePrimaryContest) => StatePrimaryContest | null {
  const bytes = (id: string): Buffer => readRetainedSource(lock, id, root).bytes;
  const byState = new Map([
    ["CA", democratsByDistrict(bytes(CALIFORNIA_ID), "SOV Candidates Export", { contest: "Contest Name", name: "Candidate Name", party: "Party Name" }, /^United States Representative District (\d+)$/, (party) => party === "Democratic")],
    ["WA", democratsByDistrict(bytes(WASHINGTON_ID), "Summary Results", { contest: "Office Name", name: "Ballot Name", party: "Party" }, /^U\.S\. Representative - Congressional District (\d+)$/, (party) => party === "(Prefers Democratic Party)")],
  ]);
  return (contest) => {
    const districts = byState.get(contest.stateCode);
    if (!districts) return null;
    const democrats = districts.get(String(Number(contest.district))) ?? new Set<string>();
    const candidates = contest.candidates.filter((candidate) => democrats.has(candidate.name));
    if (candidates.length !== democrats.size) fail(`NAMES_UNMATCHED:${contest.contestId}`);
    return { ...contest, system: "partisan", party: "Democratic", candidates };
  };
}
