import { candidateTokens, familyMatches, holderMatches, normalizeName, type HolderName } from "./holder-name-match";
import { readSourceLock, type SourceLock } from "./intake/source-lock";
import { ballotEvidence2026 } from "./seat-outcome-ledger";
import { byteCompare } from "./shared";
import { readStateLegislativeGeneralResults } from "./state-legislative-general-results";
import { readStateLegislativeRoster } from "./state-legislative-roster";
import { buildStateLegislativeScoreV01Projection, holderNameOf } from "./state-legislative-score-v01";
import { readStatePrimaryResults2026 } from "./state-primary-results-2026";

/**
 * Holders the ballots could not match. When a holder is on no ballot of their own district, the index reads the seat
 * as open or leaves it unscored. That is right for somebody who left, and wrong for a holder the ballot prints under
 * another name. This lists every such holder with the names closest to theirs, so a person can tell which it is.
 *
 * A row needs a review when a ballot name is so close that it may be the holder. Whoever settles it adds a sourced
 * entry to `holder-names-reviewed.json`: the same person under another name, or somebody else. The unit suite fails
 * while one is open.
 */
export const HOLDER_NAME_REVIEW_PATH = "docs/reviews/holders-on-no-ballot-v1.json";

export type Closeness = "same_family_name" | "family_name_spelled_differently" | "winner_shares_first_name";
export interface HolderNameReviewRow {
  readonly personId: string;
  readonly holderName: string;
  readonly seat: string;
  readonly contestId: string;
  readonly electionDate: string;
  readonly reason: "on_no_ballot" | "several_names";
  /** The names on that ballot closest to the holder's, closest first. */
  readonly closest: readonly string[];
  /** Why one of them may be the holder; absent when none is close enough to look up. */
  readonly review?: Readonly<{ name: string; closeness: Closeness }>;
}

export const editDistance = (left: string, right: string): number => {
  let row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= right.length; j += 1) next.push(Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (left[i - 1] === right[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[right.length]!;
};

type BallotCandidate = Readonly<{ name: string; party?: string | null; writeIn?: boolean }>;
const familyDistance = (holder: HolderName, name: string): number => {
  const family = normalizeName(holder.familyName).replace(/ /g, "");
  return Math.min(...candidateTokens(name).map((token) => editDistance(token, family)));
};

/**
 * Why a ballot name the matcher refused may still be the holder: the family name is the same; or it is spelled a
 * letter or two apart and the first name fits; or the winner has the holder's party and exact first name, which is
 * how a married name looks. Null when a reviewed entry already says the name is somebody else.
 */
export function closenessOf(holder: HolderName, party: string | null, candidate: BallotCandidate, won: boolean): Closeness | null {
  if (holder.namesakes?.some((name) => normalizeName(name) === normalizeName(candidate.name))) return null;
  if (familyMatches(holder, candidate.name)) return "same_family_name";
  const tokens = candidateTokens(candidate.name), family = normalizeName(holder.familyName).replace(/ /g, "");
  const respelled = family.length < 5 ? undefined : tokens.slice(1).find((token) => token.length >= 5 && editDistance(token, family) <= 2);
  if (respelled && holderMatches({ ...holder, familyName: respelled }, candidate.name)) return "family_name_spelled_differently";
  const given = normalizeName(holder.givenName);
  return won && given.length > 1 && tokens[0] === given && (candidate.party ?? party) === party ? "winner_shares_first_name" : null;
}

type Ballot = Readonly<{ contestId: string; electionDate: string; candidates: readonly BallotCandidate[]; winners: readonly string[] }>;

/** The review row for one holder on one ballot, or null when the ballot names them once. */
export function reviewBallot(who: Readonly<{ personId: string; holderName: string; seat: string; party: string | null; holder: HolderName }>, ballot: Ballot): HolderNameReviewRow | null {
  const named = ballot.candidates.filter((candidate) => !candidate.writeIn), matches = named.filter((candidate) => holderMatches(who.holder, candidate.name));
  if (matches.length === 1 || named.length === 0) return null;
  const { personId, holderName, seat } = who, base = { personId, holderName, seat, contestId: ballot.contestId, electionDate: ballot.electionDate };
  if (matches.length > 1) return { ...base, reason: "several_names", closest: matches.map((candidate) => candidate.name), review: { name: matches[0]!.name, closeness: "same_family_name" } };
  const close = named.flatMap((candidate) => { const closeness = closenessOf(who.holder, who.party, candidate, ballot.winners.includes(candidate.name)); return closeness ? [{ name: candidate.name, closeness }] : []; });
  const byDistance = named.map(({ name }) => ({ name, distance: familyDistance(who.holder, name) })).sort((left, right) => left.distance - right.distance || byteCompare(left.name, right.name)).map(({ name }) => name);
  return { ...base, reason: "on_no_ballot", closest: [...new Set([...close.map(({ name }) => name), ...byDistance])].slice(0, 2), ...(close[0] ? { review: close[0] } : {}) };
}

/** Every holder a ballot the index reads could not match: the frozen holders on 2026 ballots, and today's legislators on the ballot their seat is scored from. */
export function buildHolderNameReview(root = process.cwd(), lock: SourceLock = readSourceLock(root)): readonly HolderNameReviewRow[] {
  const rows = new Map<string, HolderNameReviewRow>();
  const add = (row: HolderNameReviewRow | null): void => { if (row) rows.set(`${row.personId}|${row.contestId}`, row); };
  for (const { row, holder, primaries, generals } of ballotEvidence2026(root, lock)) {
    for (const contests of [primaries, generals]) {
      // A holder named in one round, or for one of a district's positions, is accounted for.
      if (contests.some((contest) => contest.candidates.filter((candidate) => holderMatches(holder, candidate.name)).length === 1)) continue;
      for (const contest of contests) add(reviewBallot({ personId: row.holderId, holderName: row.holderName, seat: row.seatLabel, party: row.holderParty, holder }, { ...contest, winners: contest.sourceMarkedWinners ?? [...contest.candidates].sort((left, right) => right.votes - left.votes).slice(0, contest.advance).map((candidate) => candidate.name) }));
    }
  }
  const generals = new Map(readStateLegislativeGeneralResults(root, lock).contests.map((contest) => [contest.contestId, contest]));
  const primaries = new Map(readStatePrimaryResults2026(root, lock).contests.map((contest) => [contest.contestId, contest]));
  const scored = new Map(buildStateLegislativeScoreV01Projection(root, lock).rows.map((row) => [row.seatId, row]));
  for (const seat of readStateLegislativeRoster(root, lock).rows) {
    const row = scored.get(seat.seatId), who = { personId: seat.openStatesId, holderName: seat.name, seat: row?.seatLabel ?? seat.seatId, party: seat.party, holder: holderNameOf(seat) };
    for (const contest of [generals.get(row?.baselineContestId ?? ""), primaries.get(row?.primaryEvidenceContestId ?? "")]) {
      if (contest) add(reviewBallot(who, { ...contest, winners: ("winners" in contest ? contest.winners : undefined) ?? contest.candidates.slice(0, contest.seats).map(({ name }) => name) }));
    }
  }
  return [...rows.values()].sort((left, right) => byteCompare(left.seat, right.seat) || byteCompare(left.contestId, right.contestId) || byteCompare(left.personId, right.personId));
}

/** One row a line, so a refresh's diff shows who is new. */
export const holderNameReviewJson = (rows: readonly HolderNameReviewRow[]): string =>
  `{"schema":"holder-name-review-v1","unmatched":${rows.length},"toReview":${rows.filter((row) => row.review).length},"rows":[\n${rows.map((row) => JSON.stringify(row)).join(",\n")}\n]}\n`;

const CLOSENESS_WORDS: Readonly<Record<Closeness, string>> = { same_family_name: "same family name", family_name_spelled_differently: "family name a letter or two apart", winner_shares_first_name: "the winner has the same first name and party" };
/** The review note's section: how many holders no ballot names, and each one somebody has to look up. */
export function formatHolderNameNote(rows: readonly HolderNameReviewRow[]): string[] {
  const open = rows.filter((row) => row.review);
  return [
    "## Holders on no ballot", "",
    `${rows.length.toLocaleString("en-US")} times a ballot does not name the seat's holder once, listed in \`${HOLDER_NAME_REVIEW_PATH}\`. ${open.length === 0 ? "None is close enough to another name to look up." : `${open.length.toLocaleString("en-US")} ${open.length === 1 ? "is" : "are"} so close to a name on the ballot that somebody has to look ${open.length === 1 ? "it" : "them"} up. Add each to \`src/rapid-acquisition/holder-names-reviewed.json\` with a source and publish again; the unit suite fails until then:`}`,
    ...(open.length === 0 ? [] : ["", ...open.map((row) => `- ${row.seat}: ${row.holderName}, or "${row.review!.name}" on the ballot of ${row.electionDate}? (${CLOSENESS_WORDS[row.review!.closeness]}; \`${row.personId}\`)`)]),
  ];
}
