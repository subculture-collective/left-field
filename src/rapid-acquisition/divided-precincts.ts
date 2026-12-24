import { precinctsText, type PrecinctShare } from "./district-precincts";
import { sideTotal, type SideVotes } from "./precinct-vote-allocation";

/** A precinct with its whole vote, and how many voters or adults it has in each legislative district. */
export interface DividedPrecinct { readonly county: string; readonly name: string; readonly votes: SideVotes; readonly lower: ReadonlyMap<string, number>; readonly upper: ReadonlyMap<string, number> }
export interface DistrictSum { readonly votes: SideVotes; /** Of the district's votes, those from precincts it shares, each by the part that is not the district's. */ readonly mixedVotes: number }

const SIDES = ["democratic", "republican", "other"] as const;
export const times = (votes: SideVotes, share: number): SideVotes => ({ democratic: share * votes.democratic, republican: share * votes.republican, other: share * votes.other });
/** "41:300,42:100" as numbers by district. */
export const byDistrict = (cell: string): Map<string, number> => new Map(cell.split(",").filter(Boolean).map((part) => { const [district, count] = part.split(":"); return [district!, Number(count)]; }));
const sharesOf = (counts: ReadonlyMap<string, number>): [string, number][] => { const all = [...counts.values()].reduce((sum, count) => sum + count, 0); return [...counts].map(([district, count]) => [district, count / all]); };

export function sumByDistrict(precincts: readonly DividedPrecinct[], chamber: "lower" | "upper"): Map<string, DistrictSum> {
  const out = new Map<string, { votes: SideVotes; mixedVotes: number }>();
  for (const precinct of precincts) for (const [district, share] of sharesOf(precinct[chamber])) {
    const sum = out.get(district) ?? { votes: { democratic: 0, republican: 0, other: 0 }, mixedVotes: 0 };
    for (const side of SIDES) sum.votes[side] += share * precinct.votes[side];
    sum.mixedVotes += share * (1 - share) * sideTotal(precinct.votes);
    out.set(district, sum);
  }
  return out;
}

/** The same sums taken apart, in the form of every other state's precinct list. */
export function dividedPrecinctsText(precincts: readonly DividedPrecinct[]): string {
  return precinctsText(precincts.map((precinct) => {
    const shares = (counts: ReadonlyMap<string, number>): PrecinctShare[] => sharesOf(counts).map(([district, share]) => ({ district, president: share === 1 ? null : times(precinct.votes, share), race: null })).filter(({ president }) => president === null || sideTotal(president) >= 0.5);
    return { county: precinct.county, place: "", precinct: precinct.name, central: false, president: precinct.votes, shares: { lower: shares(precinct.lower), upper: shares(precinct.upper), house: [] } };
  }));
}
