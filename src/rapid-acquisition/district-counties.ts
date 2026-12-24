import type { DistrictAreas } from "./district-areas";
import { districtProfileFor, type DistrictProfile, type DistrictProfiles } from "./district-profiles";
import type { StateChamber } from "./state-legislative-roster";

/**
 * Checks a district's vote, added up from precincts, against the people who
 * live in it. Precinct files leave out a race for a whole county now and then,
 * or print a district's number wrong, and the sum then looks complete while
 * part of the district is missing.
 */
export interface DistrictCounties {
  /** The part of each county's vote to expect from the district, by county FIPS code. */
  readonly counties: ReadonlyMap<string, number>;
}

/** Votes for each resident where the Census Bureau gives no estimate. */
const USUAL = 0.5;
/** Kansas City counts its own votes, so its part of four Missouri counties cannot be told from the rest of them. */
const KANSAS_CITY = new Set(["36000", "29037", "29047", "29165"]);
/** Kansas City with its counties as one, and South Dakota's Oglala Lakota County under its present number. */
export const countingArea = (county: string): string => KANSAS_CITY.has(county) ? "29095" : county === "46113" ? "46102" : county;
export const byCountingArea = (votes: ReadonlyMap<string, number>): Map<string, number> => {
  const out = new Map<string, number>();
  for (const [county, count] of votes) out.set(countingArea(county), (out.get(countingArea(county)) ?? 0) + count);
  return out;
};

/**
 * Presidential votes to expect for each resident, up to a constant that is
 * the same all over a county. Adult citizens vote less where many are poor or
 * under 30 and more where many have a degree. The five weights were fitted
 * (least squares on the logarithm, with a constant for each state) to the 2024
 * votes of the districts whose state publishes its own count: with them, 99.6%
 * of those districts lie between 0.81 and 1.23 of the expected vote, against
 * 0.62 to 1.32 for adult citizens alone.
 */
export function votersPerResident(profile: DistrictProfile): number | null {
  const of = (name: keyof DistrictProfile["measures"]): number | null => profile.measures[name].estimate;
  const all = of("totalPopulation"), adults = of("votingAgePopulation"), citizens = of("citizenVotingAgePopulation"), schooled = of("population25AndOver");
  if (!all || !adults || !citizens || !schooled) return null;
  const young = ((profile.adultsBySexAge.male["18-29"].estimate ?? 0) + (profile.adultsBySexAge.female["18-29"].estimate ?? 0)) / adults;
  return citizens / all * Math.exp(0.35 * (of("bachelorsOrHigher") ?? 0) / schooled - (of("belowPoverty") ?? 0) / all + (of("collegeEnrolled") ?? 0) / all - 0.4 * (1 - citizens / adults) - 1.7 * young);
}

/** The counties of each seat's district, by state, chamber and the roster's name for it. The Census Bureau's profiles tie that name to the number in its block files. */
export function districtCounties(areas: DistrictAreas, profiles: DistrictProfiles, seats: Iterable<Readonly<{ stateCode: string; chamber: StateChamber; districtKey: string }>>): Map<string, DistrictCounties> {
  const rates = new Map<string, number>(), geoids = new Map<string, string>();
  for (const { stateCode, chamber, districtKey } of seats) {
    const profile = districtProfileFor(profiles, { stateCode, chamber, districtKey });
    if (!profile) continue;
    const key = `${stateCode}|${chamber === "lower" ? "lower" : "upper"}|${profile.geoid.slice(profile.geoid.indexOf("US") + 4)}`;
    geoids.set(`${stateCode}|${chamber}|${districtKey}`, key);
    const rate = votersPerResident(profile);
    if (rate) rates.set(key, rate);
  }
  const people = new Map<string, number>(), inside = new Map<string, Map<string, number>>(), out = new Map<string, DistrictCounties>();
  for (const part of areas.parts) {
    const county = countingArea(part.county.slice(1));
    for (const office of ["lower", "upper"] as const) {
      if (!part[office]) continue;
      const key = `${part.stateCode}|${office}|${part[office]}`, counties = inside.get(key) ?? new Map<string, number>(), count = part.people * (rates.get(key) ?? USUAL);
      people.set(`${office}|${county}`, (people.get(`${office}|${county}`) ?? 0) + count);
      inside.set(key, counties.set(county, (counties.get(county) ?? 0) + count));
    }
  }
  for (const [seat, key] of geoids) {
    const counties = inside.get(key), office = key.split("|")[1]!;
    if (counties) out.set(seat, { counties: new Map([...counties].map(([county, count]) => [county, count / people.get(`${office}|${county}`)!])) });
  }
  return out;
}

export interface Coverage {
  /** The votes found for each vote expected from the district's share of its counties' people. */
  readonly share: number;
  /** Counties with a real part of the district and hardly any of its votes. */
  readonly missing: readonly string[];
  /** The share of the votes expected that are those counties'. */
  readonly absent: number;
  /** The share of the votes found that come from counties the district does not reach. */
  readonly outside: number;
  /** The share of the votes found that are more than expected in their county. */
  readonly extra: number;
  /** The share of the votes expected that are not found in their county. */
  readonly short: number;
}
/** Both vote counts by counting area. */
export function coverageOf(district: DistrictCounties, found: ReadonlyMap<string, number>, cast: ReadonlyMap<string, number>): Coverage {
  const expected = new Map([...district.counties].map(([county, share]) => [county, share * (cast.get(county) ?? 0)])), all = [...expected.values()].reduce((sum, votes) => sum + votes, 0), total = [...found.values()].reduce((sum, votes) => sum + votes, 0);
  const missing = [...expected].filter(([county, votes]) => votes >= 0.05 * all && (found.get(county) ?? 0) < 0.4 * votes);
  return {
    share: all > 0 ? total / all : 0,
    missing: missing.map(([county]) => county),
    absent: all > 0 ? missing.reduce((sum, [county, votes]) => sum + votes - (found.get(county) ?? 0), 0) / all : 0,
    outside: total > 0 ? [...found].reduce((sum, [county, votes]) => sum + (district.counties.has(county) ? 0 : votes), 0) / total : 0,
    extra: total > 0 ? [...found].reduce((sum, [county, votes]) => sum + Math.max(0, votes - (expected.get(county) ?? 0)), 0) / total : 0,
    short: all > 0 ? [...expected].reduce((sum, [county, votes]) => sum + Math.max(0, votes - (found.get(county) ?? 0)), 0) / all : 0,
  };
}

/**
 * Counties whose file gives one district's voters to another: a district there
 * has far more votes than its residents could cast. `limit` is the share
 * of the county's votes that may lie above what is expected. Counties with a
 * large prison, base or university reach 21%, because their residents seldom
 * vote there. The counties whose files are wrong start at 28%.
 */
export const CROWDED = 0.25;
export function crowdedCounties(districts: Iterable<Readonly<{ district: DistrictCounties; found: ReadonlyMap<string, number> }>>, cast: ReadonlyMap<string, number>, limit = CROWDED): Map<string, number> {
  const above = new Map<string, number>();
  for (const { district, found } of districts) for (const [county, votes] of found) above.set(county, (above.get(county) ?? 0) + Math.max(0, votes - (district.counties.get(county) ?? 0) * cast.get(county)!));
  return new Map([...above].map(([county, votes]): [string, number] => [county, votes / cast.get(county)!]).filter(([, share]) => share > limit));
}
