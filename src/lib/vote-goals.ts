import type { Race } from "./campaign-math";
import { planSeat } from "./planning-norms";
import { toCsv } from "./polling/csv";
import { contestTitle, electorateFor, percent, primariesFor, type PrimaryContest } from "./primary-precincts";
import { votesToWin } from "./seat-brief";
import { precinctsFor, type SeatPrecinct } from "./seat-precincts";
import { octoberElection, type SeatFacts } from "./seat-facts";

/**
 * One vote goal split over a district's precincts, by how each voted before. The precincts keep their order of strength: the
 * odds of a vote move by the same factor in all of them until the goals add up. It is arithmetic on an old result, not a forecast.
 */
export interface GoalPlace { readonly name: string; readonly area: string; readonly cast: number; readonly votes: number }
export interface GoalBase {
  readonly id: string;
  /** Whose votes these were, for the list a reader picks from. */
  readonly label: string;
  /** The person, or null where every precinct starts level. */
  readonly who: string | null;
  readonly places: readonly GoalPlace[];
  readonly units: readonly [string, string];
  /** Percent of the votes that were counted for a wider area and are spread over its precincts here. */
  readonly spread: number;
}
export interface PrecinctGoal extends GoalPlace { readonly expected: number; readonly goal: number; readonly goalShare: number; readonly pastShare: number; /** Percent of the goal in this precinct and every one with more. */ readonly running: number }
export interface VoteGoals { readonly rows: readonly PrecinctGoal[]; readonly half: number; readonly past: number; readonly needed: number }

/** Votes counted under one heading for a county are shared out by the votes its precincts counted themselves. */
export function spreadCentral(rows: readonly Readonly<GoalPlace & { central: boolean; within: string }>[]): Readonly<{ places: readonly GoalPlace[]; spread: number }> {
  const placed = rows.filter(({ central }) => !central), sum = (list: readonly GoalPlace[], key: "cast" | "votes"): number => list.reduce((total, row) => total + row[key], 0);
  const central = rows.filter((row) => row.central), inside = (within: string) => placed.filter((row) => row.within === within), counted = new Set(placed.map(({ within }) => within).filter((within) => sum(inside(within), "cast") > 0));
  const extra = (within: string | null): Readonly<{ cast: number; votes: number }> => { const list = central.filter((row) => within === null ? !counted.has(row.within) : row.within === within); return { cast: sum(list, "cast"), votes: sum(list, "votes") }; };
  const rest = extra(null), all = sum(placed, "cast"), per = new Map([...counted].map((within) => [within, { ...extra(within), own: sum(inside(within), "cast") }]));
  const places = placed.map(({ name, area, cast, votes, within }): GoalPlace => {
    const near = per.get(within), here = near ? cast / near.own : 0, whole = all > 0 ? cast / all : 0;
    return { name, area, cast: cast + (near?.cast ?? 0) * here + rest.cast * whole, votes: votes + (near?.votes ?? 0) * here + rest.votes * whole };
  });
  return { places: all > 0 ? places : [], spread: percent(sum(central, "cast"), sum(rows, "cast")) };
}

const surname = (name: string): string => name.replace(/,? (Jr|Sr|I{1,3}|IV)\.?$/, "").split(" ").at(-1)!.toLowerCase();
function fromContest(contest: PrimaryContest): readonly GoalBase[] {
  return contest.people.map((who, at) => ({ id: `${contest.id}~${at}`, who, label: `${who}: ${contestTitle(contest)}`, units: contest.units, ...spreadCentral(contest.precincts.map((row) => ({ name: row.name, area: row.area, within: row.area, cast: row.cast, votes: row.votes[at]!, central: row.central }))) }));
}
function fromList(id: string, who: string | null, label: string, rows: readonly SeatPrecinct[], count: (row: SeatPrecinct) => Readonly<{ cast: number; votes: number }>): GoalBase {
  return { id, who, label, units: ["precinct", "precincts"], ...spreadCentral(rows.map((row) => ({ name: row.name, area: row.area, within: row.county, central: row.central, ...count(row) }))) };
}

/** What a reader can start from, the likeliest first. Empty where no precinct of the seat is known, with the reason. */
export function goalBases(seat: SeatFacts, race: Race): Readonly<{ bases: readonly GoalBase[]; reason: string | null }> {
  const { list, reason } = precinctsFor(seat), rows = list ? [...list.precincts, ...list.central] : [], everybody = seat.primary?.kind === "all_party_primary";
  if (race === "general") {
    const own = list?.race?.opposed && list.race.all ? [fromList("seat", "the Democrat for this seat", "The Democrat for this seat, November 2024", rows, ({ race: votes }) => ({ cast: votes!.democratic + votes!.republican + votes!.other, votes: votes!.democratic }))] : [];
    return { bases: list ? [fromList("harris", "Kamala Harris", "Kamala Harris, November 2024", rows, ({ votes, harris }) => ({ cast: votes, votes: harris })), ...own] : [], reason };
  }
  // A count of only part of the district cannot be split over all of it, and voters who chose several people have no single share.
  const contests = (primariesFor(seat).contests ?? []).filter(({ partial, seats, precincts }) => partial === null && seats === 1 && precincts.filter(({ central }) => !central).length > 1);
  const level = list ? [everybody ? fromList("harris", "Kamala Harris", "Kamala Harris, November 2024", rows, ({ votes, harris }) => ({ cast: votes, votes: harris })) : fromList("level", null, "The same share in every precinct", rows, ({ harris }) => ({ cast: harris, votes: harris / 2 }))] : [];
  const left = contests.flatMap(({ id, own }) => { const at = own ? undefined : electorateFor(id).sanders?.at; return at === undefined ? [] : [`${id}~${at}`]; })[0], own = contests.find((contest) => contest.own), second = own ? `${own.id}~${own.people[1] && surname(own.people[0]!) === surname(seat.holder) ? 1 : 0}` : undefined, first = left ?? second;
  const bases = contests.flatMap(fromContest).filter(({ places }) => places.length > 1);
  return { bases: [...bases.filter(({ id }) => id === first), ...bases.filter(({ id }) => id !== first), ...level], reason: bases.length + level.length > 0 ? null : reason };
}

/** Votes a precinct is given at the district's own share before its odds are read, so that five voters cannot make it all or nothing. */
const STEADY = 10;
export function voteGoals(places: readonly GoalPlace[], turnout: number, needed: number): VoteGoals {
  const cast = places.reduce((sum, row) => sum + row.cast, 0), past = places.reduce((sum, row) => sum + row.votes, 0) / cast, scale = turnout / cast, within = Math.min(Math.max(past, 0.001), 0.999);
  const known = places.map((row) => ({ row, expected: row.cast * scale, odds: ((share) => share / (1 - share))((row.votes + STEADY * within) / (row.cast + STEADY)) }));
  const at = (factor: number) => ({ odds, expected }: (typeof known)[number]): number => expected * ((odds * factor) / (1 + odds * factor));
  let low = -30, high = 30;
  for (let step = 0; step < 80; step += 1) { const middle = (low + high) / 2; if (known.reduce((sum, one) => sum + at(Math.exp(middle))(one), 0) < needed) low = middle; else high = middle; }
  // Whole votes that still add up: everyone gets the whole part, and the largest remainders get one more.
  const exact = known.map(at(Math.exp(high))), short = needed - exact.reduce((sum, value) => sum + Math.floor(value), 0), more = new Set([...exact.keys()].sort((left, right) => (exact[right]! % 1) - (exact[left]! % 1)).slice(0, Math.max(0, short)));
  const rows = known.map(({ row, expected }, index) => { const goal = Math.floor(exact[index]!) + (more.has(index) ? 1 : 0); return { ...row, expected, goal, goalShare: percent(exact[index]!, expected), pastShare: percent(row.votes, row.cast), running: 0 }; })
    .sort((left, right) => right.goal - left.goal || right.expected - left.expected || left.name.localeCompare(right.name, "en", { numeric: true }));
  let sum = 0, half = 0;
  const running = rows.map((row, index): PrecinctGoal => { sum += row.goal; if (half === 0 && sum * 2 >= needed) half = index + 1; return { ...row, running: percent(sum, needed) }; });
  return { rows: running, half, past: past * 100, needed };
}

const MOST_VOTES = 5_000_000;
export interface GoalAsk { readonly race: Race; readonly from: string; readonly turnout: number | null; readonly needed: number | null }
const count = (value: string | string[] | undefined): number | null => { const text = typeof value === "string" ? value.replace(/[,\s]/g, "") : ""; return /^\d{1,7}$/.test(text) && Number(text) > 0 && Number(text) <= MOST_VOTES ? Number(text) : null; };
export const readGoalAsk = (params: Readonly<Record<string, string | string[] | undefined>>, seat: SeatFacts): GoalAsk => ({ race: (params.race === "general" || params.race === "primary") && !octoberElection(seat) ? params.race : planSeat(seat).race, from: typeof params.from === "string" ? params.from : "", turnout: count(params.turnout), needed: count(params.votes) });

export interface GoalPage extends GoalAsk {
  readonly bases: readonly GoalBase[]; readonly reason: string | null; readonly base: GoalBase | null;
  /** Where the turnout came from, or null where the reader gave it. */
  readonly turnoutFrom: string | null;
  readonly goals: VoteGoals | null;
  /** What to correct before the goal can be split. */
  readonly problem: string | null;
}
/** The whole answer for the page and its download. Without numbers of their own, readers get the seat's first turnout and the votes that win at it. */
export function goalPage(seat: SeatFacts, params: Readonly<Record<string, string | string[] | undefined>>): GoalPage {
  const ask = readGoalAsk(params, seat), { bases, reason } = goalBases(seat, ask.race), base = bases.find(({ id }) => id === ask.from) ?? bases[0] ?? null, races = votesToWin(seat).find(({ race }) => race === ask.race), row = races?.rows[0];
  const turnout = ask.turnout ?? row?.evidence.value ?? null, needed = ask.needed ?? (turnout !== null && races ? Math.floor((turnout * races.aim.value) / 100) + 1 : null);
  const problem = base === null ? null : turnout === null || needed === null ? "This district fills several seats together, or its last race was not counted, so no number here says what wins. Put in the votes you expect and the votes you need." : needed >= turnout ? "The votes you need have to be fewer than the votes you expect." : null;
  return { ...ask, turnout, needed, bases, reason, base, turnoutFrom: ask.turnout === null ? row?.evidence.label ?? null : null, goals: base && turnout !== null && needed !== null && !problem ? voteGoals(base.places, turnout, needed) : null, problem };
}

export const goalsCsv = ({ goals, base }: GoalPage): string => toCsv([
  [base!.units[0].replace(/ /g, "_"), "area", "votes_expected", "goal", "goal_percent", ...(base!.who === null ? [] : [`${base!.who} %`])],
  ...goals!.rows.map((row) => [row.name, row.area, Math.round(row.expected), row.goal, row.goalShare.toFixed(1), ...(base!.who === null ? [] : [row.pastShare.toFixed(1)])]),
]);
