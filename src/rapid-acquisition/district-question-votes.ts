import { readPinnedPackage, readSourceLock, type SourceLock } from "./intake/source-lock";
import { hash } from "./shared";
import type { DistrictPresidentialMethod, DistrictPresidentialQuality } from "./state-district-presidential-2024";
import type { StateChamber } from "./state-legislative-roster";

/**
 * How each legislative and US House district voted on statewide ballot
 * questions in 2022 and 2024, from the same precinct returns and by the same
 * placement as the presidential vote. A question's precincts are placed in the
 * district their voters chose a legislator in.
 *
 * US House rows are on the lines used in 2024; nine states have redrawn since.
 */
export interface DistrictQuestionRow {
  /** "house" is the US House. */
  readonly chamber: StateChamber | "house";
  /** The roster's district key, or "CA-12" for a US House seat. */
  readonly district: string;
  readonly yes: number;
  readonly no: number;
  readonly method: DistrictPresidentialMethod;
  readonly quality: DistrictPresidentialQuality;
}
export interface QuestionResult {
  readonly id: string;
  readonly sourceIds: readonly string[];
  /** Every precinct in the file, placed or not. */
  readonly statewide: Readonly<{ yes: number; no: number }>;
  readonly rows: readonly DistrictQuestionRow[];
}
export interface DistrictQuestionVotes {
  readonly schema: "district-question-votes-v1";
  readonly version: 1;
  readonly sourceIds: readonly string[];
  readonly questions: readonly QuestionResult[];
  readonly summary: Readonly<{ questions: number; states: number; stateDistricts: number; houseDistricts: number; rows: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

export const QUESTION_PACKAGE_DOMAIN = "dsa-seats:district-question-votes:v1";
export const DISTRICT_QUESTION_VOTES = {
  id: "district-question-votes-v1",
  path: "data/metadata/district-question-votes-v1.json",
  url: "urn:dsa-seats:district-question-votes:v1",
} as const;

export const readDistrictQuestionVotes = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): DistrictQuestionVotes =>
  readPinnedPackage<DistrictQuestionVotes>(lock, DISTRICT_QUESTION_VOTES.id, QUESTION_PACKAGE_DOMAIN, root).value;

export const questionSetDigest = (questions: readonly QuestionResult[]): string => hash(`${QUESTION_PACKAGE_DOMAIN}:rows`, questions);
