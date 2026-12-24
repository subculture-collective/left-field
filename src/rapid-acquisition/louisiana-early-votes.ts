import { gunzipSync } from "node:zlib";

import { precinctsText, type PrecinctRecord, type PrecinctShare } from "./district-precincts";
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
const districts = (cell: string): Map<string, number> => new Map(cell.split(",").filter(Boolean).map((part) => { const [district, voters] = part.split(":"); return [district!, Number(voters)]; }));

export function parseParishes(text: string): Parish[] {
  const parishes = new Map<string, { fips: string; early: SideVotes; precincts: SharedPrecinct[] }>();
  for (const line of text.trimEnd().split("\n").slice(1)) {
    const [fips, name, voted, democratic, republican, other, lower, upper] = line.split("\t"), votes = sides([democratic!, republican!, other!]);
    if (!name) parishes.set(fips!, { fips: fips!, early: votes, precincts: [] });
    else parishes.get(fips!)!.precincts.push({ name, voted: Number(voted), electionDay: votes, lower: districts(lower!), upper: districts(upper!) });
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

export interface SpreadDistrict { readonly votes: SideVotes; /** Of the district's votes, those from precincts it shares, each by the part that is not the district's. */ readonly mixedVotes: number; readonly earlyVotes: number }

export function districtVotes(parishes: readonly Parish[], chamber: "lower" | "upper"): Map<string, SpreadDistrict> {
  const out = new Map<string, { votes: SideVotes; mixedVotes: number; earlyVotes: number }>();
  for (const parish of parishes) {
    const early = spreadEarlyVotes(parish);
    parish.precincts.forEach((precinct, index) => {
      const registered = [...precinct[chamber].values()].reduce((sum, voters) => sum + voters, 0);
      for (const [district, voters] of precinct[chamber]) {
        const share = voters / registered, sum = out.get(district) ?? { votes: { democratic: 0, republican: 0, other: 0 }, mixedVotes: 0, earlyVotes: 0 };
        for (const side of SIDES) sum.votes[side] += share * (precinct.electionDay[side] + early[index]![side]);
        sum.mixedVotes += share * (1 - share) * (sideTotal(precinct.electionDay) + sideTotal(early[index]!));
        sum.earlyVotes += share * sideTotal(early[index]!);
        out.set(district, sum);
      }
    });
  }
  return out;
}

/** The same sums taken apart, in the form of every other state's precinct list. */
export function louisianaPrecinctsText(parishes: readonly Parish[]): string {
  return precinctsText(parishes.flatMap((parish) => {
    const early = spreadEarlyVotes(parish);
    return parish.precincts.map((precinct, index): PrecinctRecord => {
      const times = (share: number): SideVotes => { const part = (side: (typeof SIDES)[number]): number => share * (precinct.electionDay[side] + early[index]![side]); return { democratic: part("democratic"), republican: part("republican"), other: part("other") }; };
      const shares = (voters: ReadonlyMap<string, number>): PrecinctShare[] => {
        const registered = [...voters.values()].reduce((sum, count) => sum + count, 0);
        return [...voters].map(([district, count]) => ({ district, president: count === registered ? null : times(count / registered), race: null })).filter(({ president }) => president === null || sideTotal(president) >= 0.5);
      };
      return { county: parish.fips, place: "", precinct: precinct.name, central: false, president: times(1), shares: { lower: shares(precinct.lower), upper: shares(precinct.upper), house: [] } };
    });
  }));
}

export const readLouisianaParishes = (lock: SourceLock, root = process.cwd()): Parish[] => parseParishes(gunzipSync(readRetainedSource(lock, LOUISIANA_PRECINCT_VOTES.id, root).bytes).toString("utf8"));
