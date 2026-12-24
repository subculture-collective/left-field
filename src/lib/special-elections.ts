import byHand from "@/rapid-acquisition/special-elections-checked.json";
import specials from "@/rapid-acquisition/special-elections.json";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { fmtDay } from "./dates";
import { calendarFile, daysUntil, type CalendarEvent } from "./filing-calendar";
import { toCsv } from "./polling/csv";
import { seatAt, seatsAt, type RacePlace } from "./race-seats";
import { districtPresident, type SeatFacts } from "./seat-facts";

/**
 * Elections called to fill one empty seat in Congress, a legislature or the
 * District's council. The races, candidates and news reports come from
 * Wikipedia's running list, reread by scripts/build-special-elections.py. That
 * list leaves out the U.S. Senate, so those races are entered by hand. The
 * deadlines, and what the state's own page says, were checked by hand and are
 * in special-elections-checked.json.
 */
export interface RaceSource { readonly publisher: string; readonly title: string; readonly date?: string | null; readonly url: string }
export interface RaceCandidate { readonly name: string; readonly party?: string }
export interface Endorsement { readonly who: string; readonly group: string; readonly url: string }
interface Checked {
  readonly on: string; readonly confidence: "official" | "news" | "none";
  readonly date?: string; readonly dateNote?: string; readonly primary?: string; readonly runoff?: string;
  readonly filingDeadline?: string; readonly filingNote?: string;
  readonly official?: string; readonly sources: readonly string[];
  /** A newer or better report of the vacancy than the running list gives. */
  readonly source?: RaceSource;
  readonly why?: string; readonly candidates?: readonly RaceCandidate[];
  /** People on the running list who did not file. */
  readonly out?: readonly string[];
  /** The list calls the race settled, and it is not. */
  readonly open?: boolean;
  readonly endorsed?: readonly Endorsement[];
  /** Who holds the seat until the election; no name where nobody has been chosen. */
  readonly successor?: Successor;
  /** The race itself, for the U.S. Senate, which Wikipedia's running lists leave out. */
  readonly listed?: ListedRace;
}
export interface Successor { readonly name: string | null; readonly party: SeatFacts["party"] }
export interface ListedRace extends RacePlace { readonly party: string; readonly why: string; readonly source: RaceSource | null; readonly date: string | null; readonly settled?: boolean; readonly note?: string; readonly candidates: readonly RaceCandidate[] }
export interface SpecialElection {
  readonly id: string; readonly stateCode: string; readonly stateName: string; readonly office: string;
  readonly holder: string; readonly party: string; readonly why: string; readonly source: RaceSource | null; readonly note: string | null;
  readonly date: string | null; readonly dateNote: string | null; readonly primary: string | null; readonly runoff: string | null;
  readonly filingDeadline: string | null; readonly filingNote: string | null;
  readonly official: string | null; readonly sources: readonly string[]; readonly confidence: Checked["confidence"]; readonly checkedOn: string | null;
  readonly candidates: readonly RaceCandidate[]; readonly endorsed: readonly Endorsement[]; readonly successor: Successor | null;
  /** The district's 2024 result for president; null with the reason. */
  readonly president: SeatFacts["president"]; readonly presidentReason: string | null;
  /** The seat's own record; null when Left Field has none, as when nobody holds the seat now. */
  readonly seat: SeatFacts | null;
}

export const SPECIALS_READ = specials.read;
export const SPECIALS_PAGES: readonly Readonly<{ title: string; url: string }>[] = specials.pages;
const CHECKED: Readonly<Record<string, Checked>> = byHand as Record<string, Checked>;
const OFFICES = { congress: "U.S. House", senate: "U.S. Senate", governor: "Governor", upper: "Senate", lower: "House", council: "Council" } as const;
export const LOWER_NAMES: Readonly<Record<string, string>> = { CA: "Assembly", NV: "Assembly", NJ: "Assembly", NY: "Assembly", WI: "Assembly" };
const officeOf = ({ state, chamber, district }: RacePlace): string => chamber === "congress" ? `${state}-${district}, ${OFFICES.congress}` : chamber === "senate" ? `${US_STATE_NAMES[state]}, ${OFFICES.senate}` : chamber === "council" ? `DC Council, ${/^\d/.test(district) ? `Ward ${district}` : district}` : `${US_STATE_NAMES[state]} ${chamber === "lower" ? LOWER_NAMES[state] ?? OFFICES.lower : OFFICES[chamber]} ${district}`;
export const raceId = ({ state, chamber, district }: RacePlace): string => `${state}-${chamber}-${district}`.toLowerCase();

/** One listed race with what was checked by hand laid over it. */
export function readRace(row: ListedRace, checked: Checked | undefined = CHECKED[raceId(row)]): SpecialElection {
  const added = checked?.candidates ?? [], out = checked?.out ?? [];
  // Someone else may sit in the seat for now, so a district with several seats is matched only by name.
  const near = seatsAt(row), seat = seatAt(row) ?? (near.length === 1 ? near[0]! : null);
  const district = seat ?? (row.chamber === "upper" || row.chamber === "lower" ? districtPresident(row.state, row.chamber, row.district) : null);
  const moved = checked?.date && row.date && row.date !== checked.date ? `Wikipedia’s list now gives ${fmtDay(row.date)} instead.` : "";
  return {
    id: raceId(row), stateCode: row.state, stateName: US_STATE_NAMES[row.state]!, office: officeOf(row),
    holder: row.holder, party: row.party, why: checked?.why ?? row.why.replace(/^(?:Incumbent|Representative-elect|Senator-elect) (\w)/, (_, letter: string) => letter.toUpperCase()).replace(/ TBD,?/, " on a day not yet set"), source: checked?.source ?? (row.source && { ...row.source, publisher: row.source.publisher.replace(/^www\./, "") }), note: checked?.open ? null : row.note ?? null,
    date: checked?.date ?? row.date, dateNote: [checked?.dateNote, moved].filter(Boolean).join(" ") || null, primary: checked?.primary ?? null, runoff: checked?.runoff ?? null,
    filingDeadline: checked?.filingDeadline ?? null, filingNote: checked?.filingNote ?? null,
    official: checked?.official ?? null, sources: checked?.sources ?? [], confidence: checked?.confidence ?? "none", checkedOn: checked?.on ?? null,
    candidates: [...row.candidates.filter(({ name }) => !out.includes(name) && !added.some((one) => one.name === name)), ...added], endorsed: checked?.endorsed ?? [], successor: checked?.successor ?? null,
    president: district?.president ?? null, presidentReason: district ? district.presidentReason : "Left Field has no presidential figure for this district.", seat,
  };
}
let all: readonly SpecialElection[] | undefined;
const everyRace = (): readonly SpecialElection[] => (all ??= [...(specials.races as readonly ListedRace[]), ...Object.values(CHECKED).flatMap(({ listed }) => listed ?? [])].filter((row) => !row.settled || CHECKED[raceId(row)]?.open).map((row) => readRace(row)));

/** True once nobody new can file. A race whose deadline is not set is still open. */
export const filingShut = (race: Pick<SpecialElection, "filingDeadline">, now: Date): boolean => race.filingDeadline !== null && daysUntil(race.filingDeadline, now) < 0;
/** The next day that matters: the deadline to file, then the primary, then the election. */
export const nextDay = (race: SpecialElection, now: Date): string | null => [race.filingDeadline, race.primary, race.date, race.runoff].filter((day): day is string => day !== null && daysUntil(day, now) >= 0).sort()[0] ?? null;
/** South Carolina's runoffs settle a primary, before the election; Mississippi's come after it. */
export const runoffName = ({ date, runoff }: Pick<SpecialElection, "date" | "runoff">): string => date && runoff && runoff < date ? "Primary runoff" : "Runoff";
/** Races still to be decided, the next day that matters first; those with no date yet come last. */
const undecided = ({ date, runoff }: SpecialElection, now: Date): boolean => date === null || daysUntil(runoff && runoff > date ? runoff : date, now) >= 0;
export const specialElections = (now = new Date()): readonly SpecialElection[] => everyRace().filter((race) => undecided(race, now))
  .sort((left, right) => (nextDay(left, now) ?? "9999").localeCompare(nextDay(right, now) ?? "9999") || (left.date ?? "9999").localeCompare(right.date ?? "9999") || left.office.localeCompare(right.office, "en", { numeric: true }));
let bySeat: ReadonlyMap<string, SpecialElection> | undefined;
export function specialFor(seatId: string, now = new Date()): SpecialElection | null {
  const race = (bySeat ??= new Map(everyRace().flatMap((one) => one.seat ? [[one.seat.id, one] as const] : []))).get(seatId);
  return race && undecided(race, now) ? race : null;
}

/** "Special election in 2027, regular election in 2030." The date and the filing day are under "What comes next". */
export function electionWords(seat: Pick<SeatFacts, "id" | "nextElection">, now = new Date()): string {
  const special = specialFor(seat.id, now), regular = seat.nextElection;
  if (!special) return regular === null ? "The next election is not recorded." : `Next election ${regular}.`;
  return `Special election ${special.date ? `in ${special.date.slice(0, 4)}` : "due"}${regular === null ? "" : `, regular election in ${regular}`}.`;
}

export const CONFIDENCE_WORDS = { official: "On an official page", news: "From news reports or a general calendar", none: "Not set" } as const;
export const candidateText = ({ name, party }: RaceCandidate): string => `${name} (${party ?? "party not given"})`;

export function specialsCsv(races: readonly SpecialElection[]): string {
  const header = ["race", "state", "election_date", "date_note", "file_by", "filing_note", "primary_date", "runoff_date", "date_from", "last_holder", "last_holder_party", "why_empty", "candidates", "harris_margin_2024", "seat_id", "official_page", "news_report"];
  const lines = races.map((race) => [race.office, race.stateCode, race.date ?? "", race.dateNote ?? "", race.filingDeadline ?? "", race.filingNote ?? "", race.primary ?? "", race.runoff ?? "", CONFIDENCE_WORDS[race.confidence], race.holder, race.party, race.why, race.candidates.map(candidateText).join("; "), race.president?.margin.toFixed(1) ?? "", race.seat?.id ?? "", race.official ?? "", race.source?.url ?? ""]);
  return toCsv([header, ...lines]);
}

/** Each race's last day to file, primary, election and runoff as all-day events. */
export function specialsCalendar(races: readonly SpecialElection[], page: string): string {
  return calendarFile("Left Field special elections", SPECIALS_READ, races.flatMap((race): CalendarEvent[] => {
    const event = (kind: string, date: string | null, title: string, note: string | null): CalendarEvent[] => date ? [{ uid: `special-${race.id}-${date.slice(0, 4)}-${kind}`, date, summary: `${race.office}: ${title}`, description: [note, `Checked ${fmtDay(race.checkedOn ?? SPECIALS_READ)}. Confirm with the state before you rely on it.`].filter(Boolean).join(" "), url: `${page}#${race.id}` }] : [];
    return [...event("deadline", race.filingDeadline, "last day to file", race.filingNote), ...event("primary", race.primary, "special primary", null), ...event("election", race.date, "special election", race.dateNote), ...event("runoff", race.runoff, runoffName(race).toLowerCase(), null)];
  }));
}
