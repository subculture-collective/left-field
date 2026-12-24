import { seatCase, SHORTLIST_GROUPS, verdictOf, type ShortlistGroup, type ShortlistSeat } from "./area-shortlist";
import { cityLabel, findCities } from "./city-elections";
import { declaredFor, declaredWords } from "./declared-candidates";
import { daysUntil, filingCalendar, type FilingEntry } from "./filing-calendar";
import { toCsv } from "./polling/csv";
import { votesToWin } from "./seat-brief";
import { CHAMBER_NAMES, seatFacts } from "./seat-facts";
import { publicOrigin } from "./seo";
import { filingShut, specialElections } from "./special-elections";

/**
 * Everything on a 2027 ballot in one place: the legislatures and governors of the states that vote in odd years, the
 * special elections, and the large cities. The seats are sorted by the rules of the area shortlist.
 */
export const RACE_YEAR = 2027;
export interface StateRaces {
  readonly entry: FilingEntry;
  readonly closed: boolean;
  /** Every seat on the ballot, by group. A seat with a special election first is judged by that election. */
  readonly groups: Readonly<Record<ShortlistGroup, readonly ShortlistSeat[]>>;
  readonly seats: number;
}
const GROUPS = Object.keys(SHORTLIST_GROUPS) as readonly ShortlistGroup[];
const margin = ({ seat }: ShortlistSeat): number => seat.president?.margin ?? -99;
const names = new Intl.Collator("en-US", { numeric: true });
const inOrder = (group: ShortlistGroup) => (left: ShortlistSeat, right: ShortlistSeat): number =>
  (group === "look" ? right.openings.length - left.openings.length : 0) || (group === "general" ? Math.abs(margin(left)) - Math.abs(margin(right)) : margin(right) - margin(left)) || names.compare(left.seat.label, right.seat.label);

const dayOf = ({ deadline }: FilingEntry): string => deadline.date ?? `${RACE_YEAR + 1}`;
/** The states that elect a legislature or a governor in 2027. The ones still open to file come first, soonest first. */
export function stateRaces(now = new Date()): readonly StateRaces[] {
  const cases = seatFacts().filter((seat) => seat.nextElection === RACE_YEAR).map((seat) => seatCase(seat, now));
  return filingCalendar().filter(({ year }) => year === RACE_YEAR).map((entry): StateRaces => {
    const mine = cases.filter(({ seat }) => seat.stateCode === entry.stateCode && entry.chambers.includes(seat.chamber));
    return { entry, closed: entry.deadline.date !== null && daysUntil(entry.deadline.date, now) < 0, seats: mine.length, groups: Object.fromEntries(GROUPS.map((group) => [group, mine.filter((row) => row.group === group).sort(inOrder(group))])) as unknown as StateRaces["groups"] };
  }).sort((left, right) => Number(left.closed) - Number(right.closed) || dayOf(left.entry).localeCompare(dayOf(right.entry)));
}

/** Special elections somebody can still file for, and the cities where the same is true. */
export const openSpecials = (now = new Date()) => specialElections(now).filter((race) => !filingShut(race, now));
export const openCityRaces = (now = new Date()) => findCities({ state: "", office: "", when: "open", sort: "filing" }, now);

export interface FilingDate { readonly date: string; readonly label: string; readonly href: string; readonly kind: "state" | "special" | "city" }
/** Each day somebody has to have filed by, soonest first. Cities of one state that share a day are one line. */
export function filingDates(now = new Date()): readonly FilingDate[] {
  const cities = new Map<string, { date: string; state: string; names: string[] }>();
  for (const city of openCityRaces(now)) if (city.deadline.date) { const key = `${city.deadline.date} ${city.stateCode}`, found = cities.get(key); if (found) found.names.push(city.city); else cities.set(key, { date: city.deadline.date, state: city.stateCode, names: [cityLabel(city)] }); }
  return [
    ...stateRaces(now).flatMap(({ entry, closed }): FilingDate[] => entry.deadline.date && !closed ? [{ date: entry.deadline.date, label: `${entry.stateName}: ${entry.offices.charAt(0).toLowerCase()}${entry.offices.slice(1)}`, href: `#${entry.id}`, kind: "state" }] : []),
    ...openSpecials(now).flatMap((race): FilingDate[] => race.filingDeadline ? [{ date: race.filingDeadline, label: `Special election: ${race.office}`, href: `/special-elections#${race.id}`, kind: "special" }] : []),
    ...[...cities.values()].map(({ date, state, names: found }): FilingDate => ({ date, label: `City elections: ${found.length > 3 ? `${found[0]} and ${found.length - 1} more cities` : found.join(", ")}`, href: `/cities?state=${state}`, kind: "city" })),
  ].sort((left, right) => left.date.localeCompare(right.date) || left.label.localeCompare(right.label));
}

export const racesCsv = (states: readonly StateRaces[]): string => toCsv([
  ["seat_id", "seat", "state", "office", "holder", "party", "filing_deadline", "primary_date", "harris_margin_2024", "group", "reason", "votes_to_win", "votes_to_win_in", "votes_to_win_basis", "said_they_are_running", "seat_page"],
  ...states.flatMap(({ entry, groups }) => GROUPS.flatMap((group) => groups[group].map((row) => {
    const { seat, why } = row, race = votesToWin(seat)[0], first = race?.rows[0];
    return [seat.id, seat.label, seat.stateCode, CHAMBER_NAMES[seat.chamber], seat.holder, seat.party, entry.deadline.date, entry.primary.date, seat.president?.margin ?? null, verdictOf(row), why.text, first?.votesToWin ?? seat.primary?.line?.lastIn ?? null, first ? race!.race : seat.primary?.line?.lastIn ? "primary" : null, first?.evidence.label ?? (seat.primary?.line?.lastIn ? `Won the last of ${seat.primary.places} places in ${seat.primary.year}` : null), declaredFor(seat)?.others.map(declaredWords).join("; ") || null, `${publicOrigin}/priorities/${encodeURIComponent(seat.id)}`];
  }))),
]);
