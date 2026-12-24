import { uniqueHolderMatch } from "@/rapid-acquisition/holder-name-match";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { ballotName } from "./ballot-name";
import { cityOfArea, filingClosed } from "./city-elections";
import { CLOSE_BELOW, closePrimaries, closePrimaryFor, SAFE_LEAD } from "./close-primaries";
import { standingAmongPeers, standingWords } from "./congress-record";
import { coversState, seatsInRegion, type RegionShare } from "./district-areas";
import { dsaFor, dsaSource, dsaWords } from "./dsa-officeholders";
import { filingEntryFor, type FilingEntry } from "./filing-calendar";
import { houseDemocratFor, mayOpenWords } from "./house-departures";
import { harrisShare } from "./issue-results";
import { enoughVotes, leftSetters, setsTheLeft, votesForSeat, votePeersOf } from "./key-votes";
import { costNorms } from "./legislative-costs";
import { openNorm } from "./open-primaries";
import { moneyForSeat } from "./member-money";
import { entryTest } from "./mid-term-entries";
import { newMemberFor } from "./new-members";
import { nextHolder, type Next } from "./next-holder";
import { primaryChallenges } from "./primary-challenges";
import { leftVoteFor, leftVoteWords, type LeftVote } from "./primary-precincts";
import { safeHouseSeat, votePriceFor } from "./race-cost";
import { answersForSeat, federalBallotsFor, octoberElection, oneBallot, seatFacts, type SeatFacts } from "./seat-facts";
import { seatAhead } from "./seat-ahead";
import { listed } from "./seat-words";
import { filingShut, specialFor } from "./special-elections";
import { linesFor } from "./new-lines";
import { stateLegislativeSeatRecord } from "./state-legislative-seat-record";
import { costOf } from "./vote-price";

/**
 * Every seat an area votes for, sorted by fixed rules into the ones to look at first and the ones to leave alone.
 *
 * The rules read what the rest of the site already shows. Each gives a sentence and the page it comes from, so a reader
 * can check the reason or throw it out. Nothing here is a forecast, and a seat with a missing fact says so and is set
 * apart, never sorted as if the fact were bad.
 */
export const LAST_YEAR = 2028;
/** A Republican's seat this close to even, for president or in its last general, is one to contest. */
export const CLOSE_GENERAL = 10;
export const FEW_OF_DISTRICT = 25, MANY_NEW_PEOPLE = 25, AHEAD_OF_HARRIS = 5, CHALLENGER_FLOOR = 250_000;

export const SHORTLIST_GROUPS = {
  look: "Look at these first", general: "Contest these in the general", defend: "Help the holder keep it", untested: "Nobody has tested the holder", unknown: "Too little is known", leave: "Leave alone for now",
} as const;
export type ShortlistGroup = keyof typeof SHORTLIST_GROUPS;
export const SHORTLIST_OFFICES = { legislature: "The legislature", congress: "Congress and governor" } as const;
export type ShortlistOffice = keyof typeof SHORTLIST_OFFICES | "";
export const parseOffice = (value: string | string[] | undefined): ShortlistOffice => value === "legislature" || value === "congress" ? value : "";
export function shortlistHref(regions: readonly string[], office: ShortlistOffice = ""): string {
  const query = [...(regions.length > 0 ? [`area=${regions.join(",")}`] : []), ...(office ? [`office=${office}`] : [])];
  return `/shortlist${query.length > 0 ? `?${query.join("&")}` : ""}`;
}
export interface Reason { readonly text: string; readonly href: string; /** The page the fact comes from. */ readonly page: string }
export interface ShortlistSeat {
  readonly seat: SeatFacts; readonly area: RegionShare; readonly next: Next; readonly group: ShortlistGroup;
  /** Why it is worth a look, the strongest first. Only these decide whether a seat is on the first list. */
  readonly openings: readonly Reason[];
  /** What else speaks for it. */
  readonly helps: readonly Reason[];
  /** The case against. */
  readonly against: readonly Reason[];
  /** The one line that says why it is in its group. */
  readonly why: Reason;
  /** Harris carried it and its member is 80 or over, so it may open before 2028. It moves no seat to another group. */
  readonly mayOpen: Reason | null;
  /** Where one statewide or citywide primary was counted by district. */
  readonly leftVote: LeftVote | null;
  /** The holder is one of the left's own, by the lists and votes these rules read. */
  readonly ally: boolean;
}

const number = (value: number): string => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const dollars = (value: number): string => `$${number(value)}`;
const percent = (value: number): string => `${value.toFixed(1)}%`;
const seatPage = (seat: SeatFacts, part = ""): string => `/priorities/${encodeURIComponent(seat.id)}${part}`;
/** The list leaves swing districts out, so their link goes to the seat's own page. */
const closeSource = (seat: SeatFacts) => closePrimaries().some((one) => one.seat.id === seat.id) ? { href: `/close-primaries?state=${seat.stateCode}`, page: "Close primaries" } : { href: seatPage(seat, "#votes-title"), page: "Past elections" };
const isLegislature = (seat: SeatFacts): boolean => seat.chamber === "state_house" || seat.chamber === "state_senate";

/** Harris's lead; where no figure for the district exists, the Democrats' lead in its last general. */
export function leanOf(seat: SeatFacts): Readonly<{ lead: number; text: string }> | null {
  const { president, general } = seat, year = general?.year;
  if (president) return { lead: president.margin, text: president.margin === 0 ? "Harris and Trump tied here in 2024" : `${president.margin > 0 ? "Harris" : "Trump"} carried it by ${Math.abs(president.margin).toFixed(1)} points in 2024` };
  if (general?.democraticMargin != null) return { lead: general.democraticMargin, text: `The ${general.democraticMargin >= 0 ? "Democrat" : "Republican"} won by ${Math.abs(general.democraticMargin).toFixed(1)} points in ${year}` };
  if (general && general.republicans === 0 && (general.democrats ?? 0) > 0) return { lead: 100, text: `No Republican ran in ${year}` };
  if (general && general.democrats === 0 && (general.republicans ?? 0) > 0) return { lead: -100, text: `No Democrat ran in ${year}` };
  return null;
}

/** The winner's share of a legislative seat's last general, for a winner who does not hold the seat yet. */
function topShare(seat: SeatFacts): number | null {
  const votes = (stateLegislativeSeatRecord(seat.id)?.lastGeneral.value?.candidates ?? []).map((line) => line.votes.value ?? 0), total = votes.reduce((sum, value) => sum + value, 0);
  return total > 0 ? (100 * Math.max(...votes)) / total : null;
}

/** Somebody new to a seat won an open primary, often with many running, so what counts is how near the next one came and not their share. */
export const NEW_LEAD = 10;
const newTest = (lead: number | null): "close" | "won" | null => lead === null ? null : lead < NEW_LEAD ? "close" : "won";
const pointsAhead = (lead: number | null): string => lead === null ? "" : `, ${lead.toFixed(1)} ${lead.toFixed(1) === "1.0" ? "point" : "points"} ahead`;

interface AllPartyLine { readonly name: string; readonly party: string | null; readonly votes: number | null; readonly mine: boolean }
/** The names on a seat's last all-party ballot, with the party each ran under where the count prints it. */
function allPartyLines(seat: SeatFacts, next: Next): readonly AllPartyLine[] {
  if (isLegislature(seat)) {
    const ballot = stateLegislativeSeatRecord(seat.id)?.lastPrimary.value, holder = ballot?.holder.value?.ballotName;
    return (ballot?.candidates ?? []).filter(({ writeIn }) => !writeIn).map(({ name, party, votes }) => ({ name, party: party.value, votes: votes.value, mine: next.isNew ? ballotName(name) === next.name : name === holder }));
  }
  const ballot = federalBallotsFor(seat.id), lines = (ballot?.primary?.candidates ?? []).filter(({ writeIn }) => !writeIn), holder = !next.isNew && ballot?.holder ? uniqueHolderMatch(ballot.holder, lines) : null;
  return lines.map((line) => ({ name: line.name, party: line.party ?? null, votes: ballot?.primary?.unopposedWithoutCount ? null : line.votes, mine: line === holder || (next.isNew && ballotName(line.name) === next.name) }));
}
/** How somebody did against the other Democrats on a ballot every party shared; null where the ballot does not say who was one. */
function amongDemocrats(lines: readonly AllPartyLine[], name: string, year: number, ballot = `in the ${year} all-party primary`): Pick<Primary, "test"> & { readonly text: string } | null {
  const mine = lines.find((line) => line.mine), others = lines.filter((line) => line !== mine && line.party === "Democratic");
  if (mine?.party !== "Democratic" || lines.some((line) => line.party === null)) return null;
  if (others.length === 0) return { test: "alone", text: `No other Democrat ran against ${name} in ${year}.` };
  if (mine.votes === null || others.some((line) => line.votes === null)) return null;
  const all = [mine, ...others].reduce((sum, line) => sum + line.votes!, 0), share = all > 0 ? (100 * mine.votes) / all : null;
  return share === null ? null : { test: share < CLOSE_BELOW ? "close" : "won", text: `${name} got ${percent(share)} of the votes for Democrats ${ballot}, against ${others.length === 1 ? "one other" : `${others.length} others`}.` };
}

/** What the last primary says about the person who will hold the seat. `test` is null where it says nothing, with the reason in `gap`. */
interface Primary { readonly test: "close" | "won" | "alone" | null; readonly reason: Reason }
function primaryOf(seat: SeatFacts, next: Next): Primary {
  const { primary, general } = seat, name = next.name ?? "The new member", page = { href: seatPage(seat, "#votes-title"), page: "Past elections" }, october = octoberElection(seat);
  if (next.appointed) return { test: null, reason: { text: `${name} was appointed and has not faced voters for this seat.`, ...page } };
  // Two Democrats in November is a primary by another name, and the only test a top-two state gives.
  if (general?.contested && general.republicans === 0 && (general.democrats ?? 0) > 1 && general.places === 1 && (next.isNew ? next.party === "Democratic" : general.won === true)) {
    const share = next.isNew ? general.winner?.share ?? topShare(seat) : general.share;
    if (share !== null) return { test: share < CLOSE_BELOW ? "close" : "won", reason: { text: next.isNew ? `${name} is new, and won the ${general.year} general against another Democrat with ${percent(share)}.` : `${name} faced another Democrat in the ${!october ? `${general.year} general` : oneBallot(seat) ? `October ${general.year} election` : `November ${general.year} runoff`} and won with ${percent(share)}.`, ...page } };
  }
  if (next.isNew) {
    const first = newMemberFor(seat.id)?.primary;
    if (first && !first.oneBallot) return first.running === 1 || first.share === undefined ? { test: "alone", reason: { text: `Nobody else ran in the primary ${name} won.`, href: `/new-members?state=${seat.stateCode}`, page: "New members" } }
      : { test: newTest(first.runoff ? 2 * first.runoff - 100 : first.nextShare === undefined ? null : first.share - first.nextShare), reason: { text: `${name} is new, and won the 2026 primary with ${percent(first.share)} ${first.running === 2 ? "against one other" : `of the vote in a field of ${first.running}`}${first.runoff ? `, then a runoff with ${percent(first.runoff)}` : first.nextShare === undefined ? "" : pointsAhead(first.share - first.nextShare)}.`, href: `/new-members?state=${seat.stateCode}`, page: "New members" } };
    const ballot = isLegislature(seat) && next.name ? stateLegislativeSeatRecord(seat.id)?.lastPrimary.value : null, lines = (ballot?.candidates ?? []).filter(({ writeIn }) => !writeIn), mine = lines.find((line) => ballotName(line.name) === next.name), votes = lines.reduce((sum, line) => sum + (line.votes.value ?? 0), 0);
    if (ballot?.kind === "party_primary" && ballot.places === 1 && ballot.party === next.party && ballot.electionDate.startsWith("2026") && mine) {
      if (lines.length === 1) return { test: "alone", reason: { text: `${name} is new, and nobody else ran in the 2026 primary.`, ...page } };
      if (mine.votes.value !== null && votes > 0) { const share = (100 * mine.votes.value) / votes, lead = share - (100 * Math.max(...lines.filter((line) => line !== mine).map((line) => line.votes.value ?? 0))) / votes; return { test: newTest(lead), reason: { text: `${name} is new, and won the 2026 primary with ${percent(share)} ${lines.length === 2 ? "against one other" : `of the vote in a field of ${lines.length}`}${pointsAhead(lead)}.`, ...page } }; }
    }
    const shared = ballot?.kind === "all_party_primary" && ballot.electionDate.startsWith("2026") ? amongDemocrats(allPartyLines(seat, next), name, 2026) : null;
    if (shared) return { test: shared.test, reason: { text: shared.text, ...page } };
    return { test: null, reason: { text: next.name ? `${name} is new, and how they won their primary is not in the record kept here.` : "Somebody new won it in 2026, and the record kept here does not say how their primary went.", ...page } };
  }
  const entry = entryTest(seat);
  if (entry) return { test: entry.test, reason: { text: entry.text, ...page } };
  if (!primary) return { test: null, reason: { text: `The record kept here has no primary for it${general?.won ? `, only that ${name} won the ${general.year} general` : ""}.`, ...page } };
  if (primary.holderReason) return { test: null, reason: { text: `${name} was not on the ${october ? `October ${primary.year}` : `${primary.year} primary`} ballot${general?.won ? `, and won the ${general.year} general` : ""}.`, ...page } };
  if (primary.kind === "all_party_primary") {
    const shared = amongDemocrats(allPartyLines(seat, next), name, primary.year, october ? `on the October ${primary.year} ballot` : undefined);
    if (shared) return { test: shared.test, reason: { text: shared.text, ...page } };
    const count = isLegislature(seat) ? stateLegislativeSeatRecord(seat.id)?.lastPrimary.value?.candidates.filter(({ writeIn }) => !writeIn).length : federalBallotsFor(seat.id)?.primary?.candidates.filter(({ writeIn }) => !writeIn).length;
    if (count === 1 || (count === 2 && general?.democrats === 1 && (general.republicans ?? 0) > 0)) return { test: "alone", reason: { text: `No other Democrat ran against ${name} in ${primary.year}.`, ...page } };
    return { test: null, reason: { text: `Every party shared the ${october ? `October ${primary.year}` : `${primary.year} primary`} ballot, and the count kept here does not say which of ${name}’s opponents were Democrats.`, ...page } };
  }
  if (!primary.contested) return { test: "alone", reason: { text: `Nobody ran against ${name} in the ${primary.year} primary.`, ...page } };
  if (primary.share === null || primary.won === false) return { test: null, reason: { text: `${name} did not win the ${primary.year} primary.`, ...page } };
  const lead = primary.lead !== null && primary.lead > 0 ? primary.lead : null;
  if (primary.places > 1) {
    const close = lead !== null && primary.holderVotes !== null && lead < primary.holderVotes / 10;
    return { test: lead === null ? null : close ? "close" : "won", reason: { text: `${name} won one of ${primary.places} nominations in ${primary.year}${lead === null ? "" : `, ${number(lead)} votes ahead of the first to miss`}.`, ...page } };
  }
  const close = closePrimaryFor(seat.id);
  if (close) return { test: "close", reason: { text: `${name} won the ${primary.year} primary with ${percent(close.share)}, ${close.runoff ? `then the runoff by ${number(close.lead)} votes over ${close.runoff.next.name}` : `${number(close.lead)} votes ahead of ${close.next.name}`}.`, ...closeSource(seat) } };
  return { test: primary.share < CLOSE_BELOW ? "close" : "won", reason: { text: `${name} won the ${primary.year} primary with ${percent(primary.share)}${lead === null ? "" : `, ${number(lead)} votes ahead`}.`, ...page } };
}

/** The seat's own answers beside its vote for Harris: the issue that ran furthest ahead. */
function issueAhead(seat: SeatFacts): Reason[] {
  if (!seat.president) return [];
  const harris = harrisShare(seat.president), best = answersForSeat(seat).map((answer) => ({ answer, ahead: answer.share - harris })).sort((left, right) => right.ahead - left.ahead)[0];
  return best && best.ahead >= AHEAD_OF_HARRIS ? [{ text: `${percent(best.answer.share)} voted ${best.answer.question.stand} in ${best.answer.question.year}, ${number(best.ahead)} points more than voted for Harris.`, href: seatPage(seat, "#issues-title"), page: "Ballot questions" }] : [];
}

/** What the seat's Democrats made of the candidate Bernie Sanders endorsed, where they differ from the whole state or city. */
export const LEFT_VOTE_GAP = 5;
function leftReason(seat: SeatFacts, vote: LeftVote | null): Readonly<{ gap: number; reason: Reason }> | null {
  const gap = vote ? vote.here - vote.whole : 0;
  return vote && Math.abs(gap) >= LEFT_VOTE_GAP ? { gap, reason: { text: leftVoteWords(vote), href: seatPage(seat, `/primary?contest=${vote.primary.id}`), page: "Votes by precinct" } } : null;
}

function recordAgainstTheLeft(seat: SeatFacts, next: Next): Readonly<{ opening: Reason | null; /** They vote with the left nearly every time. */ ally: Reason | null; helps: readonly Reason[] }> {
  const row = next.isNew ? undefined : votesForSeat(seat), helps: Reason[] = [], peers = next.isNew ? null : standingAmongPeers(seat), money = next.isNew ? undefined : moneyForSeat(seat);
  if (peers && peers.middle - peers.signed >= 3) helps.push({ text: standingWords(peers, seat.holder), href: seatPage(seat, "#record-title"), page: "Bills" });
  if (money?.raised && money.raised.share.pacs >= 50) helps.push({ text: `${number(money.raised.share.pacs)}% of what ${seat.holder} raised came from PACs, and ${money.raised.share.small < 1 ? "under 1" : number(money.raised.share.small)}% from people who gave $200 or less.`, href: seatPage(seat, "#paid-title"), page: "Who pays the member" });
  if (money && money.aipac.since >= 100_000) helps.push({ text: `AIPAC’s PAC has sent ${seat.holder} ${dollars(money.aipac.since)}.`, href: seatPage(seat, "#paid-title"), page: "Who pays the member" });
  if (!row || row.side !== "D" || !enoughVotes(row)) return { opening: null, ally: null, helps };
  const middle = votePeersOf(row), words = `${seat.holder} voted against the left on ${row.against} of ${row.counted} votes that split ${middle.name}. The middle one did on ${middle.against} of ${middle.votes}.`, from = { href: seatPage(seat, "#voted-title"), page: "Votes" };
  if (row.against * 3 >= row.counted) return { opening: { text: words, ...from }, ally: null, helps };
  return { opening: null, ally: row.against * 10 <= row.counted ? { text: setsTheLeft(seat) ? `${seat.holder} is one of ${leftSetters(seat)} whose votes are what these rules call the left’s side.` : row.against === 0 ? `${seat.holder} took the left’s side on all ${row.counted} votes that split ${middle.name}.` : words, ...from } : null, helps };
}

/** Challengers to a sitting House Democrat since 2018 who had raised less than the floor three weeks out. */
const underFloor = (): Readonly<{ tried: number; won: number }> => { const list = primaryChallenges().filter(({ raised }) => raised !== null && raised.dollars < CHALLENGER_FLOOR); return { tried: list.length, won: list.filter(({ won }) => won).length }; };

const called = (name: string): string => /(?:Caucus|Committee|Movement|Party|Socialists of America)$/.test(name) ? `the ${name}` : name;
/** All of them where they are few, Bernie Sanders first; else two and a count. */
function backers(names: readonly string[]): string {
  const sorted = [...names].sort((one, two) => Number(two === "Bernie Sanders") - Number(one === "Bernie Sanders")).map(called);
  return sorted.length > 3 ? `${sorted[0]}, ${sorted[1]} and ${sorted.length - 2} other left groups` : listed(sorted);
}

/** A seat judged on its own, with no area to compare it with. */
const WHOLE: RegionShare = { people: 0, ofRegion: 0, ofDistrict: 100 };
function sortSeat(seat: SeatFacts, area: RegionShare, now: Date): ShortlistSeat {
  const dsa = dsaFor(seat.id), winner = nextHolder(seat), next: Next = winner.name === null && dsa && !dsa.oneOf ? { ...winner, name: dsa.name } : winner, lean = leanOf(seat), name = next.name ?? "the new member", race = specialFor(seat.id, now), shut = race !== null && filingShut(race, now), ahead = seatAhead(seat, now), primary = primaryOf(seat, next), statewide = coversState(seat), openings: Reason[] = [], helps: Reason[] = [], against: Reason[] = [];
  const leanReason: Reason = lean ? { text: `${lean.text}.`, href: seatPage(seat), page: "Seat page" } : { text: seat.presidentReason ?? "How the district votes is not in the record kept here.", href: seatPage(seat), page: "Seat page" };
  const back = lean && lean.lead > 0 ? houseDemocratFor(seat.id) : undefined, may = back && mayOpenWords(back), mayOpen: Reason | null = may ? { text: may, href: "/may-open", page: "Seats that may open" } : null;
  let ally: Reason | null = null;
  const vote = leftVoteFor(seat), base = { seat, area, next, mayOpen, leftVote: vote }, done = (group: ShortlistGroup, why: Reason): ShortlistSeat => ({ ...base, group, openings, helps, against, why, ally: ally !== null });

  if (ahead && ahead.kind !== "limit" && !shut) openings.push({ text: ahead.kind === "open" ? `${next.appointed ? `Nobody elected to it defends it in ${seat.nextElection}` : `Nobody defends it in ${seat.nextElection}`}. ${ahead.text}` : ahead.text.replace(/^voters/, "Voters"), href: ahead.page, page: ahead.kind === "open" ? "Open seats" : "Special elections" });
  const empty = openings.length > 0;

  if (area === WHOLE) { /* No area was named. */ } else if (statewide) against.push({ text: "The whole state votes for it, not only your area.", href: seatPage(seat), page: "Seat page" });
  else if (area.ofDistrict < FEW_OF_DISTRICT) against.push({ text: `${area.ofDistrict < 1 ? "Under 1%" : `Only ${number(area.ofDistrict)}%`} of the people it covers live in your area.`, href: seatPage(seat, "#places-title"), page: "Who lives there" });

  if (shut) return done("leave", { text: `Filing has closed for the special election that fills it. Look again once somebody has won.`, href: ahead?.page ?? "/special-elections", page: "Special elections" });
  if (!race && (seat.nextElection === null || seat.nextElection > LAST_YEAR)) return done(seat.nextElection === null ? "unknown" : "leave", { text: seat.nextElection === null ? "Its next election is not in the record kept here." : `It is not on the ballot until ${seat.nextElection}.`, href: seatPage(seat), page: "Seat page" });

  if (next.party === "Other") return done("unknown", { text: `${next.name ?? "Its holder"} belongs to neither major party, and these rules cannot say which side that puts them on.`, href: seatPage(seat), page: "Seat page" });
  helps.push(...issueAhead(seat));
  const asked = leftReason(seat, vote);
  if (asked && asked.gap > 0) helps.push(asked.reason);
  if (mayOpen) helps.push(mayOpen);
  const lines = linesFor(seat);
  if (lines?.changed && !empty && lines.kept <= 100 - MANY_NEW_PEOPLE) helps.push({ text: `${number(100 - lines.kept)}% of its people were in another district until December 2026, so ${name} has not represented them.`, href: seatPage(seat, "#lines-title"), page: "District lines" });
  // How close the last election was says nothing about a district drawn again since.
  const lastClose = !lines?.changed && seat.general?.democraticMargin != null && Math.abs(seat.general.democraticMargin) <= CLOSE_GENERAL;
  // Once the holder is leaving, their record and how safe they were say nothing about the next primary.
  const left = newMemberFor(seat.id)?.left ?? [], record = empty ? null : recordAgainstTheLeft(seat, next), checked = next.isNew ? null : closePrimaryFor(seat.id)?.checked;
  ally = empty ? null : dsa ? { text: dsaWords(dsa, next.isNew), href: dsaSource(dsa).url, page: dsaSource(dsa).label } : left.length > 0 ? { text: `${name} is new, and ${backers(left.map(({ endorser }) => endorser.name))} endorsed them.`, href: "/endorsements", page: "Endorsements" } : record!.ally;
  if (!ally && (next.party !== "Democratic" || (lean !== null && lean.lead < 0))) {
    if (lean === null) return done("unknown", leanReason);
    const party = next.party === "Democratic" ? "A Democrat" : "A Republican";
    if (next.party === "Democratic" && !empty) return done("leave", { ...leanReason, text: `${leanReason.text} A Democrat ${next.isNew ? "will hold" : "holds"} it, so the general election is the harder one and a primary puts the seat at risk.` });
    if (lean.lead < -CLOSE_GENERAL && !lastClose) return done("leave", leanReason);
    if (lastClose && seat.president) helps.push({ text: `Its ${seat.general!.year} general election was decided by ${Math.abs(seat.general!.democraticMargin!).toFixed(1)} points.`, href: seatPage(seat, "#votes-title"), page: "Past elections" });
    if (seat.general?.democrats === 0) helps.push({ text: `No Democrat ran for it in ${seat.general.year}.`, href: seatPage(seat, "#votes-title"), page: "Past elections" });
    if (next.isNew && !next.appointed) helps.push({ text: `${next.name ?? "Its holder"} has only just won it.`, href: seatPage(seat, "#votes-title"), page: "Past elections" });
    if (lean.lead < 0) against.push({ ...leanReason, text: `${lean.text}, so a nominee has to win people who voted for him.` });
    return done("general", { ...leanReason, text: `${party} ${next.isNew ? "will hold" : "holds"} it. ${leanReason.text}` });
  }

  if (record) {
    if (primary.test === "close") openings.push(primary.reason); else if (primary.test !== null) against.push(primary.reason);
    if (record.opening) openings.push(record.opening);
    helps.push(...record.helps);
    if (checked && checked.backers.length > 0) helps.push({ text: `The runner-up was ${checked.backers.some(({ kind }) => kind === "endorsed") ? "endorsed" : "listed"} by ${listed([...new Set(checked.backers.map((one) => one.name))])}.`, ...closeSource(seat) });
    if (seat.chamber === "house") { const { tried, won } = underFloor(); against.push({ text: `Of the ${number(tried)} primary challenges to a sitting House Democrat since 2018 that had raised under ${dollars(CHALLENGER_FLOOR)} three weeks out, ${won === 0 ? "none" : won} won.`, href: "/challengers", page: "Challengers" }); }
  }
  if (asked && asked.gap < 0) against.push(asked.reason);
  if (lean && lean.lead < SAFE_LEAD) against.push({ ...leanReason, text: `${lean.text}, so winning the primary leaves a real general election to win.` });
  if (!lean) against.push(leanReason);

  if (ally) {
    const close = primary.test === "close", general = lean !== null && lean.lead < CLOSE_GENERAL ? leanReason : lastClose ? { text: `The ${seat.general!.year} general election was decided by ${Math.abs(seat.general!.democraticMargin!).toFixed(1)} points.`, href: seatPage(seat, "#votes-title"), page: "Past elections" } : null;
    return close ? done("defend", { ...primary.reason, text: `${ally.text} ${primary.reason.text.replace(`${name} is new, and won`, "They won").replace(`${name} won`, "They won")}${general ? ` ${general.text}` : ""}` }) : general ? done("defend", { ...general, text: `${ally.text} ${general.text}` }) : done("leave", ally);
  }
  if (openings.length > 0) return done("look", openings[0]!);
  if (primary.test === "alone") return done("untested", primary.reason);
  if (primary.test === null) return done("unknown", primary.reason);
  return done("leave", primary.reason);
}

/** How the same rules sort one seat, whoever is asking. */
export const seatCase = (seat: SeatFacts, now = new Date()): ShortlistSeat => sortSeat(seat, WHOLE, now);
const VERDICTS: Readonly<Record<ShortlistGroup, string>> = {
  look: "Look at this one first", general: "Contest it in the general", defend: "Help the holder keep it", untested: "Nobody has tested the holder", unknown: "Too little is known to say", leave: "Leave it alone for now",
};
/** One seat's group in a few words. */
export const verdictOf = ({ group, ally }: Pick<ShortlistSeat, "group" | "ally">): string => group === "leave" && ally ? "Not one to run against" : VERDICTS[group];

const RANK = Object.keys(SHORTLIST_GROUPS) as readonly ShortlistGroup[];
const leftGap = ({ leftVote }: ShortlistSeat): number => leftVote ? leftVote.here - leftVote.whole : -100;
/** More openings first, then seats with more of their people in the area, then Harris's best districts. Where nobody has tested the holder, the vote for the left's candidate comes before Harris's. */
export function shortlist(regions: readonly string[], office: ShortlistOffice = "", now = new Date()): readonly ShortlistSeat[] {
  const shares = seatsInRegion(regions), names = new Intl.Collator("en-US", { numeric: true });
  return seatFacts().flatMap((seat) => { const area = shares.get(seat.id); return area && (office === "" || isLegislature(seat) === (office === "legislature")) ? [sortSeat(seat, area, now)] : []; })
    .sort((left, right) => RANK.indexOf(left.group) - RANK.indexOf(right.group) || right.openings.length - left.openings.length || Number(coversState(left.seat)) - Number(coversState(right.seat)) || Math.round(right.area.ofDistrict / 10) - Math.round(left.area.ofDistrict / 10)
      || (left.group === "untested" ? leftGap(right) - leftGap(left) : 0)
      || (left.group === "general" ? Math.abs(left.seat.president?.margin ?? 99) - Math.abs(right.seat.president?.margin ?? 99) : (right.seat.president?.margin ?? -99) - (left.seat.president?.margin ?? -99)) || names.compare(left.seat.label, right.seat.label));
}

/** What the middle winner spent on a seat like this, where the state's reports have been counted. Elsewhere, what the votes to win would cost at the price paid in Massachusetts. */
export function costFor(seat: SeatFacts, open: boolean, votes: number | null = null): Reason | null {
  const safe = open ? safeHouseSeat(seat) : null;
  if (safe !== null) return { text: `The middle winner of an open primary for a ${safe ? "safe" : "closer"} House seat had paid out ${dollars(Math.round(openNorm(safe).middle / 10_000) * 10_000)} by primary day.`, href: "/open-seat-primaries", page: "Open House seats" };
  const norm = seat.stateCode === "MA" ? costNorms().find(({ chamber, held }) => chamber === seat.chamber && held === !open) : undefined;
  const price = !norm && votes !== null && isLegislature(seat) && seat.party === "Democratic" ? votePriceFor(seat) : null;
  if (price && votes !== null) { const [low, high] = costOf(votes, price); return { text: `${number(votes)} votes would cost ${dollars(low)} to ${dollars(high)} at the ${dollars(price.low)} to ${dollars(price.high)} a vote that the middle half of winners paid in Massachusetts. No campaign totals for ${US_STATE_NAMES[seat.stateCode]} are kept here.`, href: "/legislative-costs", page: "What primaries cost in Massachusetts" }; }
  return norm ? { text: `The middle winner of a contested ${norm.chamber === "state_house" ? "house" : "senate"} primary ${norm.held ? "against a member" : "with no Democratic member running"} spent ${dollars(Math.round(norm.winner / 1000) * 1000)}.`, href: "/legislative-costs", page: "What primaries cost in Massachusetts" } : null;
}

export interface FilingGroup { readonly entry: FilingEntry; readonly seats: readonly SeatFacts[] }
/** Filing days for the seats worth a look, the soonest first. A special election keeps its own dates. */
export function filingDays(rows: readonly ShortlistSeat[], now = new Date()): readonly FilingGroup[] {
  const days = new Map<string, { entry: FilingEntry; seats: SeatFacts[] }>();
  for (const { seat, group } of rows) {
    if (group === "leave" || group === "unknown" || specialFor(seat.id, now)) continue;
    const entry = filingEntryFor(seat); if (!entry) continue;
    const found = days.get(entry.id); if (found) found.seats.push(seat); else days.set(entry.id, { entry, seats: [seat] });
  }
  return [...days.values()].sort((left, right) => (left.entry.deadline.date ?? `${left.entry.year + 1}`).localeCompare(right.entry.deadline.date ?? `${right.entry.year + 1}`));
}

/** City elections of 2027 in the chosen places where filing has not closed. */
export const openCities = (regions: readonly string[], now = new Date()) => regions.flatMap((code) => cityOfArea(code) ?? []).filter((city) => !filingClosed(city, now));
