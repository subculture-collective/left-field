import { describe, expect, it } from "vitest";

import { readTable } from "./csv";
import { ageBandFor, assignCategories, distinctValues, LEAVE_OUT, looksLikeYears, suggestCategory, suggestMapping } from "./mapping";

describe("suggestions", () => {
  it("maps sex", () => {
    expect(["M", "male", "Man", "F", "Female", "woman", "Non-binary", "Prefer not to say"].map((v) => suggestCategory("sex", v))).toEqual(["male", "male", "male", "female", "female", "female", LEAVE_OUT, LEAVE_OUT]);
  });
  it("maps ages, ranges and open-ended bands", () => {
    expect(["18", "29", "30", "44", "45", "64", "65", "90", "17", "130"].map((v) => suggestCategory("age", v))).toEqual(["18-29", "18-29", "30-44", "30-44", "45-64", "45-64", "65+", "65+", LEAVE_OUT, LEAVE_OUT]);
    expect(["18 to 29", "18-24", "30 to 44", "45 to 64", "65 or older", "65+", "65 and older", "25-34", "Prefer not to say"].map((v) => suggestCategory("age", v))).toEqual(["18-29", "18-29", "30-44", "45-64", "65+", "65+", "65+", LEAVE_OUT, LEAVE_OUT]);
    expect(ageBandFor(29.5)).toBe("18-29");
  });
  it("maps education without taking 'high school graduate' for a degree", () => {
    const cases: Record<string, string> = {
      "Less than high school": "lessThanHighSchool", "Some high school": "lessThanHighSchool",
      "High school graduate or equivalent": "highSchool", "GED": "highSchool", "High school diploma": "highSchool",
      "Some college or associate degree": "someCollege", "Associate's degree": "someCollege",
      "Bachelor's degree or higher": "bachelorsOrHigher", "Master's degree": "bachelorsOrHigher", "Graduate degree": "bachelorsOrHigher", "College graduate": "bachelorsOrHigher",
      "Prefer not to say": LEAVE_OUT,
    };
    for (const [raw, expected] of Object.entries(cases)) expect(suggestCategory("education", raw), raw).toBe(expected);
  });
  it("maps race and ethnicity, with Hispanic taking precedence", () => {
    const cases: Record<string, string> = { "White, not Hispanic": "white", "Black, not Hispanic": "black", "Asian, not Hispanic": "asian", "Hispanic or Latino": "hispanic", "White Hispanic": "hispanic", "Another race or more than one, not Hispanic": "other", "Prefer not to say": LEAVE_OUT };
    for (const [raw, expected] of Object.entries(cases)) expect(suggestCategory("race", raw), raw).toBe(expected);
  });
});

describe("columns", () => {
  const table = readTable("id,sex,age\n1,F,34\n2,m,70\n3,Female,\n4,,21\n5,X,30\n");
  it("lists distinct values by how common they are, ignoring case and blanks", () => {
    const values = distinctValues(table, 1);
    expect(values.map((value) => [value.label, value.count])).toEqual([["F", 1], ["Female", 1], ["m", 1], ["X", 1]]);
    expect(distinctValues(table, 2).map((value) => value.key).sort()).toEqual(["21", "30", "34", "70"]);
    expect(looksLikeYears(distinctValues(table, 2))).toBe(true);
    expect(looksLikeYears(distinctValues(table, 1))).toBe(false);
  });
  it("assigns categories and counts blank and left-out apart", () => {
    const mapping = suggestMapping("sex", distinctValues(table, 1));
    const result = assignCategories(table, 1, mapping, ["male", "female"]);
    expect(Array.from(result.assign)).toEqual([1, 0, 1, -1, -1]);
    expect(result.blank).toBe(1);
    expect(result.leftOut).toBe(1);
    expect(result.counts).toEqual([1, 2]);
  });
  it("follows merges", () => {
    const mapping = suggestMapping("age", distinctValues(table, 2));
    const result = assignCategories(table, 2, mapping, ["18-29", "45-64"], (id) => (id === "30-44" ? "18-29" : id === "65+" ? "45-64" : id));
    expect(Array.from(result.assign)).toEqual([0, 1, -1, 0, 0]);
  });
});
