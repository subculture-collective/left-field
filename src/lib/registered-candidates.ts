import { readFecCandidateMaster, type FecCandidateMasterRow } from "@/rapid-acquisition/fec-candidate-master";
import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { readRefreshInputs } from "@/rapid-acquisition/refresh-inputs";

import { displayName } from "./national-map";
import type { SeatFacts } from "./seat-facts";

/**
 * People who have registered with the Federal Election Commission for a seat's
 * next election. The weekly refresh brings a new file, so this is the first
 * public sign of who may run for Congress. States keep their own lists for
 * state offices, and those are not retained.
 *
 * Registering is free and open to anyone. `active` marks the people the
 * Commission counts as candidates: they have raised or spent more than $5,000.
 * Someone registered in more than two states for one year is left out, since
 * nobody can run for Congress in three states at once.
 */
export interface RegisteredCandidate { readonly name: string; readonly party: string; readonly active: boolean; readonly standing: "holder" | "former_holder" | null }
export interface Registered { readonly year: number; readonly asOf: string; readonly candidates: readonly RegisteredCandidate[] }

const PARTIES: Readonly<Record<string, string>> = { DEM: "Democratic", REP: "Republican", DFL: "Democratic", LIB: "Libertarian", GRE: "Green", IND: "independent", CON: "Constitution", W: "write-in", NPA: "no party", NNE: "no party", NON: "no party", UN: "no party" };
const ORDER = ["Democratic", "Republican"];
const place = (party: string): number => { const at = ORDER.indexOf(party); return at === -1 ? ORDER.length : at; };
const letters = (value: string): string => value.normalize("NFD").replace(/[^\p{L} ]/gu, "").toLowerCase();
const lastName = (fecName: string): string => letters(fecName.split(",")[0]!).trim();
const holds = (row: FecCandidateMasterRow, holder: string): boolean => ` ${letters(holder)} `.includes(` ${lastName(row.candidateName)} `);

const districtOf = (label: string): string => /(\d+)$/.exec(label)?.[1] ?? "0";
/** Whether a filed race is this seat. The file gives a senator's state but not the class; no state elects both senators in one regular year. */
const isFor = (row: FecCandidateMasterRow, seat: Pick<SeatFacts, "chamber" | "stateCode" | "label">): boolean => row.officeState === seat.stateCode && (seat.chamber === "senate" ? row.office === "S" : row.office === "H" && Number(row.officeDistrict) === Number(districtOf(seat.label)));

const given = (row: FecCandidateMasterRow): string => letters(row.candidateName.split(",")[1] ?? "").trim().split(" ")[0]!;
const personOf = (row: FecCandidateMasterRow): string => `${lastName(row.candidateName)}|${given(row)}`;
const MOST_STATES = 2;
/** The people registered in too many states for one year, as "last|given|year". */
export function registeredEverywhere(rows: readonly FecCandidateMasterRow[]): ReadonlySet<string> {
  const states = new Map<string, Set<string>>();
  for (const row of rows) { const key = `${personOf(row)}|${row.electionYear}`; states.set(key, (states.get(key) ?? new Set()).add(row.officeState)); }
  return new Set([...states].filter(([, where]) => where.size > MOST_STATES).map(([key]) => key));
}

export interface RegistrationFile { readonly asOf: string; readonly rows: readonly FecCandidateMasterRow[] }
const FILE_ID = /^fec-candidate-master-\d{4}-(\d{4})(\d{2})(\d{2})$/;
const files = new Map<string, RegistrationFile>();
/**
 * The retained files from a day on, the oldest first, starting with the last
 * one read by that day so the next can be held against it. The Commission keeps one file per
 * two-year cycle, and people who register after New Year are only in the next
 * cycle's, so files retained on one day are read together.
 */
export function registrationFiles(from = ""): readonly RegistrationFile[] {
  const lock = readSourceLock(), days = new Map<string, string[]>(), last = readRefreshInputs(process.cwd(), lock).snapshotDate;
  for (const { id } of lock.entries) { const day = FILE_ID.exec(id)?.slice(1).join("-"); if (day && day <= last) days.set(day, [...(days.get(day) ?? []), id]); }
  const ordered = [...days].sort(([left], [right]) => left.localeCompare(right)), start = ordered.filter(([day]) => day <= from).length - 1;
  return ordered.slice(Math.max(start, 0)).map(([asOf, ids]) => {
    const known = files.get(asOf);
    if (known) return known;
    const rows = ids.flatMap((id) => readFecCandidateMaster(lock, id)).filter((row) => row.office === "H" || row.office === "S"), everywhere = registeredEverywhere(rows);
    const file = { asOf, rows: rows.filter((row) => !everywhere.has(`${personOf(row)}|${row.electionYear}`)) };
    files.set(asOf, file);
    return file;
  });
}
let newest: RegistrationFile | undefined;
const current = (): RegistrationFile => (newest ??= registrationFiles(readRefreshInputs().snapshotDate).at(-1) ?? { asOf: readRefreshInputs().snapshotDate, rows: [] });

/** The people registered for the seat, by a key that stays the same when one of them registers again. */
function peopleFor(seat: RegisteredSeat, source: RegistrationFile): ReadonlyMap<string, RegisteredCandidate> {
  const people = new Map<string, RegisteredCandidate>();
  for (const row of source.rows) {
    if (row.electionYear !== seat.nextElection || !isFor(row, seat)) continue;
    const party = PARTIES[row.party] ?? "other party", active = row.status === "C" || row.status === "F";
    const standing = holds(row, seat.holder) ? "holder" as const : row.incumbentChallengerStatus === "I" ? "former_holder" as const : null;
    // One person can register twice, sometimes with a middle name the second time.
    const key = `${personOf(row)}|${party}`, seen = people.get(key);
    people.set(key, { name: seen?.name ?? displayName(row.candidateName), party, active: active || (seen?.active ?? false), standing: standing ?? seen?.standing ?? null });
  }
  return people;
}
type RegisteredSeat = Pick<SeatFacts, "chamber" | "stateCode" | "label" | "nextElection" | "holder">;
/** Null for a state office, or for a seat whose next election is not recorded. */
export function registeredFor(seat: RegisteredSeat, source: RegistrationFile = current()): Registered | null {
  if ((seat.chamber !== "house" && seat.chamber !== "senate") || seat.nextElection === null) return null;
  const candidates = [...peopleFor(seat, source).values()].sort((left, right) => Number(right.active) - Number(left.active) || Number(right.standing === "holder") - Number(left.standing === "holder") || place(left.party) - place(right.party) || left.name.localeCompare(right.name));
  return { year: seat.nextElection, asOf: source.asOf, candidates };
}

export interface RegistrationChange { readonly asOf: string; /** Not in the file before. */ readonly registered: readonly RegisteredCandidate[]; /** Registered before, and now past $5,000. */ readonly passed: readonly RegisteredCandidate[] }
/** Who is new for the seat in each file, against the file before it. */
export function registrationChanges(seat: RegisteredSeat, sources: readonly RegistrationFile[]): readonly RegistrationChange[] {
  if (registeredFor(seat, { asOf: "", rows: [] }) === null) return [];
  const person = (key: string): string => key.split("|").slice(0, 2).join("|"), read = sources.map((source) => ({ asOf: source.asOf, people: [...peopleFor(seat, source)] }));
  return read.slice(1).flatMap(({ asOf, people }, index): RegistrationChange[] => {
    const before = new Map(read[index]!.people.map(([key, one]) => [person(key), one])), registered = people.filter(([key]) => !before.has(person(key))).map(([, one]) => one), passed = people.filter(([key, one]) => one.active && before.get(person(key))?.active === false).map(([, one]) => one);
    return registered.length + passed.length > 0 ? [{ asOf, registered, passed }] : [];
  });
}
