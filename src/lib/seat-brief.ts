import { candidateParty } from "@/rapid-acquisition/congress-general-2024";
import { uniqueHolderMatch, type HolderName } from "@/rapid-acquisition/holder-name-match";
import { findSourceLockEntry, readSourceLock, type SourceLock } from "@/rapid-acquisition/intake/source-lock";
import { districtKey } from "@/rapid-acquisition/state-legislative-roster";
import { statePrimaryKey } from "@/rapid-acquisition/state-legislative-score-v01";
import { readEarlierStatePrimaryResults } from "@/rapid-acquisition/state-primary-results-earlier";
import { readStatePrimaryResults2026, type StatePrimaryContest } from "@/rapid-acquisition/state-primary-results-2026";

import { ballotName } from "./ballot-name";
import { candidateCounts, defaultCandidates, defaultsFor, planFor, sharedWords, targetShare, type Evidence, type Plan, type PlanSeat, type PlanValues, type Race, type SharedRace } from "./campaign-math";
import { standingAmongPeers, standingWords } from "./congress-record";
import { harrisShare } from "./issue-results";
import { voteFindings, votesForSeat } from "./key-votes";
import { entryTest } from "./mid-term-entries";
import { cameFrom, formerVote, linesFor } from "./new-lines";
import { planSeat, targetShares } from "./planning-norms";
import { leftVoteFor, leftVoteWords } from "./primary-precincts";
import { answersForSeat, federalBallotsFor, octoberElection, oneBallot, type SeatFacts } from "./seat-facts";
import { electedWords } from "./seat-words";
import { stateLegislativeSeatRecord, type SeatElection } from "./state-legislative-seat-record";

/**
 * The parts of a seat brief that retained data can fill in. A brief also needs an
 * answer, a record and a picture of who organizes locally; a person writes those,
 * and `BRIEF_NOTES` names what to look for.
 */
export interface BallotLine { readonly name: string; readonly party: string | null; readonly votes: number | null; readonly share: number | null; readonly holder: boolean }
export interface Ballot {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly places: number;
  /** Most votes first, without write-ins. */
  readonly lines: readonly BallotLine[];
  readonly totalVotes: number | null;
  readonly notes: readonly string[];
  readonly sourceIds: readonly string[];
  /** The page a count was read from, where it is not in the source ledger. */
  readonly page?: string;
}

const one = (value: number): number => Math.round(value * 10) / 10;
const shareOf = (votes: number | null, total: number | null): number | null => votes === null || !total ? null : one((100 * votes) / total);
const byVotes = (left: BallotLine, right: BallotLine): number => (right.votes ?? 0) - (left.votes ?? 0);
const same = (left: string, right: string): boolean => left.trim().toLowerCase() === right.trim().toLowerCase();
/** A primary's shares are of the named candidates' votes, as the score and the seat pages read them; a general's are of every vote. */
const namedVotes = (candidates: readonly Readonly<{ votes: number | null; writeIn: boolean }>[]): number => candidates.reduce((sum, { votes, writeIn }) => sum + (writeIn ? 0 : votes ?? 0), 0);

/** What states print for a party, where one meaning fits every state that prints it. Any other code stays as printed. */
const PARTY_CODES: Readonly<Record<string, string>> = {
  DEM: "Democratic", REP: "Republican", LIB: "Libertarian", LBR: "Libertarian", LBN: "Libertarian", LBT: "Libertarian", LPF: "Libertarian", L: "Libertarian",
  GRE: "Green", GRN: "Green", G: "Green", PG: "Pacific Green", WGR: "Wisconsin Green", STG: "Statehood Green", MTN: "Mountain",
  CON: "Constitution", CST: "Constitution", CPF: "Constitution", C: "Constitution", NOL: "No Labels", FWD: "Forward", ASP: "American Solidarity", AIP: "Alaskan Independence", WCP: "Working Class",
  IND: "Independent", INT: "Independent", I: "Independent", UNA: "Unaffiliated", UAF: "Unaffiliated", UND: "Undeclared", NON: "Nonpartisan", N: "Nonpartisan", NPA: "No party", NP: "No party", NOPTY: "No party",
};
const partyName = (party: string | null): string | null => party === null ? null : PARTY_CODES[party.trim().toUpperCase()] ?? party;
function ballotsOf(id: string, title: string, election: SeatElection): Ballot[] {
  const sources = new Set<string>(), total = election.totalVotes.value, holder = election.holder.value?.ballotName, counted = total === null ? null : election.kind === "general" ? total : namedVotes(election.candidates.map(({ votes, writeIn }) => ({ votes: votes.value, writeIn })));
  for (const fact of [election.totalVotes, election.holder, ...election.candidates.map((candidate) => candidate.votes)]) if (fact.value !== null) for (const source of fact.sourceIds) sources.add(source);
  const lines = election.candidates.filter((candidate) => !candidate.writeIn).map(({ name, party, votes }): BallotLine => ({ name: ballotName(name), party: partyName(party.value), votes: votes.value, share: shareOf(votes.value, counted), holder: holder !== undefined && same(name, holder) })).sort(byVotes);
  const notes = [
    ...(election.special ? ["A special election."] : []),
    ...(election.places > 1 ? [title.startsWith("October") ? "Nobody passed half, so the first two met in a November runoff." : election.kind === "all_party_primary" ? `The top ${election.places} go on to the general election.` : `${election.places} seats were filled together, and each voter could choose that many candidates.`] : []),
    ...(election.page ? ["The votes are from Wikipedia’s page on the election. The state’s own list confirms who won."] : election.certified ? [] : ["This count is not certified."]),
    ...(election.settledBy?.value ? [election.settledBy.value] : []),
    ...(election.totalVotes.value === null ? [election.totalVotes.reason] : []),
    ...(election.runoff ? ["Nobody passed the share the state requires, so a runoff followed."] : []),
  ];
  return [{ id, title, date: election.electionDate, places: election.places, lines, totalVotes: total, notes, sourceIds: [...sources], ...(election.page ? { page: election.page } : {}) }, ...(election.runoff ? ballotsOf(`${id}-runoff`, title.replace("primary", "primary runoff"), election.runoff) : [])];
}

function primaryBallot(id: string, title: string, contest: StatePrimaryContest): Ballot {
  const named = contest.candidates.filter((candidate) => !candidate.writeIn), total = contest.unopposedWithoutCount ? null : contest.totalVotes, counted = namedVotes(named);
  return {
    id, title, date: contest.electionDate, places: contest.advance, totalVotes: total, sourceIds: [contest.sourceId, ...(contest.settledBySourceId ? [contest.settledBySourceId] : [])],
    lines: named.map((candidate): BallotLine => ({ name: ballotName(candidate.name), party: contest.party, votes: total === null ? null : candidate.votes, share: shareOf(total === null ? null : candidate.votes, counted), holder: false })).sort(byVotes),
    notes: [
      ...(contest.special ? ["A special election."] : []),
      ...(contest.system !== "partisan" ? [`Every party shared this ballot. The top ${contest.advance} go on to the general election.`] : []),
      ...(contest.countStatus === "certified" ? [] : ["This count is not certified."]),
      ...(total === null ? ["The state named its unopposed candidate without printing a count."] : []),
    ],
  };
}

let democratic: ReadonlyMap<string, readonly StatePrimaryContest[]> | undefined;
/** Regular Democratic primaries by state, office and district, the newest year first. */
function democraticPrimaries(): ReadonlyMap<string, readonly StatePrimaryContest[]> {
  if (democratic) return democratic;
  const lock = readSourceLock(), root = process.cwd(), map = new Map<string, StatePrimaryContest[]>();
  for (const contest of [...readStatePrimaryResults2026(root, lock).contests, ...readEarlierStatePrimaryResults(root, lock).contests]) {
    if (contest.system !== "partisan" || contest.party !== "Democratic" || contest.special) continue;
    const key = `${contest.stateCode}|${contest.office}|${contest.district ?? ""}`;
    map.set(key, [...(map.get(key) ?? []), contest]);
  }
  return (democratic = map);
}
/** For a seat a Democrat does not hold, who ran for the Democratic nomination. */
function democraticBallots(seat: SeatFacts): Ballot[] {
  if (seat.party === "Democratic") return [];
  const record = seat.chamber === "state_house" || seat.chamber === "state_senate" ? stateLegislativeSeatRecord(seat.id) : undefined;
  const key = record ? statePrimaryKey({ stateCode: record.stateCode, chamber: record.chamber, districtKey: districtKey(record.district) }) : `${seat.stateCode}|${seat.chamber === "house" ? "us_house" : seat.chamber === "senate" ? "us_senate" : "governor"}|${seat.chamber === "house" ? seat.label.slice(3) : ""}`;
  const contests = democraticPrimaries().get(key) ?? [], year = contests[0]?.electionDate.slice(0, 4);
  return contests.filter((contest) => contest.electionDate.slice(0, 4) === year).map((contest, index) => primaryBallot(`democratic-${index}`, `Democratic primary${contest.stage === "runoff" ? " runoff" : ""}, ${year}${contest.position ? `, position ${contest.position}` : ""}`, contest));
}

const partyOf = (printed: string): string => { const party = candidateParty(printed); return party === "Democratic" || party === "Republican" ? party : printed; };
const primaryTitle = (kind: SeatElection["kind"], party: string | null | undefined, year: string): string => kind === "all_party_primary" ? `All-party primary, ${year}` : `${party ?? "Party"} primary, ${year}`;

/** Every retained contest that says who has run here, newest first. */
export function briefBallots(seat: SeatFacts): Ballot[] {
  const ballots: Ballot[] = [], federal = federalBallotsFor(seat.id);
  if (federal) {
    const { primary, presidentialYear, lines } = federal;
    if (primary) ballots.push(primaryBallot("primary", primaryTitle(primary.system === "partisan" ? "party_primary" : "all_party_primary", primary.party, primary.electionDate.slice(0, 4)), primary));
    // A district drawn again since kept its number and little else, so its earlier candidates ran somewhere else.
    for (const [id, general, note] of [["general", federal.general, seat.general?.note], ...(lines ? [] : [["general-presidential-year", presidentialYear, null] as const])] as const) if (general) ballots.push({
      id, title: `${octoberElection(seat) ? "October" : "General"} election, ${general.date.slice(0, 4)}`, date: general.date, places: 1, totalVotes: general.totalVotes, ...(general.page ? { page: general.page, sourceIds: [] } : { sourceIds: ["clerk-text"] }),
      lines: general.unopposed ? [{ name: general.unopposed.name, party: partyOf(general.unopposed.party), votes: null, share: null, holder: false }] : general.candidates.map((candidate) => ({ name: candidate.name, party: partyOf(candidate.party), votes: candidate.votes, share: shareOf(candidate.votes, general.totalVotes), holder: false })),
      notes: [...(general.unopposed ? ["The only candidate, and the state printed no count."] : []), ...(note ? [note] : [])],
    });
  } else {
    const record = stateLegislativeSeatRecord(seat.id), primary = record?.lastPrimary.value, general = record?.lastGeneral.value;
    // Louisiana's October ballot can be the primary and the election at once; it is one ballot here.
    const single = oneBallot(seat), october = octoberElection(seat);
    if (primary && !single) ballots.push(...ballotsOf("primary", october ? `October election, ${primary.electionDate.slice(0, 4)}` : primaryTitle(primary.kind, primary.party, primary.electionDate.slice(0, 4)), primary));
    if (general) ballots.push(...ballotsOf("general", `${single ? "October election" : october ? "November runoff" : "General election"}, ${general.electionDate.slice(0, 4)}`, general).map((ballot) => ({ ...ballot, notes: [...ballot.notes, ...(seat.general?.note ? [seat.general.note] : [])] })));
  }
  const named = federal ? ballots.map((ballot) => ({ ...ballot, lines: markHolder(ballot.lines, federal.holder) })) : ballots, shown = new Set(named.map((ballot) => ballot.title));
  return [...named, ...democraticBallots(seat).filter((ballot) => !shown.has(ballot.title))].sort((left, right) => right.date.localeCompare(left.date));
}

/** Ballots print names their own way, so only a single clear match is marked as the holder. */
function markHolder(lines: readonly BallotLine[], holder: HolderName | null): BallotLine[] {
  const match = holder ? uniqueHolderMatch(holder, lines) : null;
  return lines.map((line) => ({ ...line, holder: line === match }));
}

/** The publisher's own page for a retained source; a derived file leads back to the file it was made from. */
export function sourceLink(id: string, lock: SourceLock = readSourceLock()): Readonly<{ url: string; host: string }> | null {
  for (let entry = findSourceLockEntry(lock, id), steps = 0; entry && steps < 6; steps += 1) {
    if (/^https?:/.test(entry.url)) {
      // An archived copy is named by the site it is a copy of.
      const archived = /^https?:\/\/web\.archive\.org\/web\/[^/]+\/(https?:\/\/.+)$/.exec(entry.url)?.[1];
      return { url: entry.url, host: `${new URL(archived ?? entry.url).host.replace(/^www\./, "")}${archived ? ", archived copy" : ""}` };
    }
    entry = entry.parentIds[0] ? findSourceLockEntry(lock, entry.parentIds[0]) : undefined;
  }
  return null;
}

export interface RaceVotes { readonly race: Race; readonly rows: readonly Readonly<{ evidence: Evidence; votesToWin: number }>[]; readonly aim: Evidence; readonly crowded: readonly Readonly<{ candidates: number; share: number }>[]; readonly values: PlanValues; readonly plan: Plan }
/** The votes each of the seat's elections takes, from every turnout the retained results give. A race that fills several places together has no such number; `planned.shared` says what it took. */
export function votesToWin(seat: SeatFacts, planned: PlanSeat = planSeat(seat)): RaceVotes[] {
  const targets = targetShares();
  return ([planned.race, planned.race === "primary" ? "general" : "primary"] as const).flatMap((race): RaceVotes[] => {
    const turnout = planned.turnout[race];
    if (turnout.length === 0 || planned.shared.some((row) => row.race === race)) return [];
    const candidates = defaultCandidates(planned), aim = targetShare(race, candidates, targets, planned), values = defaultsFor(race, candidates, targets, planned);
    return [{
      race, aim, values, plan: planFor(values),
      rows: turnout.map((evidence) => ({ evidence, votesToWin: Math.floor((evidence.value * aim.value) / 100) + 1 })),
      crowded: race === "primary" && !planned.runoffShare ? candidateCounts(planned).slice(1, 3).map((count) => ({ candidates: count, share: targetShare(race, count, targets, planned).value })) : [],
    }];
  });
}

const whole = (value: number): string => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const points = (value: number): string => { const rounded = Math.round(value); return `${rounded} ${rounded === 1 ? "point" : "points"}`; };

/** How many votes the seat's deciding election takes, at the first turnout the record gives. */
export function votesToWinWords(seat: SeatFacts, races: readonly RaceVotes[] = votesToWin(seat), shared: readonly SharedRace[] = planSeat(seat).shared): string | null {
  const first = races[0], row = first?.rows[0], main = shared.find((one) => one.race === (seat.party === "Republican" ? "general" : "primary"));
  if (main) return sharedWords(main);
  return first && row ? `At the turnout of ${row.evidence.label.startsWith("A ") ? "a" : "the"} ${row.evidence.label.replace(/^A /, "").replace(/^./, (letter) => letter.toLowerCase())} (${whole(row.evidence.value)} votes), ${whole(row.votesToWin)} votes win ${octoberElection(seat) ? "the seat in October without a runoff" : first.race === "general" ? "a two-way general election" : first.aim.value < 50 ? "a place in the general election" : "a two-way primary"}.` : null;
}

/** What the record says about the seat, in sentences. None of them is a recommendation. */
export function briefFindings(seat: SeatFacts, races: readonly RaceVotes[] = votesToWin(seat), ballots: readonly Ballot[] = briefBallots(seat), shared: readonly SharedRace[] = planSeat(seat).shared): string[] {
  const { president, primary, general } = seat, findings: string[] = [], place = seat.chamber === "senate" || seat.chamber === "governor" ? "state" : "district";
  // Somebody else has won the seat: that comes before anything about the holder.
  const next = general?.winner && !general.winner.holds ? general.winner : null, elected = next ? electedWords(seat) : null, party = next && next.party !== "Other" ? next.party : seat.party;
  if (elected) findings.push(elected);
  if (president) {
    const lead = Math.abs(president.margin), who = president.margin >= 0 ? "Kamala Harris" : "Donald Trump", carried = lead === 0 ? `Kamala Harris and Donald Trump tied in the ${place} in 2024.` : `${who} carried the ${place} by ${lead.toFixed(1)} points in 2024.`;
    if (party === "Republican") findings.push(`${carried} ${president.margin > 0 ? `A Republican ${next ? "will hold" : "holds"} a seat that voted for Harris.` : lead < 10 ? "A general election here is close enough to contest." : `A Democrat would have to run well ahead of the party to win ${octoberElection(seat) ? "" : "a general election "}here.`}`);
    else if (octoberElection(seat) && !next) findings.push(`${carried} ${president.margin >= 0 ? "" : "The holder sits in a seat that voted for Trump. "}Louisiana puts every party’s candidates on one October ballot, with a November runoff if nobody passes half${president.margin >= 20 ? ", so another Democrat is usually the main opponent" : ""}.`);
    else findings.push(`${carried} ${president.margin >= 20 ? "The primary usually decides this seat." : president.margin >= 0 ? "A nominee has to win the primary and then a real general election." : `${next ? `${next.name} will sit` : "The holder sits"} in a seat that voted for Trump, so the general election is the harder one.`}`);
  }
  const lines = linesFor(seat);
  if (lines?.changed) findings.push(`The Legislature drew this district again in December 2026. ${cameFrom(lines)} ${formerVote(lines)}, and the last elections were held there.`);
  const single = oneBallot(seat), race = primary && (single ? `October ${primary.year} election` : `${primary.year} primary`), alone = ballots.find((ballot) => ballot.id === (single ? "general" : "primary"))?.lines ?? [];
  // Louisiana: the November count is a runoff of the October one, not a separate election.
  const entry = next ? null : entryTest(seat), october = octoberElection(seat), runoff = october && !single && !next && primary?.share != null && general?.won === true && general.share !== null;
  if (runoff) findings.push(`Nobody passed half on the October ${primary.year} ballot. ${seat.holder} got ${primary.share!.toFixed(1)}% there and won the November runoff with ${general.share!.toFixed(1)}%.`);
  else if (entry) findings.push(`${entry.text}${primary?.holderReason ? ` They were not on the ${primary.year} ballot.` : ""}`);
  else if (primary && !(next && (!primary.contested || primary.share === null))) findings.push(!primary.contested && primary.holderReason ? `${alone.length === 1 ? `Only ${alone[0]!.name} ran` : "No more candidates ran than there were places"} in the ${race}, and ${seat.holder} was not on that ballot.`
    : !primary.contested ? `Nobody ran against ${seat.holder} in the ${race}, so their support inside the party has not been tested since.`
    : primary.share === null ? `The ${race} was contested, but ${seat.holder} was not on that ballot.`
    : primary.kind === "all_party_primary" && primary.lead === null ? `${seat.holder} got ${primary.share.toFixed(1)}% in the ${primary.year} all-party primary, where everybody on the ballot went on to the general election.`
    : primary.won === false ? `${seat.holder} lost the ${race} with ${primary.share.toFixed(1)}%.`
    : `${seat.holder} won the ${race} with ${primary.share.toFixed(1)}%${primary.lead ? `, ${whole(primary.lead)} votes ahead${primary.places > 1 ? " of the first candidate to miss" : ""}` : ""}.`);
  else if (seat.primaryReason && !next && !october) findings.push("Left Field has no result for the last primary here, so how the holder stands inside the party is unknown.");
  // The bills and votes of somebody on the way out stay further down the page; they say nothing about the next holder.
  const peers = next ? null : standingAmongPeers(seat);
  if (peers) findings.push(standingWords(peers, seat.holder));
  if (!next) findings.push(...voteFindings(votesForSeat(seat)));
  const winner = ballots.find((ballot) => ballot.id === "general")?.lines[0];
  if (single || runoff) { /* Said above. */ }
  else if (general && !general.contested) findings.push(`The ${general.year} general election was uncontested.`);
  else if (general?.holderReason && general.places === 1 && winner && !general.winner) findings.push(`${winner.name} won the ${general.year} general election. ${seat.holder} was not on that ballot.`);
  else if (general?.won && general.places === 1 && general.share !== null && (seat.party === "Republican" || Math.abs(general.democraticMargin ?? 100) < 15)) findings.push(`${seat.holder} won the ${october ? `October ${general.year}` : `${general.year} general`} election with ${general.share.toFixed(1)}%.`);
  const votes = votesToWinWords(seat, races, shared);
  if (votes) findings.push(votes);
  const left = leftVoteFor(seat);
  if (left) findings.push(leftVoteWords(left));
  if (president && place === "district") {
    const harris = harrisShare(president), best = [...answersForSeat(seat)].map((answer) => ({ answer, ahead: answer.share - harris })).sort((left, right) => right.ahead - left.ahead)[0];
    if (best && best.ahead >= 3) findings.push(`${best.answer.share.toFixed(1)}% voted ${best.answer.question.stand} in ${best.answer.question.year}, ${points(best.ahead)} more than voted for Harris.`);
  }
  return findings;
}

export const BRIEF_NOTES = {
  answer: { title: "Should we run here?", ask: "Yes, no or not yet, and the main reason. One paragraph.", find: ["The answer in one sentence", "The strongest reason for it", "What would change it"] },
  candidates: { title: "What earlier candidates can tell us", ask: "Who ran before, how they ran and whether they would talk.", find: ["What the runner-up spent and who backed them", "Whether they will run again", "What they would do differently"] },
  holder: { title: "The holder’s record", ask: "Votes, public positions and backers that a voter here would care about.", find: ["Votes and bills on wages, housing, health care and unions", "Who endorsed them last time", "Committee posts, outside work and property", "Any sign that they will retire or seek another office"] },
  money: { title: "Who pays for the holder", ask: "What the holder has raised and from whom, and what the last serious challenger spent.", find: ["Cash on hand in the latest report", "The largest kinds of donor: people, PACs, corporations or the party", "What the last contested race here cost"] },
  organizers: { title: "Groups to talk to", ask: "Groups with members in the district who could knock doors. Public sources only.", find: ["Unions with large workplaces here", "Tenant, faith and neighborhood groups", "The nearest DSA chapter or allied group and its last campaign", "Local officials who might endorse"] },
} as const satisfies Readonly<Record<string, Readonly<{ title: string; ask: string; find: readonly string[] }>>>;
export type BriefNoteId = keyof typeof BRIEF_NOTES;
export const BRIEF_NOTE_IDS = Object.keys(BRIEF_NOTES) as readonly BriefNoteId[];
