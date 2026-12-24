import { gunzipSync } from "node:zlib";

import { LINES_MOVED } from "./district-line-changes";
import { byDistrict, type DividedPrecinct } from "./divided-precincts";
import { readRetainedSource, type SourceLock } from "./intake/source-lock";
import file from "./mississippi-2027-districts.json";
import type { StateChamber } from "./state-legislative-roster";

/**
 * Mississippi's 2024 presidential vote by precinct, with the legislative
 * districts the Legislature adopted on December 11, 2026 for the 2027
 * elections.
 *
 * `scripts/build-mississippi-2027-lines.py` finds the new district of every
 * Census block from the state's maps, and counts how many adults each precinct
 * has in each district. A precinct that two districts share is divided by
 * those. A tenth of the vote is in precincts renamed since the 2020 Census;
 * they are placed in their county by the districts they voted in in 2023.
 */
export const MISSISSIPPI_2027_PRECINCTS = {
  id: "ms-2024-general-precinct-votes-2027-districts",
  path: "data/source/rapid/district-presidential-2024/ms/2024-11-05-precinct-votes-by-2027-district.tsv.gz",
} as const;

export interface MississippiPrecinct extends DividedPrecinct { readonly placedBy: "name" | "2023" | "county" }

export const parseMississippiPrecincts = (text: string): MississippiPrecinct[] => text.trimEnd().split("\n").slice(1).map((line) => {
  const [county, name, placedBy, harris, trump, other, lower, upper] = line.split("\t");
  return { county: county!, name: name!, placedBy: placedBy as MississippiPrecinct["placedBy"], votes: { democratic: Number(harris), republican: Number(trump), other: Number(other) }, lower: byDistrict(lower!), upper: byDistrict(upper!) };
});

export const readMississippiPrecincts = (lock: SourceLock, root = process.cwd()): MississippiPrecinct[] => parseMississippiPrecincts(gunzipSync(readRetainedSource(lock, MISSISSIPPI_2027_PRECINCTS.id, root).bytes).toString("utf8"));

/** A legislative district that votes next on other lines than those its member was elected on. */
export interface NewLines {
  readonly adopted: string;
  readonly people: number;
  /** The larger of two shares: its people who were in another district before, and the people it had before who are now in another one. */
  readonly moved: number;
  /** False where the district is the same but for a few houses. */
  readonly changed: boolean;
  /** Harris's lead in 2024 in the district of this number as it was. */
  readonly formerMargin: number;
  readonly formerHarrisVotes: number;
  /** Where its people were in November 2026, most first. */
  readonly from: readonly Readonly<{ district: string; people: number }>[];
  /** The Legislature's page on the resolution, and the state's maps. */
  readonly page: string;
  readonly maps: string;
}
const DISTRICTS: Readonly<Record<string, Readonly<Record<string, Readonly<{ formerPeople: number; formerMargin: number; formerHarris: number; from: Readonly<Record<string, number>> }>>>>> = { lower: file.lower, upper: file.upper };
/** Every district of the new maps, as chamber and number. */
export const NEW_DISTRICTS: readonly Readonly<{ chamber: StateChamber; district: string }>[] = (["lower", "upper"] as const).flatMap((chamber) => Object.keys(DISTRICTS[chamber]!).map((district) => ({ chamber, district })));
export function newLinesFor(stateCode: string, chamber: StateChamber, district: string): NewLines | null {
  const found = stateCode === "MS" ? DISTRICTS[chamber]?.[district] : undefined;
  if (!found) return null;
  const from = Object.entries(found.from).map(([own, people]) => ({ district: own, people })).sort((left, right) => right.people - left.people), people = from.reduce((sum, part) => sum + part.people, 0), kept = found.from[district] ?? 0, moved = Math.round(1000 * (1 - Math.min(kept / people, kept / found.formerPeople))) / 1000;
  return { adopted: file.adopted, people, moved, changed: moved > LINES_MOVED, formerMargin: found.formerMargin, formerHarrisVotes: found.formerHarris, from, page: chamber === "lower" ? file.sources.lower : file.sources.upper, maps: chamber === "lower" ? file.sources.lowerMaps : file.sources.upperMaps };
}
