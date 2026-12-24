import { findSourceLockEntry, readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { byteCompare, hash } from "./shared";
import { districtKey, type RosterParty, type StateChamber } from "./state-legislative-roster";
import { STATE_GENERAL_ADAPTERS } from "./state-general";

/**
 * Official general-election returns for state-legislative districts, one
 * state at a time, normalized to a single contract.
 *
 * Every state's election authority publishes its own returns; this layer
 * reads the retained official file for each covered state through a small
 * adapter and records, per contest: the chamber, the district, the cycle,
 * every named candidate with party and votes, and the Democratic margin over
 * the Republican share of all votes cast. That own-race margin is the
 * district baseline the scorer uses for state-legislative seats, since no
 * open nationwide presidential-by-legislative-district file exists.
 *
 * Nothing is inferred: a district with no retained contest is absent, not
 * imputed, and the score layer says so per seat. A seat nobody else filed for,
 * which many states then leave off the ballot, is a contest here only where
 * an official list names who was elected (`unopposedWithoutCount`).
 */
export interface StateGeneralCandidate {
  readonly name: string;
  readonly rawParty: string;
  readonly party: RosterParty;
  readonly votes: number;
  readonly writeIn: boolean;
}

export interface StateGeneralContest {
  readonly contestId: string;
  readonly stateCode: string;
  readonly chamber: StateChamber;
  readonly district: string;
  readonly districtKey: string;
  /** Separately elected position within a district (Washington "Pos. 1"); null where a district has one contest. */
  readonly position: string | null;
  readonly cycleYear: number;
  readonly electionDate: string;
  readonly electionKind: "general" | "special_general";
  /** Years this contest elected its winners for, present only when that is shorter than the chamber's regular term. */
  readonly termYears?: number;
  /** Seats filled by this contest; margins for multi-member contests use party vote totals. */
  readonly seats: number;
  readonly candidates: readonly StateGeneralCandidate[];
  readonly totalVotes: number;
  readonly democraticVotes: number;
  readonly republicanVotes: number;
  /** (Democratic − Republican) ÷ all votes cast × 100; null when no votes were recorded or no major-party candidate ran. */
  readonly democraticMarginPercentagePoints: number | null;
  readonly contested: boolean;
  readonly sourceId: string;
  /** The winners a later official count names when this one does not decide: a ranked-choice final round or a runoff. */
  readonly winners?: readonly string[];
  /** The state left this race off the ballot because nobody else filed, and an official list names who was elected. The zeros in `candidates` are not votes; `winners` names them. */
  readonly unopposedWithoutCount?: true;
  /** Present only for unofficial (election-night or pre-canvass) returns; absent means the certified canvass. */
  readonly resultStatus?: "unofficial";
  readonly contestSha256: string;
}

export interface StateGeneralStateSummary {
  readonly stateCode: string;
  readonly sourceIds: readonly string[];
  readonly cycles: readonly number[];
  readonly contests: number;
  readonly lowerContests: number;
  readonly upperContests: number;
  readonly uncontested: number;
  readonly candidateVotes: number;
  /** Sources still carrying unofficial returns; absent when every source is certified. */
  readonly unofficialSourceIds?: readonly string[];
  /** Declared sources that replace an earlier retained file for the same returns; absent when none does. */
  readonly supersessions?: readonly Readonly<{ sourceId: string; supersedes: string }>[];
}

export interface StateLegislativeGeneralResults {
  readonly schema: "state-legislative-general-results-v1";
  readonly version: 1;
  readonly methodology: Readonly<{
    source: "official_state_election_authority_returns_per_state";
    margin: "democratic_minus_republican_votes_over_all_votes_cast_percentage_points";
    multiMember: "party_vote_totals_across_all_candidates_in_the_contest";
    uncontested: "named_candidates_do_not_exceed_seats";
    winnerInference: false;
  }>;
  readonly sourceIds: readonly string[];
  readonly states: readonly StateGeneralStateSummary[];
  readonly contests: readonly StateGeneralContest[];
  readonly summary: Readonly<{ states: number; contests: number; uncontested: number; candidateVotes: number; multiMemberContests: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

/** A contest as an adapter reports it, before normalization. */
export interface RawGeneralContest {
  readonly chamber: StateChamber;
  readonly district: string;
  readonly position?: string;
  readonly electionDate?: string;
  readonly electionKind?: "general" | "special_general";
  /** Years the contest elects for, when a regular November contest elects for less than the chamber's term. */
  readonly termYears?: number;
  readonly seats?: number;
  /** `votes` is null only where nobody else filed, so the state left the race off the ballot and named the candidate elected on an official list; then every line is such a candidate, no more than `seats`. */
  readonly candidates: readonly Readonly<{ name: string; rawParty: string; party?: RosterParty; votes: number | null; writeIn?: boolean }>[];
  /**
   * The winners, by candidate name, when a later official count names them and this one does not decide: a
   * ranked-choice final round or a runoff. The votes stay this count's, so the margin is still the first round's.
   */
  readonly winners?: readonly string[];
}

export interface StateGeneralSource {
  readonly id: string;
  readonly url: string;
  readonly path: string;
  readonly cycleYear: number;
  readonly electionDate: string;
  /** Human note for the review ledger, e.g. which chamber the file covers. */
  readonly note: string;
  /**
   * "unofficial" for returns retained before the state certifies its canvass. Absent means certified; every
   * source before 2026 is a certified canvass. Replace an unofficial source with the certified file, under a new
   * id, once the state certifies.
   */
  readonly resultStatus?: "certified" | "unofficial";
  /**
   * The id of the retained source this one replaces: the unofficial file a certified canvass supersedes, or a
   * certified file an amended canvass or recount supersedes. Say why in `note`. The replaced source must stay
   * pinned in the lock and must no longer be declared by the adapter; the build records the pair.
   */
  readonly supersedes?: string;
  /** Request body when the publisher serves the file only in response to a POST; the retained bytes are that response. */
  readonly postBody?: string;
  /** Content type of postBody; form encoding when absent. */
  readonly postContentType?: string;
  /** User agent to send when the publisher's bot filter refuses the project's own. */
  readonly userAgent?: string;
  /**
   * For PDF sources: parse the pinned `pdftotext -layout` extract instead of the PDF, so no build needs
   * pdftotext. The extract is retained beside the PDF with id `${id}-pdftotext-layout`.
   */
  readonly pdfLayoutExtract?: boolean;
  /**
   * For PDFs that print people's addresses: removes them from the extract. The PDF is then locked by URL, size and
   * hash but not kept in the repository; only the extract this returns is.
   */
  readonly withoutAddresses?: (extract: string) => string;
  /** The list is not text (a workbook): `withoutAddresses` reads and returns its bytes as Latin-1, one character to a byte. */
  readonly binary?: boolean;
  /**
   * For scanned PDFs with no text layer: parse a reviewed transcription retained beside the PDF instead, with id
   * `${id}-transcription`, pinned with the PDF as its parent. The transcription is made by hand or by OCR and
   * checked figure by figure; the adapter documents how.
   */
  readonly transcription?: boolean;
}

export interface StateGeneralAdapter {
  readonly stateCode: string;
  readonly authority: string;
  readonly sources: readonly StateGeneralSource[];
  /** Expected contest count per source, checked after parsing so a silently truncated file fails closed. */
  readonly expectedContests: Readonly<Record<string, number>>;
  /**
   * `readSource` returns the parsed bytes of another of this adapter's sources, for a results file that needs a
   * companion such as a candidate list for party labels. A companion that reports no contests expects 0.
   */
  readonly parse: (bytes: Buffer, source: StateGeneralSource, readSource: (sourceId: string) => Buffer) => readonly RawGeneralContest[];
}

export const STATE_LEGISLATIVE_GENERAL_RESULTS = {
  id: "state-legislative-general-results-v1",
  path: "data/metadata/state-legislative-general-results-v1.json",
  url: "urn:dsa-seats:state-legislative-general-results:v1",
  parentIds: (): string[] => STATE_GENERAL_ADAPTERS.flatMap((adapter) => adapter.sources.flatMap(parsedParentIds)),
} as const;

const fail = (code: string): never => { throw new Error(`STATE_LEG_GENERAL_${code}`); };
/** Some result files carry escaped quotes in a name ("O&#39;Brien"). */
const decodeQuotes = (name: string): string => name.replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, "\"");
export const pdfLayoutExtractId = (sourceId: string): string => `${sourceId}-pdftotext-layout`;
export const pdfLayoutExtractPath = (pdfPath: string): string => `${pdfPath.replace(/\.pdf$/i, "")}-layout.txt`;
export const transcriptionId = (sourceId: string): string => `${sourceId}-transcription`;
export const transcriptionPath = (pdfPath: string): string => `${pdfPath.replace(/\.pdf$/i, "")}-transcription.tsv`;
/** A list that is not a PDF and prints people's addresses is kept only as this copy of it, filtered by `withoutAddresses`. */
export const withoutAddressesId = (sourceId: string): string => `${sourceId}-without-addresses`;
export const withoutAddressesPath = (path: string): string => path.replace(/(\.[A-Za-z0-9]+)$/, "-without-addresses$1");
/** The retained file an adapter parses: the source itself, its pdftotext extract, its reviewed transcription, or its copy without addresses. */
export const parsedSourceId = (source: StateGeneralSource): string => source.pdfLayoutExtract ? pdfLayoutExtractId(source.id) : source.transcription ? transcriptionId(source.id) : source.withoutAddresses ? withoutAddressesId(source.id) : source.id;
/** Where `parsedSourceId`'s file sits in the tree. */
export const parsedSourcePath = (source: StateGeneralSource): string => source.pdfLayoutExtract ? pdfLayoutExtractPath(source.path) : source.transcription ? transcriptionPath(source.path) : source.withoutAddresses ? withoutAddressesPath(source.path) : source.path;
/** The lock entries a source's parsed file derives from: the source, and the extract, transcription or filtered copy made from it. */
export const parsedParentIds = (source: StateGeneralSource): string[] => parsedSourceId(source) === source.id ? [source.id] : [source.id, parsedSourceId(source)];
const one = (value: number): number => Math.round(value * 10) / 10;

/** Party from a source label: national parties and their state affiliates, everything else Independent or Other. */
export const generalPartyOf = (raw: string): RosterParty => {
  const key = raw.trim().toLowerCase();
  if (key === "" ) return "Independent";
  if (/^(d|dem|democrat|democratic)\b/.test(key) || key === "dfl" || key.startsWith("democratic")) return "Democratic";
  if (/^(r|rep|gop|republican)\b/.test(key)) return "Republican";
  if (/^(i|ind|independent|npa|no party|nonpartisan|unaffiliated|non-partisan)\b/.test(key)) return "Independent";
  return "Other";
};

function normalize(raw: RawGeneralContest, source: StateGeneralSource, stateCode: string): StateGeneralContest {
  const uncounted = raw.candidates.filter((candidate) => candidate.votes === null);
  if (uncounted.length > 0 && (uncounted.length !== raw.candidates.length || uncounted.length > (raw.seats ?? 1) || raw.winners)) fail(`UNCOUNTED_NOT_UNOPPOSED:${stateCode}:${raw.chamber}:${raw.district}`);
  const winners = uncounted.length > 0 ? uncounted.map((candidate) => decodeQuotes(candidate.name).trim()) : raw.winners;
  const candidates = raw.candidates.map(({ votes, ...line }) => ({ ...line, votes: votes ?? 0 })).map((candidate) => {
    if (!Number.isSafeInteger(candidate.votes) || candidate.votes < 0) fail(`VOTES_INVALID:${stateCode}:${raw.chamber}:${raw.district}:${candidate.name}`);
    return { name: decodeQuotes(candidate.name).trim(), rawParty: candidate.rawParty, party: candidate.party ?? generalPartyOf(candidate.rawParty), votes: candidate.votes, writeIn: candidate.writeIn ?? false };
  }).sort((left, right) => right.votes - left.votes || byteCompare(left.name, right.name));
  const named = candidates.filter((candidate) => !candidate.writeIn);
  if (named.length === 0) fail(`NO_NAMED_CANDIDATE:${stateCode}:${raw.chamber}:${raw.district}`);
  const totalVotes = candidates.reduce((sum, candidate) => sum + candidate.votes, 0);
  const democraticVotes = candidates.filter((candidate) => candidate.party === "Democratic").reduce((sum, candidate) => sum + candidate.votes, 0);
  const republicanVotes = candidates.filter((candidate) => candidate.party === "Republican").reduce((sum, candidate) => sum + candidate.votes, 0);
  const parties = new Set(named.map((candidate) => candidate.party));
  // Contested means more named candidates than seats, whatever their parties: a top-two race between two
  // Democrats is contested even though its Democratic margin is 100.
  const contested = named.length > (raw.seats ?? 1);
  // A contest with no Democratic or Republican candidate carries no partisan signal: its margin is null, not a tie.
  const margin = !parties.has("Democratic") && !parties.has("Republican") ? null
    : totalVotes === 0
      ? (contested ? null : democraticVotes >= republicanVotes && parties.has("Democratic") ? 100 : parties.has("Republican") ? -100 : null)
      : one(((democraticVotes - republicanVotes) / totalVotes) * 100);
  const district = raw.district.trim();
  const unsigned = {
    contestId: `${stateCode.toLowerCase()}:state-leg-general:${source.cycleYear}:${raw.chamber}:${districtKey(district).replace(/ /g, "-")}${raw.position ? `:pos-${raw.position}` : ""}`,
    stateCode, chamber: raw.chamber, district, districtKey: districtKey(district), position: raw.position ?? null, cycleYear: source.cycleYear,
    electionDate: raw.electionDate ?? source.electionDate, electionKind: raw.electionKind ?? "general", seats: raw.seats ?? 1,
    candidates, totalVotes, democraticVotes, republicanVotes, democraticMarginPercentagePoints: margin, contested, sourceId: source.id,
    ...(raw.termYears ? { termYears: raw.termYears } : {}),
    ...(winners ? { winners } : {}),
    ...(uncounted.length > 0 ? { unopposedWithoutCount: true as const } : {}),
    ...(source.resultStatus === "unofficial" ? { resultStatus: "unofficial" as const } : {}),
  };
  if (raw.winners && (raw.winners.length !== unsigned.seats || raw.winners.some((winner) => !named.some((candidate) => candidate.name === winner)))) fail(`WINNERS_INVALID:${unsigned.contestId}`);
  return { ...unsigned, contestSha256: hash("dsa-seats:state-legislative-general-contest:v1", unsigned) };
}

/** The result-status facts a release records: states still on unofficial returns, and every source replacement. */
export type StateReturnsStatus = Readonly<{ unofficialStates: readonly string[]; supersessions: readonly Readonly<{ stateCode: string; sourceId: string; supersedes: string }>[] }>;

export function stateReturnsStatus(results: StateLegislativeGeneralResults): StateReturnsStatus {
  return {
    unofficialStates: results.states.filter((state) => (state.unofficialSourceIds?.length ?? 0) > 0).map((state) => state.stateCode),
    supersessions: results.states.flatMap((state) => (state.supersessions ?? []).map((pair) => ({ stateCode: state.stateCode, ...pair }))),
  };
}

export function buildStateLegislativeGeneralResults(root = process.cwd(), lock: SourceLock = readSourceLock(root), adapters: readonly StateGeneralAdapter[] = STATE_GENERAL_ADAPTERS): StateLegislativeGeneralResults {
  const contests: StateGeneralContest[] = [];
  const states: StateGeneralStateSummary[] = [];
  for (const adapter of [...adapters].sort((left, right) => byteCompare(left.stateCode, right.stateCode))) {
    const stateContests: StateGeneralContest[] = [];
    const declared = new Set(adapter.sources.map((source) => source.id));
    const supersessions = adapter.sources.flatMap((source) => {
      if (source.supersedes === undefined) return [];
      if (declared.has(source.supersedes)) fail(`SUPERSEDED_STILL_DECLARED:${adapter.stateCode}:${source.supersedes}`);
      if (!findSourceLockEntry(lock, source.supersedes)) fail(`SUPERSEDED_NOT_RETAINED:${adapter.stateCode}:${source.supersedes}`);
      return [{ sourceId: source.id, supersedes: source.supersedes }];
    });
    for (const source of adapter.sources) {
      if (!source.withoutAddresses) readRetainedSource(lock, source.id, root);
      const { bytes } = readRetainedSource(lock, parsedSourceId(source), root);
      const readSource = (sourceId: string): Buffer => {
        const companion = adapter.sources.find((candidate) => candidate.id === sourceId) ?? fail(`COMPANION_UNKNOWN:${adapter.stateCode}:${sourceId}`);
        return readRetainedSource(lock, parsedSourceId(companion), root).bytes;
      };
      const parsed = adapter.parse(bytes, source, readSource).map((raw) => normalize(raw, source, adapter.stateCode));
      const expected = adapter.expectedContests[source.id];
      if (expected === undefined) fail(`EXPECTED_COUNT_MISSING:${source.id}`);
      if (parsed.length !== expected) fail(`CONTEST_COUNT:${source.id}:${parsed.length}:expected:${expected}`);
      stateContests.push(...parsed);
    }
    const keys = stateContests.map((contest) => `${contest.cycleYear}|${contest.electionDate}|${contest.chamber}|${contest.districtKey}|${contest.position ?? ""}`);
    if (new Set(keys).size !== keys.length) fail(`DUPLICATE_CONTEST:${adapter.stateCode}`);
    states.push({
      stateCode: adapter.stateCode, sourceIds: adapter.sources.map((source) => source.id), cycles: [...new Set(stateContests.map((contest) => contest.cycleYear))].sort(),
      contests: stateContests.length, lowerContests: stateContests.filter((contest) => contest.chamber === "lower").length, upperContests: stateContests.filter((contest) => contest.chamber !== "lower").length,
      uncontested: stateContests.filter((contest) => !contest.contested).length, candidateVotes: stateContests.reduce((sum, contest) => sum + contest.totalVotes, 0),
      ...(adapter.sources.some((source) => source.resultStatus === "unofficial") ? { unofficialSourceIds: adapter.sources.filter((source) => source.resultStatus === "unofficial").map((source) => source.id) } : {}),
      ...(supersessions.length > 0 ? { supersessions } : {}),
    });
    contests.push(...stateContests);
  }
  contests.sort((left, right) => byteCompare(left.contestId, right.contestId) || byteCompare(left.electionDate, right.electionDate));
  const summary = { states: states.length, contests: contests.length, uncontested: contests.filter((contest) => !contest.contested).length, candidateVotes: contests.reduce((sum, contest) => sum + contest.totalVotes, 0), multiMemberContests: contests.filter((contest) => contest.seats > 1).length };
  const unsigned = {
    schema: "state-legislative-general-results-v1" as const, version: 1 as const,
    methodology: { source: "official_state_election_authority_returns_per_state" as const, margin: "democratic_minus_republican_votes_over_all_votes_cast_percentage_points" as const, multiMember: "party_vote_totals_across_all_candidates_in_the_contest" as const, uncontested: "named_candidates_do_not_exceed_seats" as const, winnerInference: false as const },
    sourceIds: adapters.flatMap((adapter) => adapter.sources.map((source) => source.id)), states, contests, summary,
    rowSetSha256: hash("dsa-seats:state-legislative-general-contest-set:v1", contests),
  };
  return { ...unsigned, packageSha256: hash("dsa-seats:state-legislative-general-package:v1", unsigned) };
}

export function readStateLegislativeGeneralResults(root = process.cwd(), lock: SourceLock = readSourceLock(root)): StateLegislativeGeneralResults {
  const { value } = readPinnedPackage<StateLegislativeGeneralResults>(lock, STATE_LEGISLATIVE_GENERAL_RESULTS.id, "dsa-seats:state-legislative-general-package:v1", root);
  if (value.schema !== "state-legislative-general-results-v1" || value.version !== 1 || value.methodology.winnerInference !== false || value.contests.length !== value.summary.contests) fail("PINNED_INVALID");
  return value;
}
