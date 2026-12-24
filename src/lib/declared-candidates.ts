import file from "@/rapid-acquisition/candidates-2027.json";

import type { SeatFacts } from "./seat-facts";

/**
 * Who has said they are running for a seat on a 2027 ballot, before the state prints its list of candidates. Read from
 * Wikipedia's page on each state's election and the news by scripts/build-2027-candidates.py. Nothing here says a name
 * will be on the ballot, and a name that is missing may only be missing from the page.
 */
type Office = "governor" | "upper" | "lower";
export type Step = "running" | "registered" | "expected" | "considering";
export interface Declared {
  readonly state: string;
  readonly office: Office;
  readonly district: string;
  readonly name: string;
  /** "Undecided" for somebody weighing more than one party. */
  readonly party: "Democratic" | "Republican" | "Independent" | "Undecided";
  readonly step: Step;
  readonly holder: boolean;
  readonly who: string;
  readonly source: Readonly<{ publisher: string; title: string; date: string; url: string }>;
}
export interface DeclaredPage { readonly state: string; readonly office: Office; readonly title: string; readonly at: string; readonly url: string }
export interface SeatDeclared {
  /** The page that lists the candidates for every seat of this office; null where only the news was read. */
  readonly page: DeclaredPage | null;
  readonly others: readonly Declared[];
  /** What the holder has said about running again. */
  readonly holder: Declared | null;
}

export const DECLARED_YEAR = 2027;
export const DECLARED_READ = file.read;
export const STEP_WORDS: Readonly<Record<Step, string>> = { running: "running", registered: "registered a committee", expected: "expected to run", considering: "considering it" };
const STEPS = Object.keys(STEP_WORDS) as readonly Step[];
const PARTIES: readonly Declared["party"][] = ["Democratic", "Independent", "Undecided", "Republican"];
const OFFICES: Readonly<Partial<Record<SeatFacts["chamber"], Office>>> = { governor: "governor", state_senate: "upper", state_house: "lower" };

const rows = file.candidates as readonly Declared[], pages = file.pages as readonly DeclaredPage[];
const byPlace = new Map<string, Declared[]>();
for (const row of rows) { const key = `${row.state} ${row.office} ${row.district}`; byPlace.set(key, [...(byPlace.get(key) ?? []), row]); }
const inOrder = (left: Declared, right: Declared): number => PARTIES.indexOf(left.party) - PARTIES.indexOf(right.party) || STEPS.indexOf(left.step) - STEPS.indexOf(right.step) || left.name.localeCompare(right.name);

const surname = (name: string): string => name.replace(/,? (Jr\.?|Sr\.?|II|III|IV)$/, "").split(" ").at(-1)!.toLowerCase();
/** "19" for `seat_state_nj_lower_19_2`; the two Assembly members of a New Jersey district share their challengers. */
const districtOf = (id: string): string => /_(?:upper|lower)_(.+)_\d+$/.exec(id)?.[1] ?? "";

/** Null for a seat that is not on a 2027 ballot, or whose candidates nobody has listed yet. */
export function declaredFor(seat: Pick<SeatFacts, "id" | "stateCode" | "chamber" | "nextElection" | "holder">): SeatDeclared | null {
  const office = OFFICES[seat.chamber];
  if (!office || seat.nextElection !== DECLARED_YEAR) return null;
  const found = byPlace.get(`${seat.stateCode} ${office} ${office === "governor" ? "" : districtOf(seat.id)}`) ?? [], page = pages.find((one) => one.state === seat.stateCode && one.office === office) ?? null;
  if (!page && found.length === 0) return null;
  return { page, others: found.filter(({ holder }) => !holder).sort(inOrder), holder: found.find((row) => row.holder && surname(row.name) === surname(seat.holder)) ?? null };
}

/** "Democratic, running". */
export const declaredSaid = ({ party, step }: Declared): string => `${party === "Undecided" ? "" : `${party}, `}${STEP_WORDS[step]}`;
export const declaredWords = (row: Declared): string => `${row.name} (${declaredSaid(row)})`;

export interface DeclaredSeat<T> { readonly seat: T; readonly others: readonly Declared[]; readonly page: DeclaredPage | null }
/** The seats somebody besides the holder is after. A New Jersey district's two Assembly seats are one race, so one line. */
export function declaredSeats<T extends Parameters<typeof declaredFor>[0] & Pick<SeatFacts, "label">>(seats: readonly T[]): readonly DeclaredSeat<T>[] {
  const seen = new Set<string>();
  return seats.flatMap((seat) => { const declared = declaredFor(seat); if (!declared || declared.others.length === 0 || seen.has(seat.label)) return []; seen.add(seat.label); return [{ seat, others: declared.others, page: declared.page }]; }).sort(({ seat: left }, { seat: right }) => Number(right.chamber === "governor") - Number(left.chamber === "governor") || left.label.localeCompare(right.label, "en-US", { numeric: true }));
}
