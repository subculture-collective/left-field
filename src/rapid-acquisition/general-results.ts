import type { CongressCandidate, CongressGeneral } from "./congress-general-2024";
import file from "./general-results.json";

/**
 * The latest general election for Congress and governor that the House Clerk's
 * 2024 volume does not cover, from Wikipedia's state pages. The script
 * `scripts/build-general-results.py` writes the file and names the counts it
 * corrected against a state's own.
 */
export interface GeneralContest extends Omit<CongressGeneral, "office"> {
  readonly office: "house" | "senate" | "governor";
  readonly date: string;
  /** How the winner was settled when November's first count did not do it. After a runoff or a ranked count the candidates are those of the last round. */
  readonly settledBy: "ranked" | "runoff" | "primary" | null;
  /** The page the count was read from; null for the House Clerk's volume. */
  readonly page: string | null;
}

interface Row { readonly office: string; readonly stateCode: string; readonly district: string | null; readonly date: string; readonly special?: boolean; readonly candidates: readonly Readonly<{ name: string; party: string; votes: number | null }>[]; readonly writeInVotes: number; readonly page: string; readonly revision: number; readonly settledBy?: string }

export const GENERAL_RESULTS_READ_ON = file.readOn;
/** The exact revision that was read, so a later edit does not change what the link shows. */
const pageUrl = (row: Row): string => `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(row.page.replace(/ /g, "_"))}&oldid=${row.revision}`;

export const GENERAL_RESULTS: readonly GeneralContest[] = (file.contests as readonly Row[]).map((row) => {
  const alone = row.candidates.length === 1 && row.candidates[0]!.votes === null ? row.candidates[0]! : null;
  const candidates = alone ? [] : row.candidates as readonly CongressCandidate[];
  return {
    office: row.office as GeneralContest["office"], stateCode: row.stateCode, district: row.district, date: row.date, unexpiredTerm: row.special === true, candidates, writeInVotes: row.writeInVotes,
    totalVotes: alone ? null : candidates.reduce((sum, candidate) => sum + candidate.votes, row.writeInVotes), unopposed: alone ? { name: alone.name, party: alone.party } : null, settledBy: (row.settledBy ?? null) as GeneralContest["settledBy"], page: pageUrl(row),
  };
});
