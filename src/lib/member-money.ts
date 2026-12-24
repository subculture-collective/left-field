import file from "@/rapid-acquisition/member-money.json";

import { holderId } from "./congress-record";
import { fecCandidatePage } from "./fec-pages";
import { seatFacts, type SeatFacts } from "./seat-facts";

/** Who pays for each member of Congress: people, PACs by industry, and the money AIPAC's PAC passes on. From reports to the FEC. */
export const PAC_KINDS = {
  finance: "Banks and finance", real_estate: "Real estate", health: "Health care", energy: "Energy", defense: "Defense", tech: "Tech and telecoms", transport: "Transport", food_farm: "Food, farming and alcohol", law_lobby: "Law and lobbying firms", business: "Other business",
  union: "Unions", israel: "Pro-Israel groups", issue: "Other causes", political: "Politicians and party groups", unsorted: "Smaller PACs, not sorted",
} as const;
export type PacKind = keyof typeof PAC_KINDS;
/** Companies and their trade and professional associations. */
export const COMPANY_KINDS: readonly PacKind[] = ["finance", "real_estate", "health", "energy", "defense", "tech", "transport", "food_farm", "law_lobby", "business"];

export const MONEY_SOURCES = { small: "People who gave $200 or less", large: "People who gave more", pacs: "PACs", transfers: "Joint fundraising and their other campaigns", own: "Their own money", party: "Party committees", other: "Refunds, interest and other" } as const;
export type MoneySource = keyof typeof MONEY_SOURCES;

type FileMoney = Readonly<Record<MoneySource | "raised" | "cash", number>> & Readonly<{ years: readonly [number, number]; through: string; campaign?: string }>;
type FileMember = Readonly<{ committees: readonly (readonly [string, string])[]; aipac?: readonly [number, number]; jstreet?: readonly [number, number]; ranFor?: "senate"; money?: FileMoney; corporate?: readonly [dollars: number, pacs: number]; from?: Readonly<Partial<Record<PacKind, readonly [dollars: number, pacs: number, names: readonly number[]]>>> }>;
const MEMBERS = file.members as unknown as Readonly<Record<string, FileMember>>;

export const MONEY_READ_ON = file.readOn;
export const AIPAC_COVERED = file.covered.aipac as unknown as readonly [string, string];
/** The two years a House member's money covers. */
export const MONEY_CYCLE = file.cycle;

export interface CommitteePost { readonly id: string; readonly name: string; readonly title: string }
export interface PacGroup { readonly kind: PacKind; readonly dollars: number; readonly pacs: number; /** The largest, at most five. */ readonly names: readonly string[] }
export interface Passed { /** In the years the rest of the money covers. */ readonly now: number; /** Since December 2021, when AIPAC's PAC began. */ readonly since: number }
export interface MemberMoney {
  readonly id: string; readonly seat: SeatFacts; readonly committees: readonly CommitteePost[];
  /** A House member whose money here was raised for the Senate. */ readonly ranForSenate: boolean;
  /** Null when the FEC's yearly file has no campaign for them, as for members who did not run again. */
  readonly raised: Readonly<{ total: number; cash: number; from: number; to: number; through: string; /** The campaign's page at the FEC, unless the total adds up two campaigns. */ page: string | null; dollars: Readonly<Record<MoneySource, number>>; share: Readonly<Record<MoneySource, number>> }> | null;
  readonly pacs: readonly PacGroup[];
  /** Dollars from company, trade and professional PACs. */ readonly companies: number;
  /** From PACs the FEC lists as a corporation's own, a part of `companies` plus smaller ones not sorted by industry. */ readonly corporate: Readonly<{ dollars: number; pacs: number }>;
  readonly aipac: Passed; readonly jstreet: Passed;
}

const shortCommittee = (name: string): string => name.replace(/^United States Senate Caucus on /, "").replace(/^(House|Senate) (Permanent Select |Select |Special )?(Subc|C)ommittee (on (the )?|to )?/, "").replace(/^Strategic Competition Between.*/, "China").replace(/^Investigate the Remaining.*/, "January 6").replace(/^./, (letter) => letter.toUpperCase());
export const COMMITTEES: ReadonlyMap<string, Readonly<{ name: string; chamber: "house" | "senate" }>> = new Map(Object.entries(file.committees as Readonly<Record<string, string>>).map(([id, name]) => [id, { name: shortCommittee(name), chamber: name.startsWith("House") ? "house" : "senate" }]));

const SOURCES = Object.keys(MONEY_SOURCES) as MoneySource[], NONE: Passed = { now: 0, since: 0 };
function read(id: string, seat: SeatFacts): MemberMoney | null {
  const row = MEMBERS[id];
  if (!row) return null;
  // A loss on invested money makes "other" negative, so shares are of what came in.
  const { money } = row, base = money ? SOURCES.reduce((sum, key) => sum + Math.max(money[key], 0), 0) : 0;
  const each = (value: (key: MoneySource) => number): Record<MoneySource, number> => Object.fromEntries(SOURCES.map((key) => [key, value(key)])) as Record<MoneySource, number>;
  const pacs = (Object.entries(row.from ?? {}) as [PacKind, readonly [number, number, readonly number[]]][]).map(([kind, [dollars, count, names]]): PacGroup => ({ kind, dollars, pacs: count, names: names.map((index) => file.pacs[index]!) })).sort((left, right) => right.dollars - left.dollars);
  const passed = (pair: readonly [number, number] | undefined): Passed => pair ? { now: pair[0], since: pair[1] } : NONE;
  return {
    id, seat, ranForSenate: row.ranFor === "senate", pacs, aipac: passed(row.aipac), jstreet: passed(row.jstreet),
    committees: row.committees.map(([committee, title]) => ({ id: committee, name: COMMITTEES.get(committee)!.name, title })),
    raised: money && base > 0 ? { total: money.raised, cash: money.cash, from: money.years[0], to: money.years[1], through: money.through, page: money.campaign ? fecCandidatePage(money.campaign, money.years[1]) : null, dollars: each((key) => money[key]), share: each((key) => (100 * Math.max(money[key], 0)) / base) } : null,
    corporate: { dollars: row.corporate?.[0] ?? 0, pacs: row.corporate?.[1] ?? 0 },
    companies: pacs.filter(({ kind }) => COMPANY_KINDS.includes(kind)).reduce((sum, { dollars }) => sum + dollars, 0),
  };
}

let all: readonly MemberMoney[] | undefined, bySeat: ReadonlyMap<string, MemberMoney> | undefined;
/** Every member who holds a seat Left Field covers. */
export const membersMoney = (): readonly MemberMoney[] => (all ??= seatFacts().flatMap((seat) => { const id = holderId(seat); return (id && read(id, seat)) || []; }));
export const moneyForSeat = (seat: SeatFacts): MemberMoney | undefined => (bySeat ??= new Map(membersMoney().map((row) => [row.seat.id, row]))).get(seat.id);

export const fromPacs = (row: MemberMoney, kind: PacKind): number => row.pacs.find((one) => one.kind === kind)?.dollars ?? 0;

export const middleOf = (values: readonly number[]): number => { const list = [...values].sort((left, right) => left - right), half = list.length / 2; return list.length === 0 ? 0 : list.length % 2 === 1 ? list[Math.floor(half)]! : (list[half - 1]! + list[half]!) / 2; };
type Party = SeatFacts["party"];
export interface Peers { readonly chamber: "house" | "senate"; readonly party: Party; readonly name: string; readonly members: number; readonly small: number; readonly large: number; readonly pacs: number; readonly companies: number; readonly corporate: number; readonly aipac: number; readonly anyAipac: number; readonly noCorporate: number }
let peerGroups: readonly Peers[] | undefined;
/** The middle member of each party in each chamber. */
export function moneyPeers(): readonly Peers[] {
  return (peerGroups ??= ([["house", "Democratic", "House Democrats"], ["house", "Republican", "House Republicans"], ["senate", "Democratic", "Senate Democrats"], ["senate", "Republican", "Senate Republicans"]] as const).map(([chamber, party, name]) => {
    const rows = membersMoney().filter((row) => row.raised && row.seat.chamber === chamber && row.seat.party === party), share = (key: MoneySource): number => middleOf(rows.map((row) => row.raised!.share[key]));
    return { chamber, party, name, members: rows.length, small: share("small"), large: share("large"), pacs: share("pacs"), companies: middleOf(rows.map(({ companies }) => companies)), corporate: middleOf(rows.map(({ corporate }) => corporate.dollars)), noCorporate: rows.filter(({ corporate }) => corporate.dollars === 0).length, aipac: middleOf(rows.map(({ aipac }) => aipac.now)), anyAipac: rows.filter(({ aipac }) => aipac.now > 0).length };
  }));
}
export const peersOf = (row: MemberMoney): Peers | undefined => moneyPeers().find(({ chamber, party }) => chamber === row.seat.chamber && party === row.seat.party);

/** The industries each committee writes the rules for. */
const OVERSEEN: readonly (readonly [committee: string, kinds: readonly PacKind[], words: string])[] = [
  ["HSBA", ["finance", "real_estate"], "finance and real estate"], ["HSIF", ["health", "energy", "tech"], "health care, energy and tech"], ["HSWM", ["finance", "health"], "finance and health care"],
  ["HSAS", ["defense"], "defense"], ["HSPW", ["transport", "business"], "transport and other business, builders included"], ["HSAG", ["food_farm"], "food, farming and alcohol"], ["HSII", ["energy"], "energy"],
];
export interface CommitteeMoney { readonly id: string; readonly name: string; readonly words: string; readonly members: number; readonly on: number; readonly off: number }
/** What the middle House Democrat on a committee takes from the industries it oversees, beside the middle one who is not on it. */
export function committeeMoney(): readonly CommitteeMoney[] {
  const rows = membersMoney().filter((row) => row.raised && row.seat.chamber === "house" && row.seat.party === "Democratic");
  return OVERSEEN.map(([id, kinds, words]) => {
    const dollars = (row: MemberMoney): number => kinds.reduce((sum, kind) => sum + fromPacs(row, kind), 0), on = rows.filter(({ committees }) => committees.some((one) => one.id === id));
    return { id, name: COMMITTEES.get(id)!.name, words, members: on.length, on: middleOf(on.map(dollars)), off: middleOf(rows.filter((row) => !on.includes(row)).map(dollars)) };
  }).sort((left, right) => right.on / Math.max(right.off, 1) - left.on / Math.max(left.off, 1));
}
