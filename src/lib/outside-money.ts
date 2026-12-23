import file from "@/rapid-acquisition/house-primary-outside.json";
import donations from "@/rapid-acquisition/house-primary-donors.json";
import described from "@/rapid-acquisition/spending-groups.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { HOUSE_LINES_CHANGED, seatFacts, type SeatFacts } from "./seat-facts";
import { csvCell } from "./seat-finder";

/** What groups outside the campaigns spent in every contested Democratic primary for the US House since 2018, from their own reports to the FEC. */
type Side = "for" | "against";
interface FileRace {
  readonly year: number; readonly state: string; readonly district: string; /** Candidates on the ballot. */ readonly running: number; readonly runoff?: true; readonly holder?: true;
  /** In order of finish; only the first two and anyone money was spent on. */
  readonly candidates?: readonly Readonly<{ name: string; share: number; holder?: true }>[];
  readonly spent?: readonly (readonly [group: string, candidate: number, side: Side, dollars: number])[];
  /** Dollars by whole weeks before the primary; 2026 only. */
  readonly weeks?: Readonly<Record<string, number>>;
}
const FILE = file.races as unknown as readonly FileRace[];
export const seatLabel = (state: string, district: string): string => `${state}-${district === "00" ? "AL" : Number(district)}`;

/** Money a group reported receiving since 2017. People are a sum; the FEC's rules on donors' names are why. */
export interface GroupDonors { readonly total: number; readonly people: number; readonly top: readonly Readonly<{ name: string; dollars: number }>[] }
interface Description { readonly id: string; readonly name: string; readonly kind: string; readonly about: string; readonly note?: string; readonly sources: readonly Readonly<{ label: string; url: string }>[] }
export interface SpendingGroup { readonly id: string; readonly name: string; /** What it is for, in a word or two. */ readonly kind: string | null; readonly about: string | null; readonly note: string | null; readonly donors: GroupDonors | null; readonly sources: readonly Readonly<{ label: string; url: string }>[] }
const KNOWN = new Map((described.groups as readonly Description[]).map((one) => [one.id, one]));
const DONORS = new Map(Object.entries(donations.groups as unknown as Readonly<Record<string, { total: number; people: number; top: [string, number, number, number][] }>>).map(([id, { total, people, top }]) => [id, { total, people, top: top.map(([name, dollars]) => ({ name, dollars })) }]));
/** Groups file their names in capitals as often as not. */
const plainName = (name: string): string => /[a-z]{2}/.test(name) ? name : name.toLowerCase().replace(/(^|[\s\-(/"“.])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase()).replace(/\b(Pac|Afl|Cio|Nyc|Usa|Dmfi|Ny|Fec)\b/g, (word) => word.toUpperCase()).replace(/\b(Of|And|For|The|In|To|A|On)\b(?!$)/g, (word, _, at: number) => at === 0 ? word : word.toLowerCase());
export const SPENDING_GROUPS: ReadonlyMap<string, SpendingGroup> = new Map(file.groups.map(({ id, name }) => { const known = KNOWN.get(id); return [id, { id, name: known?.name ?? plainName(name), kind: known?.kind ?? null, about: known?.about || null, note: known?.note || null, donors: DONORS.get(id) ?? null, sources: known?.sources ?? [] }]; }));

export interface Spending { readonly group: SpendingGroup; readonly candidate: string; readonly side: Side; readonly dollars: number; /** The candidate it backed won, or the one it opposed lost. */ readonly gotIt: boolean }
export interface OutsideCandidate { readonly name: string; readonly share: number; readonly holder: boolean; readonly won: boolean; readonly forThem: number; readonly against: number }
export interface OutsideRace {
  readonly id: string; readonly year: number; readonly stateCode: string; readonly district: string; readonly seat: string; readonly running: number; readonly runoff: boolean;
  /** A sitting member was on the ballot. */
  readonly held: boolean; readonly total: number; readonly candidates: readonly OutsideCandidate[]; readonly spent: readonly Spending[];
}
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

let all: readonly OutsideRace[] | undefined;
/** Every contested primary, those without outside money included. */
export function outsideRaces(): readonly OutsideRace[] {
  return (all ??= FILE.map((race) => {
    const spent = race.spent ?? [], people = race.candidates ?? [];
    return {
      id: `${race.year}-${race.state}${race.district}`, year: race.year, stateCode: race.state, district: race.district, seat: seatLabel(race.state, race.district), running: race.running, runoff: race.runoff === true,
      held: race.holder === true || people.some(({ holder }) => holder), total: sum(spent.map((one) => one[3])),
      candidates: people.map((one, index) => ({ name: one.name, share: one.share, holder: one.holder === true, won: index === 0, forThem: sum(spent.filter((row) => row[1] === index && row[2] === "for").map((row) => row[3])), against: sum(spent.filter((row) => row[1] === index && row[2] === "against").map((row) => row[3])) })),
      spent: spent.map(([group, index, side, dollars]) => ({ group: SPENDING_GROUPS.get(group)!, candidate: people[index]!.name, side, dollars, gotIt: (index === 0) === (side === "for") })),
    };
  }));
}
export const outsideRace = (year: number, stateCode: string, seat: string): OutsideRace | undefined => outsideRaces().find((race) => race.year === year && race.stateCode === stateCode && race.seat === seat);

export interface OutsideYear { readonly year: number; readonly dollars: number; readonly contested: number; readonly any: number; readonly million: number }
export const outsideYears = (races: readonly OutsideRace[] = outsideRaces()): readonly OutsideYear[] => [...new Set(races.map(({ year }) => year))].sort().map((year) => {
  const inside = races.filter((race) => race.year === year);
  return { year, dollars: sum(inside.map(({ total }) => total)), contested: inside.length, any: inside.filter(({ total }) => total > 0).length, million: inside.filter(({ total }) => total >= 1_000_000).length };
});

export interface OutsideWeek { /** Whole weeks left before the primary. */ readonly week: number; readonly dollars: number; readonly share: number }
/** When 2026's money was spent, counted back from each state's primary day. The last row is that week and every one before it. */
export function outsideWeeks(last = 8): readonly OutsideWeek[] {
  const weeks = new Map<number, number>();
  for (const race of FILE) for (const [week, dollars] of Object.entries(race.weeks ?? {})) { const at = Math.min(last, Number(week)); weeks.set(at, (weeks.get(at) ?? 0) + dollars); }
  const total = sum([...weeks.values()]);
  return [...weeks].sort((left, right) => left[0] - right[0]).map(([week, dollars]) => ({ week, dollars, share: (100 * dollars) / total }));
}

const LEANS = [
  { lean: "Harris by 20 or more", from: 20, to: Infinity }, { lean: "Harris by 5 to 20", from: 5, to: 20 }, { lean: "Within 5 points", from: -5, to: 5 }, { lean: "Trump by 5 or more", from: -Infinity, to: -5 },
] as const;
export interface OutsideLean { readonly lean: string; readonly held: boolean; readonly primaries: number; readonly any: number; readonly million: number; readonly middle: number; readonly most: OutsideRace | null }
const houseSeats = (): readonly SeatFacts[] => seatFacts().filter(({ chamber }) => chamber === "house");
const labelOf = ({ stateCode, label }: SeatFacts): string => seatLabel(stateCode, label.replace(/^\w+-/, "").replace("AL", "00"));
const leanOf = (margin: number) => LEANS.find(({ from, to }) => margin >= from && margin < to)!;
let margins: ReadonlyMap<string, number> | undefined;
/** 2026 primaries by how the district voted for president. States that have redrawn since 2024 are left out: the vote here is on the old lines. */
export function outsideLeans(races: readonly OutsideRace[] = outsideRaces()): readonly OutsideLean[] {
  margins ??= new Map(houseSeats().flatMap((seat) => seat.president && !HOUSE_LINES_CHANGED[seat.stateCode] ? [[labelOf(seat), seat.president.margin] as const] : []));
  const placed = races.flatMap((race) => { const margin = race.year === 2026 ? margins!.get(race.seat) : undefined; return margin === undefined || HOUSE_LINES_CHANGED[race.stateCode] ? [] : [{ race, lean: leanOf(margin).lean }]; });
  return [false, true].flatMap((held) => LEANS.flatMap(({ lean }) => {
    const inside = placed.filter((one) => one.race.held === held && one.lean === lean).map(({ race }) => race).sort((left, right) => left.total - right.total);
    return inside.length === 0 ? [] : [{ lean, held, primaries: inside.length, any: inside.filter(({ total }) => total > 0).length, million: inside.filter(({ total }) => total >= 1_000_000).length, middle: (inside[Math.floor((inside.length - 1) / 2)]!.total + inside[Math.ceil((inside.length - 1) / 2)]!.total) / 2, most: inside.at(-1)!.total > 0 ? inside.at(-1)! : null }];
  }));
}
/** The row of outsideLeans() a House seat falls in, were its member not to run. */
export const leanForSeat = (seat: SeatFacts, held: boolean): OutsideLean | undefined => seat.chamber !== "house" || !seat.president || HOUSE_LINES_CHANGED[seat.stateCode] ? undefined : outsideLeans().find((row) => row.held === held && row.lean === leanOf(seat.president!.margin).lean);
export const raceForSeat = (seat: SeatFacts, year = 2026): OutsideRace | undefined => seat.chamber !== "house" ? undefined : outsideRace(year, seat.stateCode, labelOf(seat));

export interface GroupRecord { readonly group: SpendingGroup; readonly dollars: number; readonly years: readonly number[]; readonly races: number; /** Primaries where more of its money went for the winner or against someone who lost than the other way. */ readonly right: number; readonly biggest: Readonly<{ race: OutsideRace; candidate: string; side: Side; dollars: number }> }
export function groupRecords(races: readonly OutsideRace[] = outsideRaces()): readonly GroupRecord[] {
  const found = new Map<string, { race: OutsideRace; one: Spending }[]>();
  for (const race of races) for (const one of race.spent) found.set(one.group.id, [...(found.get(one.group.id) ?? []), { race, one }]);
  return [...found.values()].map((rows) => {
    const by = new Map<string, number>(), best = rows.reduce((most, row) => row.one.dollars > most.one.dollars ? row : most);
    for (const { race, one } of rows) by.set(race.id, (by.get(race.id) ?? 0) + (one.gotIt ? one.dollars : -one.dollars));
    return { group: best.one.group, dollars: sum(rows.map(({ one }) => one.dollars)), years: [...new Set(rows.map(({ race }) => race.year))].sort(), races: by.size, right: [...by.values()].filter((value) => value > 0).length, biggest: { race: best.race, candidate: best.one.candidate, side: best.one.side, dollars: best.one.dollars } };
  }).sort((left, right) => right.dollars - left.dollars);
}

export interface KindRecord { readonly kind: string; readonly groups: number; readonly dollars: number; readonly byYear: ReadonlyMap<number, number>; readonly races: number; readonly right: number }
/** The same by what the groups are for. Groups we have not looked up are one row, last. */
export function kindRecords(races: readonly OutsideRace[] = outsideRaces()): readonly KindRecord[] {
  const NONE = "Not looked up", kinds = [...new Set([...SPENDING_GROUPS.values()].map(({ kind }) => kind ?? NONE))];
  return kinds.map((kind) => {
    const byYear = new Map<number, number>(), groups = new Set<string>(); let count = 0, right = 0, dollars = 0;
    for (const race of races) {
      const mine = race.spent.filter((one) => (one.group.kind ?? NONE) === kind); if (mine.length === 0) continue;
      const total = sum(mine.map((one) => one.dollars)); count += 1; dollars += total; byYear.set(race.year, (byYear.get(race.year) ?? 0) + total);
      if (sum(mine.map((one) => one.gotIt ? one.dollars : -one.dollars)) > 0) right += 1;
      for (const one of mine) groups.add(one.group.id);
    }
    return { kind, groups: groups.size, dollars, byYear, races: count, right };
  }).filter(({ races: count }) => count > 0).sort((left, right) => Number(left.kind === NONE) - Number(right.kind === NONE) || right.dollars - left.dollars);
}

/** Primaries where one candidate had at least twice the outside help of anyone else, and whether that candidate won. Help is money for them and against their opponents, shared out equally. */
export function helpedMost(races: readonly OutsideRace[] = outsideRaces(), least = 1_000_000): Readonly<{ primaries: number; won: number }> {
  const counted = races.filter(({ total, held }) => total >= least && !held).flatMap((race) => { const [first, second] = [...race.candidates].sort((left, right) => right.forThem - left.forThem); return first && first.forThem >= 2 * (second?.forThem ?? 0) && first.forThem > 0 ? [first.won] : []; });
  return { primaries: counted.length, won: counted.filter(Boolean).length };
}

export const OUTSIDE_YEARS = [...new Set(FILE.map(({ year }) => year))].sort((left, right) => right - left);
export const OUTSIDE_STATES = [...new Set(FILE.filter(({ spent }) => spent).map(({ state }) => state))].map((code) => [code, US_STATE_NAMES[code as keyof typeof US_STATE_NAMES]] as const).sort((left, right) => left[1].localeCompare(right[1]));
export const OUTSIDE_SORTS = { total: "Most spent", year: "Newest" } as const;
export type OutsideSort = keyof typeof OUTSIDE_SORTS;
export interface OutsideQuery { readonly state: string; readonly year: string; readonly group: string; readonly sort: OutsideSort }
export function parseOutsideQuery(params: Readonly<Record<string, string | string[] | undefined>>): OutsideQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "", state = one("state").toUpperCase(), year = one("year"), group = one("group").toUpperCase(), sort = one("sort");
  return { state: OUTSIDE_STATES.some(([code]) => code === state) ? state : "", year: OUTSIDE_YEARS.some((value) => String(value) === year) ? year : "", group: SPENDING_GROUPS.has(group) ? group : "", sort: Object.keys(OUTSIDE_SORTS).includes(sort) ? sort as OutsideSort : "total" };
}
export function outsideQuerySearch(query: Partial<OutsideQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "sort" && value === "total")) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
export function findOutside({ state, year, group, sort }: OutsideQuery): readonly OutsideRace[] {
  const worth = (race: OutsideRace): number => group === "" ? race.total : sum(race.spent.filter((one) => one.group.id === group).map(({ dollars }) => dollars));
  return outsideRaces().filter((race) => race.total > 0 && (state === "" || race.stateCode === state) && (year === "" || String(race.year) === year) && (group === "" || worth(race) > 0))
    .sort((left, right) => (sort === "year" ? right.year - left.year : 0) || worth(right) - worth(left) || left.id.localeCompare(right.id));
}
export const outsideCsv = (races: readonly OutsideRace[]): string => [
  ["year", "state", "seat", "sitting_member_on_ballot", "group", "group_fec_id", "group_kind", "candidate", "for_or_against", "dollars", "candidate_share_percent", "candidate_won"],
  ...races.flatMap((race) => race.spent.map(({ group, candidate, side, dollars }) => { const person = race.candidates.find(({ name }) => name === candidate)!; return [race.year, race.stateCode, race.seat, race.held ? "yes" : "no", group.name, group.id, group.kind ?? "", candidate, side, dollars, person.share, person.won ? "yes" : "no"]; })),
].map((row) => row.map((value) => csvCell(value)).join(",")).join("\r\n") + "\r\n";
export const GROUPS_CHECKED_ON: string = described.checkedOn;
