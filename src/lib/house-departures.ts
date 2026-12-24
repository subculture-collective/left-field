import file from "@/rapid-acquisition/house-departures.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { holderId } from "./congress-record";
import { filingEntryFor } from "./filing-calendar";
import { nextHolder } from "./next-holder";
import { openSeatFor } from "./open-seats";
import { toCsv } from "./polling/csv";
import { seatFacts, type SeatFacts } from "./seat-facts";
import { specialFor } from "./special-elections";

/**
 * How many House Democrats did not run again in each election since 2008, by how long they had served and how old they
 * were, and which sitting members the same groups hold now. It counts what groups of members did. It says nothing about
 * what any one of them plans. The counts come from scripts/build-house-departures.py.
 */
export type HowLeft = "retired" | "office" | "early";
export interface Departed { readonly year: number; readonly state: string; readonly district: string; readonly name: string; /** On Election Day. */ readonly age: number; readonly since: number; readonly how: HowLeft; /** The day they said so, kept since 2022. */ readonly told: string | null }
export const DEPARTURES_READ: string = file.readOn;
/** The next election for the whole House. */
export const NEXT_HOUSE = 2028;
const NEXT_DAY = "2028-11-07";

export const departed: readonly Departed[] = (file.left as readonly (Omit<Departed, "told"> & Readonly<{ told?: string }>)[]).map((one) => ({ ...one, told: one.told ?? null }));
export const DEPARTURE_YEARS: readonly number[] = Object.keys(file.members).map(Number).sort((left, right) => left - right);
/** The last three elections, when members left faster than before. */
export const LATELY: readonly number[] = DEPARTURE_YEARS.slice(-3);

/** In order of how often members of each group left lately. */
export const SERVICE_GROUPS = { eighty: "80 or over", longer: "Longer than two terms, 60 to 79", younger: "Longer than two terms, under 60", new: "In their first two terms" } as const;
export type ServiceGroup = keyof typeof SERVICE_GROUPS;
const GROUPS = Object.keys(SERVICE_GROUPS) as readonly ServiceGroup[];
/** Someone who arrived in January 2025 is in their second term on Election Day 2028. */
export const groupOf = (year: number, since: number, age: number): ServiceGroup => age >= 80 ? "eighty" : year - since < 4 ? "new" : age >= 60 ? "longer" : "younger";

export interface LeaveRate { readonly members: number; readonly left: number; readonly retired: number; readonly office: number; readonly early: number }
/** How many of a group were in the House at the start of each term, and how many of them did not run again. */
export function leaveRate(years: readonly number[], group: ServiceGroup | null = null): LeaveRate {
  const inside = (year: number, since: number, age: number): boolean => years.includes(year) && (group === null || groupOf(year, since, age) === group), gone = departed.filter(({ year, since, age }) => inside(year, since, age)), how = (kind: HowLeft): number => gone.filter((one) => one.how === kind).length;
  const members = Object.entries(file.members as Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>).reduce((sum, [year, arrivals]) => sum + Object.entries(arrivals).reduce((count, [since, ages]) => count + ages.filter((age) => inside(Number(year), Number(since), age)).length, 0), 0);
  return { members, left: gone.length, retired: how("retired"), office: how("office"), early: how("early") };
}
export const rateOf = ({ members, left }: LeaveRate): number => (100 * left) / members;
export const groupRates = (years: readonly number[]): Readonly<Record<ServiceGroup, LeaveRate>> => Object.fromEntries(GROUPS.map((group) => [group, leaveRate(years, group)])) as Record<ServiceGroup, LeaveRate>;

/** When members who left said so, from the start of the term to the election. The first covers the weeks before it too. */
export const TOLD_PERIODS = [["By the end of June", 0, "06-30"], ["July to September", 0, "09-30"], ["October to December", 0, "12-31"], ["January to March of the election year", 1, "03-31"], ["Later in the election year", 1, "12-31"]] as const;
export function toldCounts(): readonly Readonly<{ label: string; /** The last day of the same period before the next election. */ until: string; members: number }>[] {
  const told = departed.flatMap(({ year, told: day }) => day === null ? [] : [{ year, day }]), upTo = (index: number): number => index < 0 ? 0 : told.filter(({ year, day }) => day <= `${year - 1 + TOLD_PERIODS[index]![1]}-${TOLD_PERIODS[index]![2]}`).length;
  return TOLD_PERIODS.map(([label, later, last], index) => ({ label, until: `${NEXT_HOUSE - 1 + later}-${last}`, members: upTo(index) - upTo(index - 1) }));
}

export interface HouseDemocrat { readonly seat: SeatFacts; readonly name: string; /** On Election Day 2028. */ readonly age: number; readonly since: number; readonly group: ServiceGroup; /** The day filing closes, where the state has set or the law fixes it. */ readonly filing: string | null }
const ageOn = (birthday: string, day: string): number => Number(day.slice(0, 4)) - Number(birthday.slice(0, 4)) - (day.slice(5) < birthday.slice(5) ? 1 : 0);
let staying: readonly HouseDemocrat[] | undefined;
/** House Democrats who come back in January 2027, to their own seat or to another one, and have not said they are leaving. */
export function houseDemocrats(): readonly HouseDemocrat[] {
  if (staying) return staying;
  const sitting = file.sitting as unknown as Readonly<Record<string, readonly [string, number] | undefined>>, house = seatFacts().filter(({ chamber }) => chamber === "house"), ids = new Map(house.filter(({ party }) => party === "Democratic").map((seat) => [seat.holder, holderId(seat)] as const));
  return staying = house.flatMap((seat) => {
    const next = nextHolder(seat), id = next.name !== null && next.party === "Democratic" ? ids.get(next.name) ?? null : null, known = id === null ? undefined : sitting[id];
    // Voters fill a seat its member is leaving early before 2028, and somebody new will hold it by then.
    if (!known || openSeatFor(seat.id) || specialFor(seat.id)) return [];
    const age = ageOn(known[0], NEXT_DAY), since = known[1];
    return [{ seat, name: next.name!, age, since, group: groupOf(NEXT_HOUSE, since, age), filing: filingEntryFor(seat)?.deadline.date ?? null }];
  });
}
let byId: ReadonlyMap<string, HouseDemocrat> | undefined;
export const houseDemocratFor = (seatId: string): HouseDemocrat | undefined => (byId ??= new Map(houseDemocrats().map((one) => [one.seat.id, one]))).get(seatId);

/** How many Democrats would not run again in 2028 if each group left as often as it has lately, and how many have said so. */
export function outlook(): Readonly<{ members: number; said: readonly SeatFacts[]; expected: number }> {
  const rates = groupRates(LATELY), held = seatFacts().filter((seat) => seat.chamber === "house" && nextHolder(seat).party === "Democratic"), said = held.filter((seat) => openSeatFor(seat.id)), back = houseDemocrats(), fresh = held.length - said.length - back.length;
  return { members: held.length, said, expected: Math.round([...back.map(({ group }) => group), ...Array.from({ length: fresh }, (): ServiceGroup => "new")].reduce((sum, group) => sum + rateOf(rates[group]) / 100, 0)) + said.length };
}

/** One sentence for a seat whose member will be 80 or over; the other groups leave too seldom to be worth a line. */
export function mayOpenWords(one: HouseDemocrat): string | null {
  if (one.group !== "eighty") return null;
  const { left, members } = leaveRate(LATELY, "eighty");
  return `${one.name} will be ${one.age} on Election Day ${NEXT_HOUSE}. In the last three elections, House Democrats aged 80 or over did not run again ${left} times out of ${members}.`;
}

export const MAY_OPEN_SORTS = { often: "Groups that leave most often", harris: "Harris’s largest leads", close: "Closest for president", filing: "Filing closes soonest", since: "Longest since they arrived", state: "State and district" } as const;
export const MAY_OPEN_LEANS = { harris30: "Harris by 30 or more", harris10: "Harris by 10 or more", close: "Within 10 points", trump: "Trump carried it" } as const;
export const MAY_OPEN_STATES = (): readonly (readonly [string, string])[] => [...new Set(houseDemocrats().map(({ seat }) => seat.stateCode))].map((code) => [code, US_STATE_NAMES[code]!] as const).sort((left, right) => left[1].localeCompare(right[1]));
export interface MayOpenQuery { readonly state: string; readonly group: "" | ServiceGroup; readonly lean: "" | keyof typeof MAY_OPEN_LEANS; readonly sort: keyof typeof MAY_OPEN_SORTS }
const has = <T extends object>(names: T, key: string): key is Extract<keyof T, string> => Object.keys(names).includes(key);
export function parseMayOpenQuery(params: Readonly<Record<string, string | string[] | undefined>>): MayOpenQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "", state = one("state").toUpperCase(), group = one("group"), lean = one("lean"), sort = one("sort");
  return { state: MAY_OPEN_STATES().some(([code]) => code === state) ? state : "", group: has(SERVICE_GROUPS, group) ? group : "", lean: has(MAY_OPEN_LEANS, lean) ? lean : "", sort: has(MAY_OPEN_SORTS, sort) ? sort : "often" };
}
export function mayOpenQuerySearch(query: Partial<MayOpenQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "sort" && value === "often")) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
export function findMayOpen({ state, group, lean, sort }: MayOpenQuery): readonly HouseDemocrat[] {
  const margin = ({ seat }: HouseDemocrat): number => seat.president?.margin ?? -999, inside = (value: number): boolean => value !== -999 && { harris30: value >= 30, harris10: value >= 10, close: Math.abs(value) <= 10, trump: value < 0 }[lean || "harris10"];
  const by: Readonly<Record<MayOpenQuery["sort"], (left: HouseDemocrat, right: HouseDemocrat) => number>> = {
    often: (left, right) => GROUPS.indexOf(left.group) - GROUPS.indexOf(right.group) || margin(right) - margin(left), harris: (left, right) => margin(right) - margin(left), close: (left, right) => Math.abs(margin(left)) - Math.abs(margin(right)),
    filing: (left, right) => (left.filing ?? "9999").localeCompare(right.filing ?? "9999"), since: (left, right) => left.since - right.since, state: () => 0,
  };
  return houseDemocrats().filter((one) => (state === "" || one.seat.stateCode === state) && (group === "" || one.group === group) && (lean === "" || inside(margin(one))))
    .sort((left, right) => by[sort](left, right) || left.seat.label.localeCompare(right.seat.label, "en", { numeric: true }));
}

export function mayOpenCsv(found: readonly HouseDemocrat[]): string {
  const rates = groupRates(LATELY);
  return toCsv([
    ["seat_id", "seat", "state", "member", "age_on_election_day_2028", "in_the_house_since", "group", "group_members_last_three_elections", "group_did_not_run_again", "harris_margin_2024", "last_general_democratic_margin", "last_primary_share", "filing_closes_2028"],
    ...found.map(({ seat, name, age, since, group, filing }) => [seat.id, seat.label, seat.stateCode, name, age, since, SERVICE_GROUPS[group], rates[group].members, rates[group].left, seat.president?.margin.toFixed(1) ?? "", seat.general?.democraticMargin?.toFixed(1) ?? "", seat.primary?.contested ? seat.primary.share?.toFixed(1) ?? "" : seat.primary ? "nobody else ran" : "", filing ?? ""]),
  ]);
}
