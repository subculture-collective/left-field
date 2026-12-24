import file from "@/rapid-acquisition/house-primary-money.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { SPENDING_FLOOR, SPENDING_ORDER, spendingOf, type SpendingGroup } from "./challenger-spending";
import { outsideRaces, seatLabel, type OutsideRace } from "./outside-money";
import { fecCandidatePage } from "./fec-pages";
import { toCsv } from "./polling/csv";

/** Everyone who ran against a sitting House Democrat in a primary since 2018: what they had raised by three weeks out and what they got. */
interface FileCandidate { readonly name: string; readonly person: string; readonly votes: number; readonly holder?: true; readonly member?: string; readonly won?: true; readonly runoff?: number; readonly raised?: number; readonly own?: number; readonly through?: string; readonly wholeCycle?: true }
interface FileContest { readonly year: number; readonly state: string; readonly district: string; readonly candidates: readonly FileCandidate[] }
const CONTESTS = file.contests as unknown as readonly FileContest[];

/** What outside groups spent on each side of one challenge. */
export interface OutsideSides { readonly forThem: number; readonly againstHolder: number; readonly forHolder: number; readonly againstThem: number }
export interface Raised { readonly dollars: number; readonly own: number | null; /** The last day the amount covers; null when it is the whole two years. */ readonly through: string | null }
export interface Challenge {
  readonly id: string; readonly year: number; readonly stateCode: string; readonly seat: string;
  readonly challenger: string; readonly person: string; readonly holder: string; readonly holderId: string | null; readonly holderPerson: string;
  readonly votes: number; readonly share: number; readonly holderShare: number; readonly total: number;
  /** People who ran against the holder in this primary, this one included. */
  readonly field: number;
  readonly runoff: boolean; readonly won: boolean;
  /** Null when the Federal Election Commission has no report for them. */
  readonly raised: Raised | null; readonly holderRaised: Raised | null;
  /** Null when no group outside the campaigns spent on either of them. */
  readonly outside: OutsideSides | null;
}

const money = (one: FileCandidate): Raised | null => one.raised === undefined ? null : { dollars: one.raised, own: one.own ?? null, through: one.through ?? null };

const surname = (name: string): string => name.toLowerCase().replace(/[^a-z\s]/g, "").replace(/\s(jr|sr|ii|iii|iv)$/, "").split(/\s+/).at(-1)!;
/** The two files spell a few people differently. */
const spentOn = (race: OutsideRace | undefined, name: string, share: number) => race?.candidates.find((one) => one.name === name) ?? race?.candidates.find((one) => surname(one.name) === surname(name) && Math.abs(one.share - share) < 0.06);
const sides = (race: OutsideRace | undefined, them: readonly [string, number], holder: readonly [string, number]): OutsideSides | null => {
  const one = spentOn(race, ...them), other = spentOn(race, ...holder), result = { forThem: one?.forThem ?? 0, againstHolder: other?.against ?? 0, forHolder: other?.forThem ?? 0, againstThem: one?.against ?? 0 };
  return Object.values(result).some((dollars) => dollars > 0) ? result : null;
};

let all: readonly Challenge[] | undefined;
export function primaryChallenges(): readonly Challenge[] {
  if (all) return all;
  const races = new Map(outsideRaces().map((race) => [race.id, race]));
  return (all = CONTESTS.flatMap((contest) => {
    const total = contest.candidates.reduce((sum, one) => sum + one.votes, 0), holder = contest.candidates.find((one) => one.holder)!, seat = seatLabel(contest.state, contest.district);
    return contest.candidates.filter((one) => !one.holder).map((one): Challenge => ({
      id: `${contest.year}-${contest.state}${contest.district}-${one.person}`, year: contest.year, stateCode: contest.state, seat, challenger: one.name, person: one.person,
      holder: holder.name, holderId: holder.member ?? null, holderPerson: holder.person, votes: one.votes, share: (100 * one.votes) / total, holderShare: (100 * holder.votes) / total, total,
      field: contest.candidates.length - 1, runoff: contest.candidates.some((other) => other.runoff !== undefined), won: one.won === true, raised: money(one), holderRaised: money(holder),
      outside: sides(races.get(`${contest.year}-${contest.state}${contest.district}`), [one.name, (100 * one.votes) / total], [holder.name, (100 * holder.votes) / total]),
    }));
  }));
}

const sorted = (values: readonly number[]): number[] => [...values].sort((left, right) => left - right);
const middle = (values: readonly number[]): number => { const list = sorted(values), half = list.length / 2; return list.length % 2 === 1 ? list[Math.floor(half)]! : (list[half - 1]! + list[half]!) / 2; };
const quarter = (values: readonly number[], point: number): number => sorted(values)[Math.min(values.length - 1, Math.floor(values.length * point))]!;

/** A share counts as close here from this point up. */
export const CLOSE_SHARE = 40;
export const MONEY_BANDS = [
  { label: "No report", from: null, to: null }, { label: "Under $50,000", from: 0, to: 50_000 }, { label: "$50,000 to $250,000", from: 50_000, to: 250_000 },
  { label: "$250,000 to $500,000", from: 250_000, to: 500_000 }, { label: "$500,000 to $1 million", from: 500_000, to: 1_000_000 }, { label: "Over $1 million", from: 1_000_000, to: Infinity },
] as const;
export interface MoneyBand { readonly label: string; readonly challengers: number; readonly median: number; readonly low: number; readonly high: number; readonly best: Challenge; readonly close: number; readonly won: number }
export function moneyBands(challenges: readonly Challenge[] = primaryChallenges()): readonly MoneyBand[] {
  return MONEY_BANDS.flatMap(({ label, from, to }) => {
    const inside = challenges.filter(({ raised }) => from === null ? raised === null : raised !== null && raised.dollars >= from && raised.dollars < to);
    if (inside.length === 0) return [];
    const shares = inside.map(({ share }) => share);
    return [{ label, challengers: inside.length, median: middle(shares), low: quarter(shares, 0.25), high: quarter(shares, 0.75), best: inside.reduce((best, one) => one.share > best.share ? one : best), close: inside.filter(({ share }) => share >= CLOSE_SHARE).length, won: inside.filter(({ won }) => won).length }];
  });
}

/** What winners, close losers and the rest paid for before the primary. */
export function spendingGroups(challenges: readonly Challenge[] = primaryChallenges()): readonly SpendingGroup[] {
  const groups = [["Won", (one: Challenge) => one.won], [`Lost with ${CLOSE_SHARE}% or more`, (one: Challenge) => !one.won && one.share >= CLOSE_SHARE], ["Lost with less", (one: Challenge) => !one.won && one.share < CLOSE_SHARE]] as const;
  return groups.flatMap(([label, test]) => {
    const inside = challenges.filter(test).flatMap((one) => { const spent = spendingOf(one); return spent ? [spent] : []; });
    if (inside.length === 0) return [];
    const kinds = Object.fromEntries(SPENDING_ORDER.map((kind) => [kind, { share: inside.reduce((sum, one) => sum + (100 * (one.kinds[kind] ?? 0)) / one.total, 0) / inside.length, middle: middle(inside.map((one) => one.kinds[kind] ?? 0)) }])) as unknown as SpendingGroup["kinds"];
    return [{ label, campaigns: inside.length, middle: middle(inside.map(({ total }) => total)), kinds, polled: inside.filter(({ polls }) => polls > 0).length, researched: inside.filter(({ research }) => research > 0).length }];
  });
}

/** What each challenger who won or came close paid out for a vote, before the primary. */
export const strongChallengerPrices = (challenges: readonly Challenge[] = primaryChallenges()): readonly number[] => challenges.flatMap((one) => { const spent = one.won || one.share >= CLOSE_SHARE ? spendingOf(one) : null; return spent ? [spent.total / one.votes] : []; });

export interface FieldSize { readonly label: string; readonly contests: number; readonly holderMedian: number; readonly lost: number }
/** What the holder got against one challenger, two, or more. One row per primary. */
export function fieldSizes(challenges: readonly Challenge[] = primaryChallenges()): readonly FieldSize[] {
  const contests = [...new Map(challenges.map((one) => [`${one.year}${one.seat}`, one])).values()], lost = new Set(challenges.filter(({ won }) => won).map((one) => `${one.year}${one.seat}`));
  return [["One challenger", 1, 1], ["Two", 2, 2], ["Three or more", 3, Infinity]].flatMap(([label, from, to]) => {
    const inside = contests.filter(({ field }) => field >= (from as number) && field <= (to as number));
    return inside.length === 0 ? [] : [{ label: label as string, contests: inside.length, holderMedian: middle(inside.map(({ holderShare }) => holderShare)), lost: inside.filter((one) => lost.has(`${one.year}${one.seat}`)).length }];
  });
}

export interface Rematch { readonly person: string; readonly runs: readonly Challenge[] }
/** People who ran against the same member more than once, first run first. */
export function rematches(challenges: readonly Challenge[] = primaryChallenges()): readonly Rematch[] {
  const pairs = new Map<string, Challenge[]>();
  for (const one of challenges) { const key = `${one.person}|${one.holderPerson}`; pairs.set(key, [...(pairs.get(key) ?? []), one]); }
  return [...pairs.values()].filter((runs) => runs.length > 1).map((runs) => ({ person: runs[0]!.challenger, runs: [...runs].sort((left, right) => left.year - right.year) }));
}

/** Rematches where the last try got a larger share than the first. */
export const improved = (list: readonly Rematch[]): readonly Rematch[] => list.filter(({ runs }) => runs.at(-1)!.share > runs[0]!.share);

/** Challenges to one member of Congress, newest first, in whichever district they held then. */
export const challengesTo = (memberId: string): readonly Challenge[] => primaryChallenges().filter((one) => one.holderId === memberId).sort((left, right) => right.year - left.year || right.share - left.share);
export const winners = (challenges: readonly Challenge[] = primaryChallenges()): readonly Challenge[] => challenges.filter(({ won }) => won).sort((left, right) => left.year - right.year || (left.raised?.dollars ?? 0) - (right.raised?.dollars ?? 0));

export const CHALLENGE_YEARS = [...new Set(CONTESTS.map(({ year }) => year))].sort((left, right) => right - left);
export const CHALLENGE_SORTS = { share: "Highest share", raised: "Most raised", year: "Newest" } as const;
export type ChallengeSort = keyof typeof CHALLENGE_SORTS;
export interface ChallengeQuery { readonly state: string; readonly year: string; readonly sort: ChallengeSort }
export const CHALLENGE_STATES = [...new Set(CONTESTS.map(({ state }) => state))].map((code) => [code, US_STATE_NAMES[code as keyof typeof US_STATE_NAMES]] as const).sort((left, right) => left[1].localeCompare(right[1]));
export function parseChallengeQuery(params: Readonly<Record<string, string | string[] | undefined>>): ChallengeQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "";
  const state = one("state").toUpperCase(), year = one("year"), sort = one("sort");
  return { state: CHALLENGE_STATES.some(([code]) => code === state) ? state : "", year: CHALLENGE_YEARS.some((value) => String(value) === year) ? year : "", sort: Object.keys(CHALLENGE_SORTS).includes(sort) ? sort as ChallengeSort : "share" };
}
export function challengeQuerySearch(query: Partial<ChallengeQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "sort" && value === "share")) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
export function findChallenges({ state, year, sort }: ChallengeQuery): readonly Challenge[] {
  const dollars = (one: Challenge): number => one.raised?.dollars ?? -1;
  return primaryChallenges().filter((one) => (state === "" || one.stateCode === state) && (year === "" || String(one.year) === year))
    .sort((left, right) => (sort === "year" ? right.year - left.year : sort === "raised" ? dollars(right) - dollars(left) : 0) || right.share - left.share || left.id.localeCompare(right.id));
}

const CSV_KINDS = { ads: "ads", mail: "mail", staff: "staff", raising: "raising_money", running: "office_travel_legal", advice: "consultants", voters: "canvassing_calls_texts", knowing: "polls_research", unclear: "unclear" } as const;
export function challengesCsv(challenges: readonly Challenge[]): string {
  const spent = challenges.map(spendingOf);
  const rows = challenges.map((one, index) => [
    one.year, one.stateCode, one.seat, one.challenger, one.holder, one.votes, one.share.toFixed(1), one.holderShare.toFixed(1), one.total, one.field, one.runoff ? "yes" : "no", one.won ? "yes" : "no",
    one.raised?.dollars ?? "", one.raised ? one.raised.through ?? "whole two years" : "no report", one.raised?.own ?? "", one.holderRaised?.dollars ?? "", one.holderRaised ? one.holderRaised.through ?? "whole two years" : "no report",
    one.outside?.forThem ?? 0, one.outside?.againstThem ?? 0, one.outside?.forHolder ?? 0, one.outside?.againstHolder ?? 0,
    spent[index]?.total ?? "", spent[index]?.through ?? `under $${SPENDING_FLOOR / 1000},000 or no report`, ...SPENDING_ORDER.map((kind) => spent[index] ? spent[index].kinds[kind] ?? 0 : ""),
    fecCandidatePage(one.person, one.year) ?? "", fecCandidatePage(one.holderPerson, one.year) ?? "",
  ]);
  return toCsv([["year", "state", "seat", "challenger", "sitting_member", "votes", "share_percent", "member_share_percent", "votes_cast", "challengers", "went_to_runoff", "challenger_won", "raised_dollars", "raised_through", "own_money_dollars", "member_raised_dollars", "member_raised_through", "outside_for_challenger", "outside_against_challenger", "outside_for_member", "outside_against_member", "paid_out_dollars", "paid_out_through", ...SPENDING_ORDER.map((kind) => `paid_for_${CSV_KINDS[kind]}`), "challenger_page_at_the_fec", "member_page_at_the_fec"], ...rows]);
}

/** Primaries where two sitting members met after new maps. They are not counted as challenges. */
export const TWO_MEMBER_PRIMARIES = file.twoMembers.map(({ year, state, district, members }) => ({ year, seat: seatLabel(state, district), members }));
export const PAGES_2024: readonly Readonly<{ state: string; title: string; revision: number }>[] = file.pages2024;
