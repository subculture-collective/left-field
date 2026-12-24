import { gunzipSync } from "node:zlib";

import { byDistrict, type DividedPrecinct } from "./divided-precincts";
import { readRetainedSource, type SourceLock } from "./intake/source-lock";
import { sideTotal, type SideVotes } from "./precinct-vote-allocation";

/**
 * Louisiana's 2024 presidential vote by legislative district.
 *
 * The state counts early votes, 48% of all in 2024, for whole parishes, so no
 * precinct file can give a district's vote. But it does publish how many
 * people of each precinct voted. That gives how many early votes belong to
 * each precinct, and the parish's count gives how many went to each candidate.
 * `spreadEarlyVotes` finds the split of each precinct's early votes that fits
 * both and is otherwise as close as it can be to how the precinct voted on
 * election day.
 *
 * A precinct shared by two districts is divided by where its registered voters
 * live. `scripts/build-louisiana-precinct-votes.py` makes the table.
 */
export const LOUISIANA_PRECINCT_VOTES = {
  id: "la-2024-general-precinct-votes-and-turnout",
  path: "data/source/rapid/district-presidential-2024/la/2024-11-05-precinct-votes-and-turnout.tsv.gz",
} as const;
const SIDES = ["democratic", "republican", "other"] as const;

export interface SharedPrecinct {
  readonly name: string;
  readonly voted: number;
  readonly electionDay: SideVotes;
  /** Registered voters by district. */
  readonly lower: ReadonlyMap<string, number>;
  readonly upper: ReadonlyMap<string, number>;
}
export interface Parish { readonly fips: string; readonly early: SideVotes; readonly precincts: readonly SharedPrecinct[] }

const sides = (cells: readonly string[]): SideVotes => ({ democratic: Number(cells[0]), republican: Number(cells[1]), other: Number(cells[2]) });

export function parseParishes(text: string): Parish[] {
  const parishes = new Map<string, { fips: string; early: SideVotes; precincts: SharedPrecinct[] }>();
  for (const line of text.trimEnd().split("\n").slice(1)) {
    const [fips, name, voted, democratic, republican, other, lower, upper] = line.split("\t"), votes = sides([democratic!, republican!, other!]);
    if (!name) parishes.set(fips!, { fips: fips!, early: votes, precincts: [] });
    else parishes.get(fips!)!.precincts.push({ name, voted: Number(voted), electionDay: votes, lower: byDistrict(lower!), upper: byDistrict(upper!) });
  }
  return [...parishes.values()];
}

/** Each precinct's part of the parish's early votes, in the order of `precincts`. */
export function spreadEarlyVotes({ early, precincts }: Pick<Parish, "early"> & { readonly precincts: readonly Pick<SharedPrecinct, "voted" | "electionDay">[] }): SideVotes[] {
  const total = sideTotal(early), voted = precincts.reduce((sum, precinct) => sum + precinct.voted, 0), onTheDay = precincts.reduce((sum, precinct) => sum + sideTotal(precinct.electionDay), 0);
  // About 1 voter in 140 leaves the president blank.
  const answered = (total + onTheDay) / voted, sizes = precincts.map((precinct) => Math.max(precinct.voted * answered - sideTotal(precinct.electionDay), 1e-6)), scale = total / sizes.reduce((sum, size) => sum + size, 0);
  // Half a vote for everyone keeps a candidate nobody chose on the day possible.
  const parts = precincts.map(({ electionDay }) => ({ democratic: electionDay.democratic + 0.5, republican: electionDay.republican + 0.5, other: electionDay.other + 0.5 }));
  for (let round = 0; round < 500; round++) {
    let furthest = 0;
    parts.forEach((part, index) => { const factor = (sizes[index]! * scale) / sideTotal(part); for (const side of SIDES) part[side] *= factor; });
    for (const side of SIDES) {
      if (early[side] === 0) { for (const part of parts) part[side] = 0; continue; }
      const factor = early[side] / parts.reduce((sum, part) => sum + part[side], 0);
      furthest = Math.max(furthest, Math.abs(factor - 1));
      for (const part of parts) part[side] *= factor;
    }
    if (furthest < 1e-7) break;
  }
  return parts;
}

/** Every precinct with the early votes that belong to it. */
export const withEarlyVotes = (parishes: readonly Parish[]): DividedPrecinct[] => parishes.flatMap((parish) => {
  const early = spreadEarlyVotes(parish);
  return parish.precincts.map(({ name, electionDay, lower, upper }, index) => {
    const add = (side: (typeof SIDES)[number]): number => electionDay[side] + early[index]![side];
    return { county: parish.fips, name, votes: { democratic: add("democratic"), republican: add("republican"), other: add("other") }, lower, upper };
  });
});

export const readLouisianaParishes = (lock: SourceLock, root = process.cwd()): Parish[] => parseParishes(gunzipSync(readRetainedSource(lock, LOUISIANA_PRECINCT_VOTES.id, root).bytes).toString("utf8"));
