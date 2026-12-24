import file from "@/rapid-acquisition/legislative-primary-costs.json";

import { toCsv } from "./polling/csv";

/** What campaigns spent in contested Democratic primaries for state legislatures, beside the votes, in Massachusetts, which publishes every candidate's totals. */
type Chamber = "state_house" | "state_senate";
interface FileRace { readonly year: number; readonly state: string; readonly chamber: Chamber; readonly district: string; readonly seat?: string; readonly held?: true; readonly people: readonly (readonly [name: string, votes: number, spent: number | null, member?: 1])[] }
export interface Account { readonly seat: string; readonly name: string; readonly party: string | null; readonly raised: number | null; readonly spent: number; /** Cash on hand at the end of November 2026. */ readonly left: number | null }
export const COSTS_READ_ON: string = file.readOn;

export interface CostCandidate { readonly name: string; readonly votes: number; readonly share: number; readonly spent: number | null; readonly member: boolean; readonly won: boolean }
export interface CostRace { readonly id: string; readonly year: number; readonly state: string; readonly chamber: Chamber; readonly label: string; readonly seat: string | null; readonly held: boolean; readonly people: readonly CostCandidate[] }
const title = (district: string): string => district.replace(/(^|\s)([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase()).replace(/\bAnd\b/g, "and");
const place = (state: string, chamber: Chamber, district: string): string => `${state} ${chamber === "state_house" ? "House" : "Senate"} ${title(district)}`;
export const COST_RACES: readonly CostRace[] = (file.races as unknown as readonly FileRace[]).map(({ year, state, chamber, district, seat, held, people }) => {
  const votes = people.reduce((sum, one) => sum + one[1], 0);
  return { id: `${year}-${state}-${chamber}-${district}`.replace(/\s+/g, "-"), year, state, chamber, label: place(state, chamber, district), seat: seat ?? null, held: held === true, people: people.map(([name, count, spent, member], index) => ({ name, votes: count, share: (100 * count) / votes, spent, member: member === 1, won: index === 0 })) };
});
/** Races where both of the first two filed totals; everything below is counted over these. */
const COUNTED = COST_RACES.filter(({ people }) => people[0]!.spent !== null && people[1]!.spent !== null);
export const COST_COUNTED = COUNTED.length;

const at = (values: readonly number[], share: number): number => { const sorted = [...values].sort((left, right) => left - right); return sorted.length % 2 === 0 && share === 0.5 ? (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2 : sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]!; };
export interface CostNorm { readonly chamber: Chamber; readonly held: boolean; readonly primaries: number; readonly winner: number; readonly low: number; readonly high: number; readonly second: number; /** Primaries the bigger spender of the first two won. */ readonly bigger: number; readonly perVote: number }
export const costNorms = (races: readonly CostRace[] = COUNTED): readonly CostNorm[] => (["state_house", "state_senate"] as const).flatMap((chamber) => [false, true].flatMap((held) => {
  const inside = races.filter((race) => race.chamber === chamber && race.held === held && race.people[0]!.spent !== null && race.people[1]!.spent !== null); if (inside.length < 5) return [];
  const won = inside.map(({ people }) => people[0]!.spent!), lost = inside.map(({ people }) => people[1]!.spent!);
  return [{ chamber, held, primaries: inside.length, winner: at(won, 0.5), low: at(won, 0.25), high: at(won, 0.75), second: at(lost, 0.5), bigger: inside.filter(({ people }) => people[0]!.spent! > people[1]!.spent!).length, perVote: at(inside.map(({ people }) => people[0]!.spent! / people[0]!.votes), 0.5) }];
}));
/** What each winner paid for a vote. */
export const votePrices = (chamber: Chamber, held: boolean): readonly number[] => COUNTED.filter((race) => race.chamber === chamber && race.held === held).map(({ people }) => people[0]!.spent! / people[0]!.votes);
/** The middle winner of a state house primary in each year, to show whether it moves. */
export const costYears = (): readonly Readonly<{ year: number; primaries: number; winner: number; second: number }>[] => [...new Set(COUNTED.map(({ year }) => year))].sort().map((year) => { const inside = COUNTED.filter((race) => race.year === year && race.chamber === "state_house"); return { year, primaries: inside.length, winner: at(inside.map(({ people }) => people[0]!.spent!), 0.5), second: at(inside.map(({ people }) => people[1]!.spent!), 0.5) }; });

const BANDS = [["Under $5,000", 0, 5_000], ["$5,000 to $20,000", 5_000, 20_000], ["$20,000 to $50,000", 20_000, 50_000], ["Over $50,000", 50_000, Infinity]] as const;
export interface ChallengerBand { readonly label: string; readonly challengers: number; readonly share: number; readonly won: number }
/** People who ran against a sitting member, by what they spent. */
export const challengerBands = (): readonly ChallengerBand[] => {
  const all = COST_RACES.filter(({ held }) => held).flatMap(({ people }) => people.filter(({ member, spent }) => !member && spent !== null));
  return BANDS.map(([label, from, to]) => { const inside = all.filter(({ spent }) => spent! >= from && spent! < to); return { label, challengers: inside.length, share: at(inside.map(({ share }) => share), 0.5), won: inside.filter(({ won }) => won).length }; });
};
export const membersBeaten = (): readonly Readonly<{ race: CostRace; winner: CostCandidate; member: CostCandidate }>[] => COST_RACES.filter(({ held, people }) => held && !people[0]!.member).map((race) => ({ race, winner: race.people[0]!, member: race.people.find(({ member }) => member)! })).sort((left, right) => right.race.year - left.race.year || left.race.label.localeCompare(right.race.label));

/** What the campaigns for a legislative seat reported in 2026, the biggest spender first. */
const ACCOUNTS: ReadonlyMap<string, readonly Account[]> = (file.accounts as readonly Account[]).reduce((map, one) => map.set(one.seat, [...(map.get(one.seat) ?? []), one]), new Map<string, Account[]>());
export const accountsFor = (seatId: string): readonly Account[] => ACCOUNTS.get(seatId) ?? [];
export const COST_SOURCE = { name: "Massachusetts Office of Campaign and Political Finance", url: "https://www.ocpf.us/Reports", period: "from January 1 to November 30, 2026" } as const;
export const ACCOUNT_SEATS = ACCOUNTS.size;

export const COST_CHAMBERS = { state_house: "State house", state_senate: "State senate" } as const;
export const COST_YEARS = [...new Set(COST_RACES.map(({ year }) => year))].sort((left, right) => right - left);
export const COST_KINDS = { held: "Against a member", open: "No Democratic member running" } as const;
export interface CostQuery { readonly year: string; readonly chamber: string; readonly kind: string }
export function parseCostQuery(params: Readonly<Record<string, string | string[] | undefined>>): CostQuery {
  const one = (key: string, known: readonly string[]): string => { const value = params[key]; return typeof value === "string" && known.includes(value) ? value : ""; };
  return { year: one("year", COST_YEARS.map(String)), chamber: one("chamber", Object.keys(COST_CHAMBERS)), kind: one("kind", Object.keys(COST_KINDS)) };
}
export function costQuerySearch(query: Partial<CostQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
export const findCosts = ({ year, chamber, kind }: CostQuery): readonly CostRace[] => { const names = new Intl.Collator("en-US", { numeric: true }); return COST_RACES.filter((race) => (year === "" || String(race.year) === year) && (chamber === "" || race.chamber === chamber) && (kind === "" || race.held === (kind === "held"))).sort((left, right) => right.year - left.year || names.compare(left.label, right.label)); };
export const costsCsv = (races: readonly CostRace[]): string => toCsv([
  ["year", "state", "chamber", "district", "seat_id_2026", "democratic_member_running", "candidate", "was_the_member", "votes", "share_percent", "spent_dollars", "won"],
  ...races.flatMap((race) => race.people.map((one) => [race.year, race.state, COST_CHAMBERS[race.chamber], race.label, race.seat, race.held ? "yes" : "no", one.name, one.member ? "yes" : "no", one.votes, Math.round(10 * one.share) / 10, one.spent, one.won ? "yes" : "no"])),
]);
