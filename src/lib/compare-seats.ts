import { daysUntil, filingEntryFor } from "./filing-calendar";
import { planSeat } from "./planning-norms";
import { leftVoteFor } from "./primary-precincts";
import { votesToWin, type RaceVotes } from "./seat-brief";
import { octoberElection, seatFactsFor, type SeatFacts } from "./seat-facts";
import { specialFor } from "./special-elections";

/** Up to four seats side by side: more do not fit on a page or in a head. */
export const COMPARE_LIMIT = 4;

export interface ComparedSeat { readonly seat: SeatFacts; readonly races: readonly RaceVotes[]; readonly shared: boolean; readonly filing: string | null; /** The filing day above is for an early election to fill the seat. */ readonly early: boolean }
export interface SeatChoice { readonly ids: readonly string[]; readonly dropped: number; readonly unknown: number }

/** Reads `?seats=a&seats=b` or `?seats=a,b`. Repeats are merged; what does not fit or does not exist is counted so the page can say so. */
export function parseSeatChoice(value: string | readonly string[] | undefined, known: (id: string) => boolean = (id) => seatFactsFor(id) !== undefined): SeatChoice {
  const asked = [...new Set((typeof value === "string" ? [value] : value ?? []).flatMap((part) => part.split(",")).map((id) => id.trim()).filter(Boolean))], found = asked.filter(known);
  return { ids: found.slice(0, COMPARE_LIMIT), dropped: Math.max(0, found.length - COMPARE_LIMIT), unknown: asked.length - found.length };
}

export const compareHref = (ids: readonly string[]): string => ids.length === 0 ? "/compare" : `/compare?${ids.map((id) => `seats=${encodeURIComponent(id)}`).join("&")}`;

export function comparedSeat(seat: SeatFacts, now = new Date()): ComparedSeat {
  const planned = planSeat(seat), special = specialFor(seat.id, now)?.filingDeadline ?? null, early = special !== null && daysUntil(special, now) >= 0;
  return { seat, races: votesToWin(seat, planned), shared: planned.shared.length > 0, filing: early ? special : filingEntryFor(seat)?.deadline.date ?? null, early };
}

const whole = (value: number): string => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const named = (seats: readonly ComparedSeat[]): string => seats.map(({ seat }) => seat.label).join(" and ");
/** The seats with the lowest value, when at least two seats have one and they are not all level. */
function lowest(seats: readonly ComparedSeat[], value: (row: ComparedSeat) => number | null): Readonly<{ seats: readonly ComparedSeat[]; value: number; compared: number }> | null {
  const rows = seats.flatMap((row) => { const own = value(row); return own === null ? [] : [{ row, own }]; });
  if (rows.length < 2) return null;
  const least = Math.min(...rows.map((entry) => entry.own));
  if (rows.every((entry) => entry.own === least)) return null;
  return { seats: rows.filter((entry) => entry.own === least).map((entry) => entry.row), value: least, compared: rows.length };
}

/** Where the seats differ most, in sentences. Each names how many of the seats had the fact. */
export function standouts(seats: readonly ComparedSeat[], day: (date: string) => string): string[] {
  const lines: string[] = [], among = (compared: number): string => compared === seats.length ? "" : ` of the ${compared} with a figure`;
  const votes = lowest(seats, (row) => row.races[0]?.rows[0]?.votesToWin ?? null);
  if (votes) lines.push(`${named(votes.seats)} ${votes.seats.length > 1 ? "take" : "takes"} the fewest votes to win${among(votes.compared)}: ${whole(votes.value)}${votes.seats.length === 1 ? `, in the ${octoberElection(votes.seats[0]!.seat) ? "October election" : votes.seats[0]!.races[0]!.race === "general" ? "general election" : "primary"}` : ""}.`);
  const share = lowest(seats, ({ seat }) => seat.primary?.contested && seat.primary.kind !== "all_party_primary" && seat.primary.places === 1 ? seat.primary.share : null);
  if (share) lines.push(`${named(share.seats)} ${share.seats.length > 1 ? "have" : "has"} the holder with the weakest contested primary${among(share.compared)}: ${share.value.toFixed(1)}%.`);
  // Only seats that voted in the same primary can be put side by side.
  const left = seats.flatMap(({ seat }) => { const vote = leftVoteFor(seat); return vote ? [{ seat, vote }] : []; }), most = left.length > 1 ? Math.max(...left.map(({ vote }) => Math.round(vote.here))) : null, top = left.filter(({ vote }) => Math.round(vote.here) === most);
  if (top.length === 1 && new Set(left.map(({ vote }) => vote.primary.id)).size === 1) lines.push(`${top[0]!.seat.label} voted most for ${top[0]!.vote.name}, whom Bernie Sanders endorsed, in the ${top[0]!.vote.primary.day.slice(0, 4)} primary${among(left.length)}: ${most}%.`);
  const general = lowest(seats, ({ seat }) => seat.president === null ? null : Math.abs(seat.president.margin));
  if (general && general.value < 10) lines.push(`${named(general.seats)} had the closest vote for president in 2024${among(general.compared)}: ${general.value.toFixed(1)} points.`);
  const filing = lowest(seats, (row) => row.filing === null ? null : Date.parse(row.filing));
  if (filing) lines.push(`${named(filing.seats)} ${filing.seats.length > 1 ? "file" : "files"} first${among(filing.compared)}: ${day(new Date(filing.value).toISOString().slice(0, 10))}.`);
  return lines;
}
