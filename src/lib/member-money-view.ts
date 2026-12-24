import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { COMMITTEES, fromPacs, membersMoney, PAC_KINDS, type MemberMoney, type MoneySource, type PacKind } from "./member-money";
import { toCsv } from "./polling/csv";

/** The list on /member-money: who it shows, in what order, and as a file. */
export const MONEY_SORTS = { small: "Least from small donors", small_most: "Most from small donors", pacs: "Largest share from PACs", corporate: "Most from corporations’ own PACs", aipac: "Most through AIPAC’s PAC since 2021", raised: "Most raised" } as const;
export type MoneySort = keyof typeof MONEY_SORTS;
export const MONEY_PARTIES = { D: "Democrats", R: "Republicans", all: "Both parties" } as const;
export interface MoneyQuery { readonly party: keyof typeof MONEY_PARTIES; readonly chamber: "" | "house" | "senate"; readonly state: string; readonly committee: string; readonly from: "" | PacKind; readonly sort: "" | MoneySort }
type Params = Readonly<Record<string, string | string[] | undefined>>;

const has = <T extends object>(names: T, key: string): key is Extract<keyof T, string> => Object.keys(names).includes(key);
export const MONEY_STATES: readonly (readonly [string, string])[] = [...new Set(membersMoney().map(({ seat }) => seat.stateCode))].map((code) => [code, US_STATE_NAMES[code]!] as const).sort((left, right) => left[1].localeCompare(right[1]));

export function parseMoneyQuery(params: Params): MoneyQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "";
  const party = one("party"), chamber = one("chamber"), state = one("state").toUpperCase(), committee = one("committee").toUpperCase(), from = one("from"), sort = one("sort");
  return {
    party: has(MONEY_PARTIES, party) ? party : "D", chamber: chamber === "house" || chamber === "senate" ? chamber : "", state: MONEY_STATES.some(([code]) => code === state) ? state : "",
    committee: COMMITTEES.has(committee) ? committee : "", from: has(PAC_KINDS, from) ? from : "", sort: has(MONEY_SORTS, sort) ? sort : "",
  };
}
export function moneyQuerySearch(query: Partial<MoneyQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "party" && value === "D")) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}

/** Members with no yearly total come last, except in the order by AIPAC, which has its own reports. */
export function findMoney(query: MoneyQuery): readonly MemberMoney[] {
  const sort = query.sort || (query.from ? "from" : "small"), share = (key: MoneySource, sign: number) => (row: MemberMoney): number => row.raised ? sign * row.raised.share[key] : -Infinity;
  const value: (row: MemberMoney) => number = { small: share("small", -1), small_most: share("small", 1), pacs: share("pacs", 1), corporate: (row: MemberMoney) => row.raised ? row.corporate.dollars : -Infinity, aipac: (row: MemberMoney) => row.aipac.since, raised: (row: MemberMoney) => row.raised?.total ?? -Infinity, from: (row: MemberMoney) => row.raised && query.from ? fromPacs(row, query.from) : -Infinity }[sort];
  return membersMoney()
    .filter(({ seat, committees }) => (query.party === "all" || seat.party === (query.party === "D" ? "Democratic" : "Republican")) && (query.chamber === "" || seat.chamber === query.chamber) && (query.state === "" || seat.stateCode === query.state) && (query.committee === "" || committees.some(({ id }) => id === query.committee)))
    .map((row) => ({ row, by: value(row) })).sort((left, right) => (left.by === right.by ? 0 : right.by - left.by) || left.row.seat.holder.localeCompare(right.row.seat.holder)).map(({ row }) => row);
}

const KINDS = Object.keys(PAC_KINDS) as PacKind[];
export function moneyCsv(rows: readonly MemberMoney[]): string {
  const header = ["seat_id", "seat", "member", "party", "committees", "raised_from_year", "raised_to_year", "raised_through", "raised_for_the_senate", "raised_dollars", "small_donor_dollars", "larger_donor_dollars", "pac_dollars", "joint_fundraising_dollars", "own_money_dollars", "party_dollars", "other_dollars", "cash_on_hand_dollars", "small_donor_percent", "pac_percent", "company_and_trade_pac_dollars", "corporation_pac_dollars", "corporation_pacs", ...KINDS.map((kind) => `from_${kind}_pacs_dollars`), "aipac_pac_same_years_dollars", "aipac_pac_since_2021_dollars", "jstreet_pac_same_years_dollars", "campaign_page_at_the_fec"];
  const lines = rows.map((row) => {
    const { raised, seat } = row, part = (key: MoneySource): number | string => raised ? raised.dollars[key] : "";
    return [seat.id, seat.label, seat.holder, seat.party, row.committees.map(({ name }) => name).join("; "), raised?.from ?? "", raised?.to ?? "", raised?.through ?? "", raised ? row.ranForSenate ? "yes" : "no" : "", raised?.total ?? "", part("small"), part("large"), part("pacs"), part("transfers"), part("own"), part("party"), part("other"), raised?.cash ?? "", raised?.share.small.toFixed(1) ?? "", raised?.share.pacs.toFixed(1) ?? "", ...(raised ? [row.companies, row.corporate.dollars, row.corporate.pacs, ...KINDS.map((kind) => fromPacs(row, kind))] : ["", "", "", ...KINDS.map(() => "")]), row.aipac.now, row.aipac.since, row.jstreet.now, raised?.page ?? ""];
  });
  return toCsv([header, ...lines]);
}
