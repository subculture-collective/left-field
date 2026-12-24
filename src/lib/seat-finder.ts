import newcomers from "@/rapid-acquisition/new-members-2027.json";
import { BALLOT_QUESTIONS, QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";
import { MEMBER_RECORD_ISSUES } from "@/rapid-acquisition/member-records";
import { stateNameStartsWith } from "@/rapid-acquisition/us-states";

import { recordForSeat, signedOn, signedShare, signedSince, type Signed } from "./congress-record";
import { regionCodes, seatsInRegion, type RegionShare } from "./district-areas";
import { dsaFor } from "./dsa-officeholders";
import { electionHeld } from "./election-years";
import type { PriorityChamber } from "./house-priority-index";
import { enoughVotes, votesForSeat, type MemberVotes } from "./key-votes";
import { AIPAC_COVERED, moneyForSeat, type MemberMoney } from "./member-money";
import { openSeatFor, termLimitFor } from "./open-seats";
import { toCsv } from "./polling/csv";
import { answersForSeat, CHAMBER_NAMES, type SeatAnswer, type SeatContest, type SeatFacts, type SeatPeople } from "./seat-facts";
import { searchWords, seatHasWords } from "./seat-search";
import { specialFor } from "./special-elections";

/**
 * The finder's filters, sorts and spreadsheet. Every choice lives in the page's
 * address, so a list can be linked to, repeated after the next data refresh and
 * downloaded with the same rows it shows.
 */
type Choice = Readonly<{ label: string; test: (seat: SeatFacts) => boolean }>;

const NEW_SEATS: ReadonlySet<string> = new Set(newcomers.members.map(({ seat }) => seat));
/** The holder's share where it can be read as a two-way test: one nominee, more than one candidate, one party. */
export const partyPrimaryShare = (seat: SeatFacts): number | null =>
  seat.primary?.kind === "party_primary" && seat.primary.contested && seat.primary.places === 1 ? seat.primary.share : null;
const wonUnder = (limit: number) => (seat: SeatFacts): boolean => { const share = partyPrimaryShare(seat); return share !== null && share < limit && seat.primary!.won !== false; };
/** Only where one seat was filled and the holder won it. Leading a first round and losing the runoff is not winning. */
const winningLead = (contest: SeatContest | null): number | null => contest?.places === 1 && contest.won === true && contest.lead !== null && contest.lead > 0 ? contest.lead : null;
const primaryLead = (seat: SeatFacts): number | null => seat.primary?.kind === "party_primary" ? winningLead(seat.primary) : null;
const wonBy = (votes: number) => (seat: SeatFacts): boolean => (primaryLead(seat) ?? Infinity) < votes;
const margin = (seat: SeatFacts): number | null => seat.president?.margin ?? null;

export const PARTY_CHOICES: Readonly<Record<string, Choice>> = {
  D: { label: "Democratic", test: (seat) => seat.party === "Democratic" },
  R: { label: "Republican", test: (seat) => seat.party === "Republican" },
  O: { label: "Neither", test: (seat) => seat.party === "Other" },
  S: { label: "DSA members and endorsees, from January 2027", test: (seat) => dsaFor(seat.id) !== undefined },
};
export const PRIMARY_CHOICES: Readonly<Record<string, Choice>> = {
  under50: { label: "Holder won with under 50%", test: wonUnder(50) },
  under55: { label: "Holder won with under 55%", test: wonUnder(55) },
  under60: { label: "Holder won with under 60%", test: wonUnder(60) },
  under70: { label: "Holder won with under 70%", test: wonUnder(70) },
  by500: { label: "Holder won by under 500 votes", test: wonBy(500) },
  by2000: { label: "Holder won by under 2,000 votes", test: wonBy(2000) },
  lost: { label: "Holder lost", test: (seat) => seat.primary?.won === false },
  contested: { label: "Contested", test: (seat) => seat.primary?.contested === true },
  unopposed: { label: "Unopposed", test: (seat) => seat.primary?.contested === false },
  none: { label: "None on record", test: (seat) => seat.primary === null },
};
export const GENERAL_CHOICES: Readonly<Record<string, Choice>> = {
  no_democrat: { label: "No Democrat ran", test: (seat) => seat.general !== null && seat.general.democrats === 0 },
  no_republican: { label: "No Republican ran", test: (seat) => seat.general !== null && seat.general.republicans === 0 },
  new: { label: "Somebody new won in 2026", test: (seat) => NEW_SEATS.has(seat.id) },
  within5: { label: "Decided by 5 points or less", test: (seat) => close(seat, 5) },
  within10: { label: "Decided by 10 points or less", test: (seat) => close(seat, 10) },
  none: { label: "Not on record", test: (seat) => seat.general === null },
};
export const PRESIDENT_CHOICES: Readonly<Record<string, Choice>> = {
  harris: { label: "Harris carried it", test: (seat) => (margin(seat) ?? 0) > 0 },
  harris10: { label: "Harris by 10 or more", test: (seat) => (margin(seat) ?? 0) >= 10 },
  harris30: { label: "Harris by 30 or more", test: (seat) => (margin(seat) ?? 0) >= 30 },
  trump: { label: "Trump carried it", test: (seat) => (margin(seat) ?? 0) < 0 },
  within5: { label: "Within 5 points", test: (seat) => { const value = margin(seat); return value !== null && Math.abs(value) <= 5; } },
  crossed: { label: "Carried by the other party", test: (seat) => { const value = margin(seat); return value !== null && ((seat.party === "Republican" && value > 0) || (seat.party === "Democratic" && value < 0)); } },
  none: { label: "No figure", test: (seat) => seat.president === null },
};
/** Who will be on the ballot next. */
export const BALLOT_CHOICES: Readonly<Record<string, Choice>> = {
  open: { label: "No incumbent next time", test: (seat) => openSeatFor(seat.id) !== null },
  special: { label: "Special election called or due", test: (seat) => specialFor(seat.id) !== null },
};
/** Who pays for a member of Congress. Seats with no such figure match none of these. */
const money = (test: (row: MemberMoney) => boolean) => (seat: SeatFacts): boolean => { const row = moneyForSeat(seat); return row !== undefined && test(row); };
const raised = (test: (row: MemberMoney & { raised: NonNullable<MemberMoney["raised"]> }) => boolean) => money((row) => row.raised !== null && test(row as MemberMoney & { raised: NonNullable<MemberMoney["raised"]> }));
export const MONEY_CHOICES: Readonly<Record<string, Choice>> = {
  small5: { label: "Under 5% from small donors", test: raised((row) => row.raised.share.small < 5) },
  small30: { label: "30% or more from small donors", test: raised((row) => row.raised.share.small >= 30) },
  pacs50: { label: "Half or more from PACs", test: raised((row) => row.raised.share.pacs >= 50) },
  corporate: { label: "$500,000 or more from corporations’ PACs", test: raised((row) => row.corporate.dollars >= 500_000) },
  no_corporate: { label: "Nothing from corporations’ PACs", test: raised((row) => row.corporate.dollars === 0) },
  aipac: { label: `Money through AIPAC’s PAC since ${AIPAC_COVERED[0].slice(0, 4)}`, test: money((row) => row.aipac.since > 0) },
  aipac_million: { label: "$1 million or more through AIPAC’s PAC", test: money((row) => row.aipac.since >= 1_000_000) },
  no_aipac: { label: "Nothing through AIPAC’s PAC", test: money((row) => row.aipac.since === 0) },
};
/** How a Democrat in Congress voted where the party split. Republicans were against the left on almost all of them, so they match none of these. */
const voted = (test: (row: MemberVotes) => boolean) => (seat: SeatFacts): boolean => { const row = votesForSeat(seat); return row !== undefined && row.side === "D" && enoughVotes(row) && test(row); };
export const VOTES_CHOICES: Readonly<Record<string, Choice>> = {
  never: { label: "Democrats who never voted against the left", test: voted((row) => row.against === 0) },
  third: { label: "Democrats, against the left a third of the time or more", test: voted((row) => row.against * 3 >= row.counted) },
  half: { label: "Democrats, against the left half the time or more", test: voted((row) => row.against * 2 >= row.counted) },
  crossed: { label: "Democrats, with most Republicans on 5% or more", test: voted((row) => (row.crossedShare ?? 0) >= 5) },
};
export const SCORED_CHOICES: Readonly<Record<string, Choice>> = {
  yes: { label: "Scored", test: (seat) => seat.score !== null },
  no: { label: "Not scored", test: (seat) => seat.score === null },
};
export const PEOPLE_CHOICES = {
  renters: "Renter households",
  rentBurdened: "Renters paying 30% or more of income",
  under30: "Adults under 30",
  college: "Bachelor's degree or more",
  poverty: "Below the poverty line",
  transit: "Commute by public transit",
  black: "Black residents",
  hispanic: "Hispanic residents",
  asian: "Asian residents",
  white: "White residents",
} as const satisfies Partial<Record<keyof SeatPeople, string>>;
export type PeopleKey = keyof typeof PEOPLE_CHOICES;
export const SHARE_STEPS = [5, 10, 20, 30, 40, 50, 60, 70, 80] as const;
export const SUPPORT_STEPS = [40, 50, 55, 60, 65, 70, 75, 80] as const;

const close = (seat: SeatFacts, points: number): boolean => seat.general?.democraticMargin != null && Math.abs(seat.general.democraticMargin) <= points;

/** Smallest first; a seat with no value goes last whichever way the list runs. */
const SORT_KEYS = {
  rank: { label: "Priority rank", value: (seat: SeatFacts) => seat.rank },
  primary_share: { label: "Holder's primary share, lowest first", value: partyPrimaryShare },
  primary_votes: { label: "Votes cast in the primary, fewest first", value: (seat: SeatFacts) => seat.primary?.totalVotes ?? null },
  primary_lead: { label: "Lead in the primary, fewest votes first", value: primaryLead },
  general_close: { label: "Closest general election", value: (seat: SeatFacts) => seat.general?.democraticMargin == null ? null : Math.abs(seat.general.democraticMargin) },
  general_lead: { label: "Lead in the general, fewest votes first", value: (seat: SeatFacts) => winningLead(seat.general) },
  harris: { label: "Harris's largest leads", value: (seat: SeatFacts) => { const value = margin(seat); return value === null ? null : -value; } },
  president_close: { label: "Closest for president", value: (seat: SeatFacts) => { const value = margin(seat); return value === null ? null : Math.abs(value); } },
  signed: { label: "Fewest bills signed, Congress only", value: signedShare },
  small_donors: { label: "Least from small donors, Congress only", value: (seat: SeatFacts) => moneyForSeat(seat)?.raised?.share.small ?? null },
  against_left: { label: "Democrats most often against the left, Congress only", value: (seat: SeatFacts) => { const row = votesForSeat(seat); return row && row.side === "D" && enoughVotes(row) ? -row.against / row.counted : null; } },
  aipac: { label: "Most through AIPAC’s PAC, Congress only", value: (seat: SeatFacts) => { const row = moneyForSeat(seat); return row ? -row.aipac.since : null; } },
  next: { label: "Next election, soonest first", value: (seat: SeatFacts) => seat.nextElection !== null && !electionHeld(seat.nextElection) ? seat.nextElection : null },
} as const;
export type SortKey = keyof typeof SORT_KEYS | "area" | "issue" | "people" | "name";
export const SORT_CHOICES: Readonly<Record<SortKey, string>> = {
  ...(Object.fromEntries(Object.entries(SORT_KEYS).map(([key, { label }]) => [key, label])) as Record<keyof typeof SORT_KEYS, string>),
  area: "Share of the chosen area", issue: "Support on the chosen issue", people: "Share of the chosen group", name: "State and district",
};

/** Every topic, then every question by itself. */
export const ISSUE_CHOICES: Readonly<Record<string, string>> = { ...QUESTION_TOPICS, ...Object.fromEntries(BALLOT_QUESTIONS.map((question) => [question.id, `${question.stateCode} ${question.year}, ${question.name}`])) };

/** Bills in Congress, and whether the member's name is on them. */
export const BILL_CHOICES: Readonly<Record<string, string>> = Object.fromEntries(MEMBER_RECORD_ISSUES.map(({ id, name }) => [id, name]));
export const SIGNED_CHOICES = { no: "Has not signed", yes: "Has signed" } as const satisfies Readonly<Record<Signed, string>>;

export interface SeatQuery {
  readonly q: string;
  readonly state: string;
  /** Counties, cities, towns or districts, as comma-separated codes. A seat matches when its voters live in any of them. */
  readonly area: string;
  readonly chamber: PriorityChamber | "";
  readonly party: string;
  readonly next: string;
  readonly primary: string;
  readonly general: string;
  readonly president: string;
  /** A topic, or one question's id. */
  readonly issue: string;
  readonly support: number | null;
  /** One bill in Congress. Only members it was open to are listed. */
  readonly bill: string;
  readonly signed: Signed | "";
  /** Whether the holder will be on the next ballot. */
  readonly ballot: string;
  /** Where a member of Congress gets their campaign money. */
  readonly money: string;
  /** How a Democrat in Congress voted where the party split. */
  readonly votes: string;
  readonly people: PeopleKey | "";
  readonly share: number | null;
  readonly scored: string;
  readonly sort: SortKey;
}
const EMPTY: SeatQuery = { q: "", state: "", area: "", chamber: "", party: "", next: "", primary: "", general: "", president: "", issue: "", support: null, bill: "", signed: "", ballot: "", money: "", votes: "", people: "", share: null, scored: "", sort: "rank" };

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
/** Anything a control does not offer is dropped, so an old or edited link shows more seats, never an error. */
export function parseSeatQuery(params: Params): SeatQuery {
  const text = (key: string): string => { const value = params[key]; return typeof value === "string" ? value.trim() : ""; };
  const one = <T extends string>(key: string, choices: Readonly<Record<T, unknown>>): T | "" => { const value = text(key); return Object.prototype.hasOwnProperty.call(choices, value) ? value as T : ""; };
  const step = (key: string, steps: readonly number[]): number | null => steps.find((value) => String(value) === text(key)) ?? null;
  const issue = one("issue", ISSUE_CHOICES), people = one("people", PEOPLE_CHOICES), bill = one("bill", BILL_CHOICES), area = regionCodes(text("area")).join(","), sort = one("sort", SORT_CHOICES) || "rank";
  return {
    q: text("q").slice(0, 80), state: /^[A-Z]{2}$/.test(text("state")) ? text("state") : "", area, chamber: one("chamber", CHAMBER_NAMES), party: one("party", PARTY_CHOICES), next: /^20\d\d$/.test(text("next")) ? text("next") : "",
    primary: one("primary", PRIMARY_CHOICES), general: one("general", GENERAL_CHOICES), president: one("president", PRESIDENT_CHOICES), scored: one("scored", SCORED_CHOICES),
    issue, support: issue ? step("support", SUPPORT_STEPS) : null, bill, signed: bill ? one("signed", SIGNED_CHOICES) : "", ballot: one("ballot", BALLOT_CHOICES), money: one("money", MONEY_CHOICES), votes: one("votes", VOTES_CHOICES), people, share: people ? step("share", SHARE_STEPS) : null,
    sort: (sort === "area" && !area) || (sort === "issue" && !issue) || (sort === "people" && !people) ? "rank" : sort,
  };
}

/** The address of a list, without the choices left at their default. */
export function seatQuerySearch(query: Partial<SeatQuery>, page = 1): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(EMPTY) as (keyof SeatQuery)[]) {
    const value = query[key];
    if (value !== undefined && value !== null && value !== "" && value !== EMPTY[key]) params.set(key, String(value));
  }
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `?${search}` : "";
}

export interface FoundSeat {
  readonly seat: SeatFacts;
  /** The district's strongest answer on the chosen issue, when one is chosen. */
  readonly answer: SeatAnswer | null;
  /** How much of the chosen area is in the district, and of the district in the area, when one is chosen. */
  readonly area: RegionShare | null;
  /** Whether the member signed the chosen bill, when one is chosen, and since when. */
  readonly bill: Readonly<{ signed: Signed; since: string | null }> | null;
}
function billMark(seat: SeatFacts, bill: string): FoundSeat["bill"] {
  const record = bill ? recordForSeat(seat)?.record : undefined, signed = record ? signedOn(record, bill) : null;
  return record && signed ? { signed, since: signed === "yes" ? signedSince(record, bill) : null } : null;
}

const strongest = (answers: readonly SeatAnswer[]): SeatAnswer | null => answers.reduce<SeatAnswer | null>((best, answer) => best === null || answer.share > best.share ? answer : best, null);
const pick = (choices: Readonly<Record<string, Choice>>, key: string, seat: SeatFacts): boolean => key === "" || choices[key]!.test(seat);

export function findSeats(seats: readonly SeatFacts[], query: SeatQuery, answersFor: (seat: SeatFacts) => readonly SeatAnswer[] = answersForSeat): FoundSeat[] {
  const needle = query.q.toLocaleLowerCase("en-US"), words = searchWords(query.q), region = query.area ? seatsInRegion(query.area.split(",")) : null;
  const found = seats.filter((seat) =>
    (!needle || `${seat.label} ${seat.holder}`.toLocaleLowerCase("en-US").includes(needle) || stateNameStartsWith(seat.stateCode, needle) || (words.length > 1 && seatHasWords(seat, words))) &&
    (!region || region.has(seat.id)) && (!query.state || seat.stateCode === query.state) && (!query.chamber || seat.chamber === query.chamber) && (!query.next || String(seat.nextElection) === query.next) &&
    pick(PARTY_CHOICES, query.party, seat) && pick(PRIMARY_CHOICES, query.primary, seat) && pick(GENERAL_CHOICES, query.general, seat) && pick(PRESIDENT_CHOICES, query.president, seat) && pick(SCORED_CHOICES, query.scored, seat) && pick(BALLOT_CHOICES, query.ballot, seat) && pick(MONEY_CHOICES, query.money, seat) && pick(VOTES_CHOICES, query.votes, seat) &&
    (!query.people || (seat.people?.[query.people] ?? -1) >= (query.share ?? 0)))
    .map((seat): FoundSeat => ({ seat, answer: query.issue ? strongest(answersFor(seat).filter(({ question }) => question.topic === query.issue || question.id === query.issue)) : null, area: region?.get(seat.id) ?? null, bill: billMark(seat, query.bill) }))
    .filter(({ answer, bill }) => (!query.issue || (answer !== null && answer.share >= (query.support ?? 0))) && (!query.bill || (bill !== null && (query.signed === "" || bill.signed === query.signed))));
  const value = ({ seat, answer, area }: FoundSeat): number | null =>
    query.sort === "name" ? 0 : query.sort === "area" ? (area ? -area.people : null) : query.sort === "issue" ? (answer ? -answer.share : null) : query.sort === "people" ? (query.people && seat.people?.[query.people] != null ? -seat.people[query.people]! : null) : SORT_KEYS[query.sort].value(seat);
  const names = new Intl.Collator("en-US", { numeric: true });
  return found.map((row) => ({ row, key: value(row) })).sort((left, right) =>
    (left.key === null ? 1 : 0) - (right.key === null ? 1 : 0) || (left.key ?? 0) - (right.key ?? 0) || names.compare(left.row.seat.label, right.row.seat.label)).map(({ row }) => row);
}

export interface SeatPreset { readonly title: string; readonly why: string; readonly query: Partial<SeatQuery> }
export const SEAT_PRESETS: readonly SeatPreset[] = [
  { title: "Democrats who won a primary under 60%", why: "In districts Harris carried by 30 or more, where the primary decides the seat.", query: { party: "D", primary: "under60", president: "harris30", sort: "primary_share" } },
  { title: "Republicans in districts Harris carried", why: "The holder's party and the district's presidential vote disagree.", query: { party: "R", president: "harris", sort: "harris" } },
  { title: "Democratic seats with no incumbent next time", why: "Term limits and announced departures, in districts Harris carried by 10 or more.", query: { party: "D", ballot: "open", president: "harris10", sort: "harris" } },
  { title: "Harris districts where no Democrat ran", why: "Republicans held 26 seats like these before the 2026 generals. A Democrat ran in 15 and won 9.", query: { general: "no_democrat", president: "harris", sort: "harris" } },
  { title: "Democrats who have not signed Medicare for All", why: "Members of Congress in seats Harris carried by 30 or more.", query: { party: "D", bill: "medicare-for-all", signed: "no", president: "harris30", sort: "signed" } },
  { title: "Safe Democrats with the least from small donors", why: "Under 5% of their money came from people who gave $200 or less, in seats Harris carried by 30 or more.", query: { party: "D", money: "small5", president: "harris30", sort: "small_donors" } },
  { title: "Safe Democrats who vote against the left", why: "They were against it on a third or more of the votes that split the party, in seats Harris carried by 30 or more.", query: { party: "D", votes: "third", president: "harris30", sort: "against_left" } },
  { title: "DSA members and endorsees", why: "Seats in Congress and legislatures they hold or have just won, the closest primaries first.", query: { party: "S", sort: "primary_share" } },
  { title: "New since November 2026", why: "Seats in Congress and governorships that somebody other than the holder won in November 2026.", query: { general: "new" } },
  { title: "Primaries won by under 500 votes", why: "Democratic holders in districts Harris carried by 10 or more, smallest lead first.", query: { party: "D", primary: "by500", president: "harris10", sort: "primary_lead" } },
  { title: "Republican seats that backed abortion rights", why: "The district voted over 55% for abortion rights and sent a Republican.", query: { party: "R", issue: "abortion", support: 55, sort: "issue" } },
  { title: "Renter-majority districts held by Democrats", why: "At least half of households rent.", query: { party: "D", people: "renters", share: 50, sort: "people" } },
];

const won = (contest: SeatContest | null): string | null => contest?.won == null ? null : contest.won ? "yes" : "no";
const tenth = (value: number | undefined): number | null => value === undefined ? null : Math.round(value * 10) / 10;
type Column = readonly [header: string, value: (row: FoundSeat) => string | number | null];
const CSV_COLUMNS: readonly Column[] = [
  ["seat_id", ({ seat }) => seat.id], ["seat", ({ seat }) => seat.label], ["state", ({ seat }) => seat.stateCode], ["office", ({ seat }) => CHAMBER_NAMES[seat.chamber]],
  ["holder", ({ seat }) => seat.holder], ["holder_party", ({ seat }) => seat.party], ["next_election", ({ seat }) => seat.nextElection], ["no_incumbent_next_because", ({ seat }) => openSeatFor(seat.id)?.why ?? null], ["term_limited_from", ({ seat }) => termLimitFor(seat)?.barredFrom ?? null], ["special_election", ({ seat }) => { const race = specialFor(seat.id); return race ? race.date ?? "not called yet" : null; }],
  ["priority_score", ({ seat }) => seat.score], ["priority_rank", ({ seat }) => seat.rank], ["not_scored_because", ({ seat }) => seat.unscoredReason],
  ["primary_date", ({ seat }) => seat.primary?.date ?? null], ["primary_type", ({ seat }) => seat.primary?.kind ?? null], ["primary_contested", ({ seat }) => seat.primary ? (seat.primary.contested ? "yes" : "no") : null], ["primary_places", ({ seat }) => seat.primary?.places ?? null],
  ["primary_holder_won", ({ seat }) => won(seat.primary)], ["primary_votes_cast", ({ seat }) => seat.primary?.totalVotes ?? null], ["primary_holder_votes", ({ seat }) => seat.primary?.holderVotes ?? null], ["primary_holder_share", ({ seat }) => seat.primary?.share ?? null], ["primary_holder_lead", ({ seat }) => seat.primary?.lead ?? null], ["primary_missing_because", ({ seat }) => seat.primaryReason ?? seat.primary?.holderReason ?? null],
  ["general_date", ({ seat }) => seat.general?.date ?? null], ["general_places", ({ seat }) => seat.general?.places ?? null], ["general_democrats", ({ seat }) => seat.general?.democrats ?? null], ["general_republicans", ({ seat }) => seat.general?.republicans ?? null],
  ["general_winner", ({ seat }) => seat.general?.winner?.name ?? null], ["general_winner_party", ({ seat }) => seat.general?.winner?.party ?? null], ["general_holder_won", ({ seat }) => won(seat.general)], ["general_votes_cast", ({ seat }) => seat.general?.totalVotes ?? null], ["general_holder_share", ({ seat }) => seat.general?.share ?? null], ["general_holder_lead", ({ seat }) => seat.general?.lead ?? null], ["general_democratic_margin", ({ seat }) => seat.general?.democraticMargin ?? null], ["general_missing_because", ({ seat }) => seat.generalReason ?? seat.general?.holderReason ?? null],
  ["president_2024_harris_margin", ({ seat }) => seat.president?.margin ?? null], ["president_2024_basis", ({ seat }) => seat.president?.quality ?? null], ["president_2024_missing_because", ({ seat }) => seat.presidentReason],
  ["adult_citizens", ({ seat }) => seat.people?.adultCitizens ?? null], ["median_household_income", ({ seat }) => seat.people?.medianIncome ?? null],
  ...(Object.keys(PEOPLE_CHOICES) as PeopleKey[]).map((key): Column => [`percent_${key.replace(/[A-Z0-9]+/g, (match) => `_${match.toLowerCase()}`)}`, ({ seat }) => seat.people?.[key] ?? null]),
  ["percent_of_area_in_district", ({ area }) => area ? Math.round(area.ofRegion * 10) / 10 : null], ["percent_of_district_in_area", ({ area }) => area ? Math.round(area.ofDistrict * 10) / 10 : null],
  ["bills_signed", ({ seat }) => recordForSeat(seat)?.signed ?? null], ["bills_open_to_member", ({ seat }) => recordForSeat(seat)?.open ?? null], ["chosen_bill_signed", ({ bill }) => bill?.signed ?? null], ["chosen_bill_signed_on", ({ bill }) => bill?.since ?? null],
  ["raised_dollars", ({ seat }) => moneyForSeat(seat)?.raised?.total ?? null], ["small_donor_percent", ({ seat }) => tenth(moneyForSeat(seat)?.raised?.share.small)], ["pac_percent", ({ seat }) => tenth(moneyForSeat(seat)?.raised?.share.pacs)], ["corporation_pac_dollars", ({ seat }) => { const row = moneyForSeat(seat); return row?.raised ? row.corporate.dollars : null; }], ["aipac_pac_dollars_since_2021", ({ seat }) => moneyForSeat(seat)?.aipac.since ?? null],
  ["votes_against_the_left", ({ seat }) => { const row = votesForSeat(seat); return row && row.side === "D" ? row.against : null; }], ["votes_that_split_democrats", ({ seat }) => { const row = votesForSeat(seat); return row && row.side === "D" ? row.counted : null; }], ["party_votes_with_the_other_party_percent", ({ seat }) => tenth(votesForSeat(seat)?.crossedShare ?? undefined)],
  ["dsa_member_or_endorsee_from_january_2027", ({ seat }) => dsaFor(seat.id)?.name ?? null],
  ["people_missing_because", ({ seat }) => seat.peopleReason],
  ["issue_question", ({ answer }) => answer ? `${answer.question.name} (${answer.question.year})` : null], ["issue_stand", ({ answer }) => answer?.question.stand ?? null], ["issue_share", ({ answer }) => answer?.share ?? null], ["issue_statewide_share", ({ answer }) => answer?.statewideShare ?? null],
];
/** The last two columns name the release the scores come from, so a saved file can be told from a newer one. */
export const seatsCsv = (rows: readonly FoundSeat[], release: Readonly<{ version: string; publishedAt: string }>): string => {
  const columns: readonly Column[] = [...CSV_COLUMNS, ["priority_model", () => release.version], ["priority_published", () => release.publishedAt]];
  return toCsv([columns.map(([header]) => header), ...rows.map((row) => columns.map(([, value]) => value(row)))]);
};
