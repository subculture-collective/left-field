import { readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { readRefreshInputs, type RefreshInputs } from "./refresh-inputs";
import type { Legislator } from "./seat-outcome-evidence";
import { buildStateLegislativeRoster, type StateLegislativeRoster } from "./state-legislative-roster";

/**
 * The rosters as of 2026-12-11, before the members elected in 2026 took their
 * seats. For tests only: who held a seat then is a fixed fact, while the
 * current rosters name somebody else from January 2027.
 */
const STAMP = "20261211";
const before = (id: string): string => id.replace(/\d{8}$/, STAMP);

export const CONGRESS_BEFORE_NEW_TERM_ID = `congress-legislators-current-${STAMP}`;

export function congressBeforeNewTerm(root = process.cwd(), lock: SourceLock = readSourceLock(root)): readonly Legislator[] {
  return JSON.parse(readRetainedSource(lock, CONGRESS_BEFORE_NEW_TERM_ID, root).bytes.toString("utf8")) as Legislator[];
}

export function inputsBeforeNewTerm(root = process.cwd(), lock: SourceLock = readSourceLock(root)): RefreshInputs {
  const inputs = readRefreshInputs(root, lock);
  return { ...inputs, snapshotDate: "2026-12-11", fecCandidateSummaryCycle: 2026, fecCandidateSummaryId: `fec-candidate-summary-2026-${STAMP}`, congressLegislatorsId: CONGRESS_BEFORE_NEW_TERM_ID, stateLegislativeRosterIds: inputs.stateLegislativeRosterIds.map(before) };
}

export const stateLegislativeRosterBeforeNewTerm = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): StateLegislativeRoster => buildStateLegislativeRoster(root, lock, inputsBeforeNewTerm(root, lock));
