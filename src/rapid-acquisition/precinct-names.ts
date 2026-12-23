import { gunzipSync } from "node:zlib";

import { readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";

/**
 * Names for precincts the returns give only as a number.
 *
 * Minnesota's come from the state's own precinct table, by number. For
 * Pennsylvania the county reports name each precinct and OpenElections has
 * typed them up; a name is taken only when exactly one precinct in the county
 * has the same votes for Harris and for Trump in both files.
 */
export const PRECINCT_NAMES = { manifestId: "precinct-names-2024-upstream-manifest", rowsId: "precinct-names-2024", directory: "data/source/precinct-names-2024" } as const;
export const PRECINCT_NAMES_HEADER = "COUNTY|PRECINCT|NAME";
export interface PrecinctName { readonly county: string; readonly precinct: string; readonly name: string }

const fail = (code: string): never => { throw new Error(`PRECINCT_NAMES_${code}`); };
export const precinctNameKey = (county: string, precinct: string): string => `${county}|${precinct}`;
export function precinctNamesText(rows: readonly PrecinctName[]): string {
  const lines = [...rows].sort((left, right) => left.county.localeCompare(right.county) || left.precinct.localeCompare(right.precinct, "en", { numeric: true })).map(({ county, precinct, name }) => [county, precinct, name].map((cell) => cell.replace(/[|\s]+/g, " ").trim()).join("|"));
  if (new Set(lines.map((line) => line.split("|").slice(0, 2).join("|"))).size !== lines.length) fail("DUPLICATE");
  return `${[PRECINCT_NAMES_HEADER, ...lines].join("\n")}\n`;
}
export function parsePrecinctNames(text: string): ReadonlyMap<string, string> {
  const [header, ...lines] = text.trimEnd().split("\n");
  if (header !== PRECINCT_NAMES_HEADER) fail("HEADER");
  return new Map(lines.map((line) => { const [county, precinct, name, ...more] = line.split("|"); if (!/^\d{5}$/.test(county!) || !precinct || !name || more.length > 0) fail(`ROW:${line}`); return [precinctNameKey(county!, precinct!), name!]; }));
}

/** Pairs two counts of the same precincts by their votes, leaving out any count that is not one precinct's alone in either. */
export function matchByVotes(ours: readonly Readonly<{ county: string; precinct: string; harris: number; trump: number }>[], theirs: readonly Readonly<{ county: string; name: string; harris: number; trump: number }>[]): PrecinctName[] {
  const key = (row: Readonly<{ county: string; harris: number; trump: number }>): string => `${row.county}|${row.harris}|${row.trump}`;
  const group = <Row extends Readonly<{ county: string; harris: number; trump: number }>>(rows: readonly Row[]): Map<string, Row[]> => { const out = new Map<string, Row[]>(); for (const row of rows) out.set(key(row), [...(out.get(key(row)) ?? []), row]); return out; };
  const named = group(theirs);
  return [...group(ours)].flatMap(([votes, rows]) => { const same = named.get(votes); return rows.length === 1 && same?.length === 1 && rows[0]!.harris + rows[0]!.trump > 0 ? [{ county: rows[0]!.county, precinct: rows[0]!.precinct, name: same[0]!.name }] : []; });
}

export const readPrecinctNames = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): ReadonlyMap<string, string> => parsePrecinctNames(gunzipSync(readRetainedSource(lock, PRECINCT_NAMES.rowsId, root).bytes).toString("utf8"));
