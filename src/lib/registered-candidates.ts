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

type Source = { readonly asOf: string; readonly rows: readonly FecCandidateMasterRow[] };
let cache: Source | undefined;
function current(): Source {
  if (cache) return cache;
  const lock = readSourceLock(), inputs = readRefreshInputs(process.cwd(), lock);
  const rows = (inputs.fecCandidateMasterId ? readFecCandidateMaster(lock, inputs.fecCandidateMasterId) : []).filter((row) => row.office === "H" || row.office === "S"), everywhere = registeredEverywhere(rows);
  return (cache = { asOf: inputs.snapshotDate, rows: rows.filter((row) => !everywhere.has(`${personOf(row)}|${row.electionYear}`)) });
}

/** Null for a state office, or for a seat whose next election is not recorded. */
export function registeredFor(seat: Pick<SeatFacts, "chamber" | "stateCode" | "label" | "nextElection" | "holder">, source: Source = current()): Registered | null {
  if ((seat.chamber !== "house" && seat.chamber !== "senate") || seat.nextElection === null) return null;
  const people = new Map<string, RegisteredCandidate>();
  for (const row of source.rows) {
    if (row.electionYear !== seat.nextElection || !isFor(row, seat)) continue;
    const party = PARTIES[row.party] ?? "other party", active = row.status === "C" || row.status === "F";
    const standing = holds(row, seat.holder) ? "holder" as const : row.incumbentChallengerStatus === "I" ? "former_holder" as const : null;
    // One person can register twice, sometimes with a middle name the second time.
    const key = `${personOf(row)}|${party}`, seen = people.get(key);
    people.set(key, { name: seen?.name ?? displayName(row.candidateName), party, active: active || (seen?.active ?? false), standing: standing ?? seen?.standing ?? null });
  }
  const candidates = [...people.values()].sort((left, right) => Number(right.active) - Number(left.active) || Number(right.standing === "holder") - Number(left.standing === "holder") || place(left.party) - place(right.party) || left.name.localeCompare(right.name));
  return { year: seat.nextElection, asOf: source.asOf, candidates };
}
