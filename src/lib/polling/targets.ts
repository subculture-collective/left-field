import type { DistrictProfile, Estimate } from "@/rapid-acquisition/district-profiles";

/**
 * Weighting targets for a district, taken from the Census ACS 5-year package.
 *
 * These are counts of residents, not of registered or likely voters. Sex, age and
 * education describe adults (18 and older). Race and ethnicity come from a Census
 * table that covers all residents, so they are only an approximation for adults.
 * Nothing here is a voter file.
 */

export type DimensionId = "sex" | "age" | "education" | "race";

export interface TargetCategory {
  readonly id: string;
  readonly label: string;
  /** People in the Census estimate, or null when the Census did not publish one. */
  readonly count: number | null;
}
export interface TargetDimension {
  readonly id: DimensionId;
  readonly label: string;
  /** Who the counts describe. */
  readonly universe: string;
  /** Categories in order; neighbours in this order are the ones that can be merged. */
  readonly categories: readonly TargetCategory[];
  /** Why the dimension has no usable target, or null. */
  readonly unavailable: string | null;
}
export interface TargetSet {
  readonly key: string;
  readonly label: string;
  readonly scope: "house" | "state-seat" | "state";
  readonly adults: number | null;
  /** Citizens of voting age as a share of adults, in percent, or null. The Census does not split the other targets by citizenship here. */
  readonly citizenSharePercent: number | null;
  /** The Census figures describe lines drawn before a redraw. */
  readonly redrawn: boolean;
  readonly dimensions: readonly TargetDimension[];
}

export const SEX_CATEGORIES = [{ id: "male", label: "Male" }, { id: "female", label: "Female" }] as const;
export const AGE_CATEGORIES = [{ id: "18-29", label: "18 to 29" }, { id: "30-44", label: "30 to 44" }, { id: "45-64", label: "45 to 64" }, { id: "65+", label: "65 and older" }] as const;
export const EDUCATION_CATEGORIES = [
  { id: "lessThanHighSchool", label: "Less than high school" },
  { id: "highSchool", label: "High school graduate or equivalent" },
  { id: "someCollege", label: "Some college or associate degree" },
  { id: "bachelorsOrHigher", label: "Bachelor's degree or higher" },
] as const;
export const RACE_CATEGORIES = [
  { id: "white", label: "White, not Hispanic" },
  { id: "black", label: "Black, not Hispanic" },
  { id: "asian", label: "Asian, not Hispanic" },
  { id: "hispanic", label: "Hispanic or Latino" },
  { id: "other", label: "Another race or more than one, not Hispanic" },
] as const;

export const DIMENSION_META: Readonly<Record<DimensionId, { label: string; categories: readonly { id: string; label: string }[]; universe: string }>> = {
  sex: { label: "Sex", categories: SEX_CATEGORIES, universe: "adults 18 and older (ACS table B01001)" },
  age: { label: "Age group", categories: AGE_CATEGORIES, universe: "adults 18 and older (ACS table B01001)" },
  education: { label: "Education", categories: EDUCATION_CATEGORIES, universe: "adults 18 and older (ACS table B15001)" },
  race: { label: "Race and ethnicity", categories: RACE_CATEGORIES, universe: "all residents of every age, not only adults (ACS table B03002)" },
};
export const DIMENSION_ORDER: readonly DimensionId[] = ["sex", "age", "education", "race"];

/** A dimension with no counts, for typing targets by hand. */
export const emptyDimension = (id: DimensionId, reason: string): TargetDimension => ({
  id,
  label: DIMENSION_META[id].label,
  universe: "your own figures",
  categories: DIMENSION_META[id].categories.map((category) => ({ ...category, count: null })),
  unavailable: reason,
});

const sumCounts = (parts: readonly (Estimate | undefined)[]): number | null => {
  let total = 0;
  for (const part of parts) {
    if (part?.estimate == null) return null;
    total += part.estimate;
  }
  return total;
};

/** The parts of a profile the targets read. A full `DistrictProfile` satisfies it. */
export type ProfileForTargets = Pick<DistrictProfile, "name" | "stateCode" | "redrawnAfterVintage" | "adultsBySexAge" | "adultsBySexAgeEducation"> & {
  readonly measures: Readonly<Record<"votingAgePopulation" | "citizenVotingAgePopulation" | "nonHispanicWhite" | "nonHispanicBlack" | "nonHispanicAsian" | "hispanic" | "nonHispanicOther", Estimate>>;
  readonly missing: Readonly<Record<string, string>>;
};

const MISSING_REASON = "The Census did not publish every count this target needs for this area.";
const reasonFor = (profile: ProfileForTargets, prefixes: readonly string[]): string => {
  const key = Object.keys(profile.missing).find((name) => prefixes.some((prefix) => name.startsWith(prefix)) && !name.endsWith(":moe"));
  return key ? `${MISSING_REASON} (${profile.missing[key]!.replace(/_/g, " ")})` : MISSING_REASON;
};

export function buildTargets(profile: ProfileForTargets, scope: TargetSet["scope"], label: string, key: string): TargetSet {
  const sexes = SEX_CATEGORIES.map(({ id }) => id), ages = AGE_CATEGORIES.map(({ id }) => id);
  const levels = EDUCATION_CATEGORIES.map(({ id }) => id);
  const educationBands = Object.keys(profile.adultsBySexAgeEducation.male) as (keyof typeof profile.adultsBySexAgeEducation.male)[];
  const dimension = (id: DimensionId, counts: readonly (number | null)[], prefixes: readonly string[]): TargetDimension => {
    const meta = DIMENSION_META[id];
    const complete = counts.every((count) => count !== null);
    return {
      id,
      label: meta.label,
      universe: meta.universe,
      categories: meta.categories.map((category, index) => ({ ...category, count: complete ? counts[index]! : null })),
      unavailable: complete ? null : reasonFor(profile, prefixes),
    };
  };
  const adults = profile.measures.votingAgePopulation.estimate, citizens = profile.measures.citizenVotingAgePopulation.estimate;
  return {
    key,
    label,
    scope,
    adults,
    citizenSharePercent: adults && citizens !== null ? (citizens / adults) * 100 : null,
    redrawn: profile.redrawnAfterVintage,
    dimensions: [
      dimension("sex", sexes.map((sex) => sumCounts(ages.map((age) => profile.adultsBySexAge[sex][age]))), ["adults."]),
      dimension("age", ages.map((age) => sumCounts(sexes.map((sex) => profile.adultsBySexAge[sex][age]))), ["adults."]),
      dimension("education", levels.map((level) => sumCounts(sexes.flatMap((sex) => educationBands.map((band) => profile.adultsBySexAgeEducation[sex][band][level])))), ["education."]),
      dimension("race", [profile.measures.nonHispanicWhite, profile.measures.nonHispanicBlack, profile.measures.nonHispanicAsian, profile.measures.hispanic, profile.measures.nonHispanicOther].map((part) => part.estimate), ["nonHispanic", "hispanic"]),
    ],
  };
}

/** Turns counts into percentages that sum to 100, or null when any count is missing or all are zero. */
export function percentagesOf(dimension: TargetDimension): number[] | null {
  const total = dimension.categories.reduce((sum, category) => sum + (category.count ?? NaN), 0);
  return Number.isFinite(total) && total > 0 ? dimension.categories.map((category) => (category.count! / total) * 100) : null;
}

export type DistrictQuery =
  | { readonly kind: "none" }
  | { readonly kind: "house"; readonly label: string }
  | { readonly kind: "state-seat"; readonly stateCode: string; readonly chamber: "lower" | "upper" | "unicameral"; readonly district: string }
  | { readonly kind: "state"; readonly stateCode: string }
  | { readonly kind: "invalid"; readonly message: string };

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** Reads ?house=CA-12 or ?state=CA&chamber=lower&district=12. Anything else that names a district is reported, not ignored. */
export function parseDistrictQuery(params: Readonly<Record<string, string | string[] | undefined>>): DistrictQuery {
  const house = first(params.house), state = first(params.state).toUpperCase(), chamber = first(params.chamber).toLowerCase(), district = first(params.district);
  if (house) {
    const match = /^([A-Za-z]{2})\s*-?\s*(\d{1,2}|AL)$/i.exec(house);
    if (!match) return { kind: "invalid", message: `"${house.slice(0, 40)}" is not a House district. Use the state and number, such as CA-12, or AK-AL for a state with one seat.` };
    const code = match[2]!.toUpperCase();
    return { kind: "house", label: `${match[1]!.toUpperCase()}-${code === "AL" ? "AL" : code.padStart(2, "0")}` };
  }
  if (state && !/^[A-Z]{2}$/.test(state)) return { kind: "invalid", message: `"${state.slice(0, 20)}" is not a two-letter state code.` };
  if (state && (chamber || district)) {
    if (chamber !== "lower" && chamber !== "upper" && chamber !== "unicameral") return { kind: "invalid", message: `"${chamber.slice(0, 20)}" is not a chamber. Use lower, upper or unicameral.` };
    if (!district) return { kind: "invalid", message: "A state seat needs a district as well as a chamber." };
    return { kind: "state-seat", stateCode: state, chamber, district: district.slice(0, 60) };
  }
  if (chamber || district) return { kind: "invalid", message: "A state seat needs a state, a chamber and a district: ?state=CA&chamber=lower&district=12." };
  return state ? { kind: "state", stateCode: state } : { kind: "none" };
}
