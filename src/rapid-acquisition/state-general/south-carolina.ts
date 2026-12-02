import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseClaritySummary } from "./clarity";

/**
 * South Carolina Election Commission, 2024 general election Clarity summary.
 * All 124 House and 46 Senate seats were on the 2024 ballot. Contest names
 * read "State  House of Representatives, District  1 (Vote For 1)" with
 * irregular spacing; candidate names carry a party prefix ("REP Thomas C
 * Alexander") that duplicates the party column and is removed. Every contest
 * has a "Write-In" line with party NON.
 *
 * 2026 general (election 127300, headed "Official Results"; the State
 * Election Commission certified on 2026-11-11): all 124 House seats were on
 * the ballot and no Senate seat was regularly up. The file also carries the
 * special general for the unexpired term in Senate District 15, named
 * "State Senate District 15 (Unexpired Term) (Vote For 1)". House Districts
 * 27 and 89 went to a recount on 2026-11-10 (election 127592, also headed
 * "Official Results"); the recount totals replace the first count, so the
 * main file skips those two districts and the recount file supplies them.
 */
const GENERAL_2026 = "sc-2026-general-clarity-summary-zip", RECOUNT_2026 = "sc-2026-general-recount-clarity-summary-zip";
/** House districts recounted on 2026-11-10, read from the recount file. */
const RECOUNTED_HOUSE_2026: ReadonlySet<string> = new Set(["27", "89"]);

const SOURCES: readonly StateGeneralSource[] = [
  { id: "sc-2024-general-clarity-summary-zip", url: "https://www.enr-scvotes.org/SC/122436/359624/reports/summary.zip", path: "data/source/rapid/state-general/sc/2024-general-clarity-summary.zip", cycleYear: 2024, electionDate: "2024-11-05", note: "124 House and 46 Senate contests." },
  { id: GENERAL_2026, url: "https://www.enr-scvotes.org/SC/127300/386661/reports/summary.zip", path: "data/source/rapid/state-general/sc/2026-general-clarity-summary.zip", cycleYear: 2026, electionDate: "2026-11-03", note: "122 House contests (Districts 27 and 89 are read from the recount) and the Senate District 15 special general for an unexpired term. No Senate seat was regularly up. Certified 2026-11-11." },
  { id: RECOUNT_2026, url: "https://www.enr-scvotes.org/SC/127592/386752/reports/summary.zip", path: "data/source/rapid/state-general/sc/2026-general-recount-clarity-summary.zip", cycleYear: 2026, electionDate: "2026-11-03", note: "Recount of House Districts 27 and 89 on 2026-11-10: 2 House contests." },
];

function parse(bytes: Buffer, source: StateGeneralSource): RawGeneralContest[] {
  const contests = parseClaritySummary(bytes, (contest) => {
    const match = contest.match(/^State (House of Representatives|Senate),? District (\d+)( \(Unexpired Term\))? \(Vote For (\d+)\)$/);
    if (!match) return null;
    const chamber = match[1] === "Senate" ? "upper" as const : "lower" as const, district = String(Number(match[2]));
    if (chamber === "lower" && source.id !== RECOUNT_2026 && source.cycleYear === 2026 && RECOUNTED_HOUSE_2026.has(district)) return null;
    return { chamber, district, seats: Number(match[4]), ...(match[3] ? { position: "special" } : {}) };
  }, { stripPartyPrefix: true });
  return contests.map(({ position, ...contest }) => position === "special" ? { ...contest, electionKind: "special_general" as const } : contest);
}

export const SOUTH_CAROLINA_GENERAL: StateGeneralAdapter = {
  stateCode: "SC",
  authority: "South Carolina Election Commission, 2024 general election results (Clarity ENR)",
  sources: SOURCES,
  expectedContests: { "sc-2024-general-clarity-summary-zip": 170, [GENERAL_2026]: 123, [RECOUNT_2026]: 2 },
  parse,
};
