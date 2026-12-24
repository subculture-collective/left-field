import file from "@/rapid-acquisition/house-open-primaries.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { ENDORSED_RACES, leftBackers, unionBackers } from "./endorsements";
import { fecCandidatePage } from "./fec-pages";
import { outsideRace, seatLabel } from "./outside-money";
import { toCsv } from "./polling/csv";

/** Democratic primaries for the House with no sitting member on the ballot, whose winner went on to Congress. The money is what each campaign paid out by primary day. */
export interface OpenCandidate {
  readonly name: string; /** Their number at the FEC. */ readonly person: string; readonly votes: number; readonly share: number; readonly runoff: number | null; readonly won: boolean;
  /** Null where no payment over $200 was reported. */
  readonly paid: number | null;
  readonly left: boolean; readonly union: boolean;
  /** What outside groups spent for them. */
  readonly outside: number;
}
export interface OpenRace {
  readonly id: string; readonly year: number; readonly stateCode: string; readonly seat: string; readonly day: string;
  /** The Democrat's lead in November, in points. */
  readonly november: number; readonly safe: boolean; readonly runoff: boolean; /** Whether anyone listed who backed the candidates. */ readonly listed: boolean;
  /** In order of finish, the winner first. */
  readonly candidates: readonly OpenCandidate[];
}
/** A seat counts as safe where the Democrat won in November by this many points or more. */
export const SAFE_LEAD = 20;
type FileRace = Readonly<{ year: number; state: string; district: string; day: string; november: number; candidates: readonly Readonly<{ name: string; person: string; votes: number; runoff?: number; paid?: number }>[] }>;
export const OPEN_PRIMARIES_READ: string = file.readOn;

let races: readonly OpenRace[] | null = null;
export function openPrimaries(): readonly OpenRace[] {
  const endorsed = new Map(ENDORSED_RACES.map((race) => [race.id, race]));
  return races ??= (file.races as readonly FileRace[]).map(({ year, state, district, day, november, candidates }) => {
    const id = `${year}-${state}${district}`, seat = seatLabel(state, district), total = candidates.reduce((sum, { votes }) => sum + votes, 0), list = endorsed.get(id), money = outsideRace(year, state, seat);
    return {
      id, year, stateCode: state, seat, day, november, safe: november >= SAFE_LEAD, runoff: candidates.some(({ runoff }) => runoff), listed: list !== undefined,
      candidates: candidates.map(({ name, person, votes, runoff, paid }, index) => {
        const backed = list?.candidates.find((one) => one.name === name);
        return { name, person, votes, share: (100 * votes) / total, runoff: runoff ?? null, won: index === 0, paid: paid ?? null, left: backed !== undefined && leftBackers(backed).length > 0, union: backed !== undefined && unionBackers(backed).length > 0, outside: money?.candidates.find((one) => one.name === name)?.forThem ?? 0 };
      }),
    };
  });
}

const sorted = (values: readonly number[]): readonly number[] => [...values].sort((left, right) => left - right);
const at = (values: readonly number[], point: number): number => sorted(values)[Math.min(values.length - 1, Math.floor(values.length * point))]!;
const paidBy = ({ paid }: OpenCandidate): number => paid ?? 0;
/** What the best-funded of everybody else paid out. */
const topRival = (race: OpenRace, one: OpenCandidate): number => Math.max(0, ...race.candidates.filter((other) => other !== one).map(paidBy));

export interface OpenNorm { readonly primaries: number; readonly low: number; readonly middle: number; readonly high: number; readonly field: number; readonly share: number; /** Primaries whose winner paid out the most. */ readonly biggest: number; readonly least: Readonly<{ race: OpenRace; winner: OpenCandidate }>; readonly helped: number }
export function openNorm(safe: boolean): OpenNorm {
  const inside = openPrimaries().filter((race) => race.safe === safe), won = inside.map((race) => ({ race, winner: race.candidates[0]! })), paid = won.map(({ winner }) => paidBy(winner));
  return {
    primaries: inside.length, low: at(paid, 0.25), middle: at(paid, 0.5), high: at(paid, 0.75), field: at(inside.map(({ candidates }) => candidates.length), 0.5), share: at(won.map(({ winner }) => winner.share), 0.5),
    biggest: won.filter(({ race, winner }) => paidBy(winner) >= topRival(race, winner)).length, least: won.reduce((least, one) => paidBy(one.winner) < paidBy(least.winner) ? one : least), helped: won.filter(({ winner }) => winner.outside >= 100_000).length,
  };
}

export const PAID_BANDS = [["Under $100,000", 0, 100_000], ["$100,000 to $250,000", 100_000, 250_000], ["$250,000 to $500,000", 250_000, 500_000], ["$500,000 to $1 million", 500_000, 1_000_000], ["$1 million to $2 million", 1_000_000, 2_000_000], ["Over $2 million", 2_000_000, Infinity]] as const;
export interface PaidBand { readonly label: string; readonly candidates: number; readonly won: number }
export const paidBands = (safe: boolean): readonly PaidBand[] => PAID_BANDS.map(([label, from, to]) => {
  const inside = openPrimaries().filter((race) => race.safe === safe).flatMap(({ candidates }) => candidates).filter((one) => paidBy(one) >= from && paidBy(one) < to);
  return { label, candidates: inside.length, won: inside.filter(({ won }) => won).length };
});

export interface Tally { readonly candidates: number; readonly won: number }
export interface OpenRun { readonly race: OpenRace; readonly one: OpenCandidate; /** What the best-funded of the others paid out. */ readonly rival: number }
const runs = (test: (one: OpenCandidate) => boolean): readonly OpenRun[] => openPrimaries().flatMap((race) => race.candidates.filter(test).map((one) => ({ race, one, rival: topRival(race, one) })));
/** Everyone a group on the left backed in these primaries. */
export const leftRuns = (): readonly OpenRun[] => runs(({ left }) => left);
/** How much of the best-funded rival's money a campaign had; without end where no rival reported any. */
export const ofRival = ({ one, rival }: OpenRun): number => rival > 0 ? paidBy(one) / rival : Infinity;
export interface LeftRow { readonly label: string; readonly left: Tally; readonly safe: Tally; readonly union: Tally; /** Everybody the left did not back. */ readonly others: Tally }
export function leftByMoney(): readonly LeftRow[] {
  const tally = (rows: readonly OpenRun[]): Tally => ({ candidates: rows.length, won: rows.filter(({ one }) => one.won).length }), left = leftRuns(), others = runs((one) => !one.left);
  return ([["The most of anybody", 1, Infinity], ["Half of the best-funded rival’s or more", 0.5, 1], ["Less than half", 0, 0.5]] as const).map(([label, from, to]) => {
    const inside = (run: OpenRun): boolean => ofRival(run) >= from && (ofRival(run) < to || to === Infinity), backed = left.filter(inside);
    return { label, left: tally(backed), safe: tally(backed.filter(({ race }) => race.safe)), union: tally(backed.filter(({ one }) => one.union)), others: tally(others.filter(inside)) };
  });
}

/** What each winner paid out for a vote, for the kind of seat asked about. */
export const openWinnerPrices = (safe: boolean): readonly number[] => openPrimaries().filter((race) => race.safe === safe).flatMap(({ candidates: [winner] }) => winner && winner.paid !== null ? [winner.paid / winner.votes] : []);

export const OPEN_PRIMARY_YEARS = [...new Set((file.races as readonly FileRace[]).map(({ year }) => year))].sort((left, right) => right - left);
export const OPEN_PRIMARY_STATES = [...new Set((file.races as readonly FileRace[]).map(({ state }) => state))].map((code) => [code, US_STATE_NAMES[code as keyof typeof US_STATE_NAMES]] as const).sort((left, right) => left[1].localeCompare(right[1]));
export const OPEN_PRIMARY_KINDS = { safe: `Won by ${SAFE_LEAD} points or more`, close: "Won by less" } as const;
export const OPEN_PRIMARY_BACKING = { left: "Backed by the left", won: "Backed by the left and won" } as const;
export interface OpenPrimaryQuery { readonly state: string; readonly year: string; readonly kind: string; readonly by: string }
export function parseOpenPrimaryQuery(params: Readonly<Record<string, string | string[] | undefined>>): OpenPrimaryQuery {
  const one = (key: string): string => typeof params[key] === "string" ? params[key] : "", state = one("state").toUpperCase(), year = one("year"), kind = one("kind"), by = one("by");
  return { state: OPEN_PRIMARY_STATES.some(([code]) => code === state) ? state : "", year: OPEN_PRIMARY_YEARS.some((value) => String(value) === year) ? year : "", kind: Object.keys(OPEN_PRIMARY_KINDS).includes(kind) ? kind : "", by: Object.keys(OPEN_PRIMARY_BACKING).includes(by) ? by : "" };
}
export function openPrimaryQuerySearch(query: Partial<OpenPrimaryQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
export const findOpenPrimaries = ({ state, year, kind, by }: OpenPrimaryQuery): readonly OpenRace[] => openPrimaries()
  .filter((race) => (state === "" || race.stateCode === state) && (year === "" || String(race.year) === year) && (kind === "" || race.safe === (kind === "safe")) && (by === "" || race.candidates.some(({ left, won }) => left && (by === "left" || won))))
  .sort((left, right) => right.year - left.year || left.seat.localeCompare(right.seat, "en", { numeric: true }));

export const openPrimariesCsv = (found: readonly OpenRace[]): string => toCsv([
  ["year", "state", "seat", "primary_day", "november_lead_points", "place", "candidate", "votes", "share_percent", "runoff_votes", "won", "paid_out_dollars", "outside_groups_for_them_dollars", "backed_by_the_left", "backed_by_a_union", "page_at_the_fec"],
  ...found.flatMap((race) => race.candidates.map((one, index) => [race.year, race.stateCode, race.seat, race.day, race.november, index + 1, one.name, one.votes, one.share.toFixed(1), one.runoff ?? "", one.won ? "yes" : "no", one.paid ?? "no payments over $200 reported", one.outside, ...[one.left, one.union].map((backed) => !race.listed ? "no list found" : backed ? "yes" : "no"), fecCandidatePage(one.person, race.year) ?? ""])),
]);
