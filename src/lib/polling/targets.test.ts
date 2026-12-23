import { describe, expect, it } from "vitest";

import { readDistrictProfiles } from "@/rapid-acquisition/district-profiles";

import { lookupTargets, stateTargets } from "./district-lookup";
import { buildTargets, parseDistrictQuery, percentagesOf, type ProfileForTargets } from "./targets";

const est = (estimate: number | null) => ({ estimate, marginOfError: null });

/** A tiny synthetic profile: 10 adults in each sex and age band, 20 in each education cell. */
const profile: ProfileForTargets = {
  name: "Test district",
  stateCode: "ZZ",
  redrawnAfterVintage: false,
  missing: {},
  measures: { votingAgePopulation: est(80), citizenVotingAgePopulation: est(60), nonHispanicWhite: est(50), nonHispanicBlack: est(20), nonHispanicAsian: est(10), hispanic: est(15), nonHispanicOther: est(5) },
  adultsBySexAge: { male: { "18-29": est(10), "30-44": est(10), "45-64": est(10), "65+": est(10) }, female: { "18-29": est(5), "30-44": est(10), "45-64": est(10), "65+": est(15) } },
  adultsBySexAgeEducation: Object.fromEntries(["male", "female"].map((sex) => [sex, Object.fromEntries(["18-24", "25-34", "35-44", "45-64", "65+"].map((band) => [band, { lessThanHighSchool: est(1), highSchool: est(2), someCollege: est(3), bachelorsOrHigher: est(4) }]))])) as ProfileForTargets["adultsBySexAgeEducation"],
};

describe("targets from a profile", () => {
  const set = buildTargets(profile, "house", "Test", "k");
  const by = (id: string) => set.dimensions.find((dimension) => dimension.id === id)!;
  it("sums adults by sex, age and education", () => {
    expect(by("sex").categories.map((category) => category.count)).toEqual([40, 40]);
    expect(by("age").categories.map((category) => category.count)).toEqual([15, 20, 20, 25]);
    expect(by("education").categories.map((category) => category.count)).toEqual([10, 20, 30, 40]);
    expect(set.adults).toBe(80);
    expect(set.citizenSharePercent).toBe(75);
  });
  it("labels race as a table for all residents", () => {
    expect(by("race").universe).toContain("not only adults");
    expect(by("race").categories.map((category) => category.count)).toEqual([50, 20, 10, 15, 5]);
  });
  it("gives percentages that sum to 100", () => {
    expect(percentagesOf(by("age"))).toEqual([18.75, 25, 25, 31.25]);
  });
  it("marks a dimension unavailable, with the Census reason, instead of showing a zero", () => {
    const gap: ProfileForTargets = { ...profile, adultsBySexAge: { ...profile.adultsBySexAge, male: { ...profile.adultsBySexAge.male, "65+": est(null) } }, missing: { "adults.male.65+": "too_few_sample_cases" } };
    const broken = buildTargets(gap, "house", "Gap", "g");
    const age = broken.dimensions.find((dimension) => dimension.id === "age")!;
    expect(age.unavailable).toContain("too few sample cases");
    expect(age.categories.every((category) => category.count === null || category.count >= 0)).toBe(true);
    expect(age.categories[3]!.count).toBeNull();
    expect(percentagesOf(age)).toBeNull();
    expect(broken.dimensions.find((dimension) => dimension.id === "education")!.unavailable).toBeNull();
  });
});

describe("district query", () => {
  it("reads a House district and normalises its label", () => {
    expect(parseDistrictQuery({ house: "CA-12" })).toEqual({ kind: "house", label: "CA-12" });
    expect(parseDistrictQuery({ house: "ca-3" })).toEqual({ kind: "house", label: "CA-03" });
    expect(parseDistrictQuery({ house: "ak al" })).toEqual({ kind: "house", label: "AK-AL" });
    expect(parseDistrictQuery({ house: ["TX-7", "x"] })).toEqual({ kind: "house", label: "TX-07" });
  });
  it("reads a state seat and a state", () => {
    expect(parseDistrictQuery({ state: "ca", chamber: "lower", district: "12" })).toEqual({ kind: "state-seat", stateCode: "CA", chamber: "lower", district: "12" });
    expect(parseDistrictQuery({ state: "CA" })).toEqual({ kind: "state", stateCode: "CA" });
    expect(parseDistrictQuery({})).toEqual({ kind: "none" });
  });
  it("reports anything it cannot read instead of ignoring it", () => {
    for (const params of [{ house: "nowhere" }, { state: "California" }, { state: "CA", chamber: "middle", district: "1" }, { state: "CA", chamber: "lower" }, { chamber: "lower", district: "1" }]) expect(parseDistrictQuery(params).kind, JSON.stringify(params)).toBe("invalid");
  });
});

describe("lookup against the retained Census package", () => {
  const data = readDistrictProfiles();
  const read = () => data;
  it("fills targets for a House district whose parts add up to its adults", () => {
    const { targets, notice } = lookupTargets({ kind: "house", label: "CA-12" }, read);
    expect(notice).toBeNull();
    expect(targets).not.toBeNull();
    expect(targets!.label).toContain("California");
    for (const id of ["sex", "age", "education"]) {
      const total = targets!.dimensions.find((dimension) => dimension.id === id)!.categories.reduce((sum, category) => sum + category.count!, 0);
      expect(total).toBe(targets!.adults);
    }
    expect(targets!.citizenSharePercent).toBeGreaterThan(50);
  });
  it("finds a state seat", () => {
    const { targets } = lookupTargets({ kind: "state-seat", stateCode: "CA", chamber: "lower", district: "12" }, read);
    expect(targets?.scope).toBe("state-seat");
  });
  it("says so for an unknown district instead of failing", () => {
    expect(lookupTargets({ kind: "house", label: "CA-99" }, read)).toMatchObject({ targets: null, notice: expect.stringContaining("CA-99") });
    expect(lookupTargets({ kind: "state-seat", stateCode: "CA", chamber: "lower", district: "9999" }, read).notice).toContain("9999");
    expect(lookupTargets({ kind: "state", stateCode: "ZZ" }, read).notice).toContain("ZZ");
  });
  it("says so when the package cannot be read", () => {
    const result = lookupTargets({ kind: "house", label: "CA-12" }, () => { throw new Error("no file"); });
    expect(result.targets).toBeNull();
    expect(result.notice).toContain("could not be read");
    expect(stateTargets(() => { throw new Error("no file"); })).toEqual([]);
  });
  it("lists fifty states and DC", () => {
    expect(stateTargets(read)).toHaveLength(51);
  });
});
