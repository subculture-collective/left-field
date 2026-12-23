import { describe, expect, it } from "vitest";

import { analyze, mergeCandidates, type DimensionSetup } from "./analysis";
import { readTable, toCsv } from "./csv";
import { distinctValues, suggestMapping } from "./mapping";
import { DIMENSION_META, type DimensionId } from "./targets";
import { crosstab, topline, toplinesMarkdown, weightedCsv } from "./weighting";

/**
 * A synthetic poll from file to toplines: 1,000 respondents who skew female and old, with a few blank
 * or unusable answers, a question column and a note column. No real people are involved.
 */
function syntheticCsv(): string {
  const rows: string[][] = [["id", "Gender", "Age", "Education", "Support", "Comment"]];
  for (let index = 0; index < 1000; index++) {
    const female = index % 10 < 6;
    const age = 18 + ((index * 7) % 70) + (index % 3 === 0 ? 10 : 0);
    const education = ["Less than high school", "High school graduate", "Some college", "Bachelor's degree", "Master's degree"][index % 5]!;
    rows.push([String(index), index % 97 === 0 ? "Non-binary" : index % 89 === 0 ? "" : female ? "Female" : "Male", index % 83 === 0 ? "" : String(Math.min(age, 95)), index % 101 === 0 ? "" : education, female ? (index % 4 === 0 ? "Oppose" : "Support") : index % 3 === 0 ? "Support" : "Oppose", index % 50 === 0 ? "" : `comment, number "${index}"`]);
  }
  return `\uFEFF${toCsv(rows).replace(/\r\n/g, "\n")}`;
}

const setup = (id: DimensionId, column: string | null, table: ReturnType<typeof readTable>, targetPercent: Record<string, number>): DimensionSetup => {
  const index = column ? table.headers.indexOf(column) : -1;
  return { id, label: DIMENSION_META[id].label, categories: DIMENSION_META[id].categories, enabled: true, column, mapping: index >= 0 ? suggestMapping(id, distinctValues(table, index)) : {}, merges: {}, targetPercent };
};

describe("file → mapping → raking → toplines", () => {
  const table = readTable(syntheticCsv());
  const sex = setup("sex", "Gender", table, { male: 48, female: 52 });
  const age = setup("age", "Age", table, { "18-29": 22, "30-44": 27, "45-64": 33, "65+": 18 });
  const education = setup("education", "Education", table, { lessThanHighSchool: 10, highSchool: 27, someCollege: 29, bachelorsOrHigher: 34 });

  it("reads the file: BOM gone, quoted commas and quotes kept, nothing lost", () => {
    expect(table.headers).toEqual(["id", "Gender", "Age", "Education", "Support", "Comment"]);
    expect(table.rows).toHaveLength(1000);
    expect(table.rows[1]![5]).toBe('comment, number "1"');
    expect(table.shortRows + table.longRows).toBe(0);
  });

  const result = analyze(table, [sex, age, education], null);
  it("weights, hits every target and reports what was missing", () => {
    expect(result.kind).toBe("weighted");
    if (result.kind === "blocked") return;
    expect(result.rake!.converged).toBe(true);
    expect(result.rake!.maxGap).toBeLessThan(1e-6);
    const sexReport = result.reports.find((report) => report.id === "sex")!;
    expect(sexReport.status).toBe("used");
    expect(sexReport.blank).toBe(table.rows.filter((row) => row[1]!.trim() === "").length);
    expect(sexReport.leftOut).toBeGreaterThan(0);
    expect(sexReport.blank + sexReport.leftOut + sexReport.answered).toBe(1000);
    const female = result.rake!.fit.find((row) => row.dimension === "sex" && row.category === "Female")!;
    expect(female.weighted).toBeCloseTo(0.52, 5);
    expect(female.unweighted).toBeGreaterThan(0.55);
    expect(result.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1000, 6);
  });
  it("gives a design effect above 1 and a margin wider than the unweighted one", () => {
    if (result.kind === "blocked") throw new Error("blocked");
    expect(result.kish.deff).toBeGreaterThan(1);
    expect(result.kish.effectiveN).toBeLessThan(1000);
    expect(result.marginPoints).toBeGreaterThan(3.099);
    expect(result.marginPoints).toBeCloseTo(1.959964 * Math.sqrt(0.25 / result.kish.effectiveN) * 100, 6);
  });
  it("tabulates a question with weighted and unweighted shares that differ", () => {
    if (result.kind === "blocked") throw new Error("blocked");
    const values = table.rows.map((row) => row[4]!);
    const top = topline("Support", values, result.weights);
    if (!top.ok) throw new Error("no topline");
    expect(top.answered).toBe(1000);
    const support = top.rows.find((row) => row.label === "Support")!;
    expect(Math.abs(support.weightedPercent - support.unweightedPercent)).toBeGreaterThan(0.1);
    expect(top.rows.reduce((a, row) => a + row.weightedPercent, 0)).toBeCloseTo(100, 6);
    expect(toplinesMarkdown([top], { n: 1000, effectiveN: result.kish.effectiveN, weighted: true })).toContain("| Support |");
  });
  it("crosses a question with sex and keeps blank sex out of the columns", () => {
    if (result.kind === "blocked") throw new Error("blocked");
    const grid = crosstab("Support", "Gender", table.rows.map((row) => row[4]!), table.rows.map((row) => row[1]!), result.weights);
    if (!grid.ok) throw new Error("no crosstab");
    expect(grid.columns.map((column) => column.label).sort()).toEqual(["Female", "Male", "Non-binary"]);
    const nonBinary = grid.columns.find((column) => column.label === "Non-binary")!;
    expect(nonBinary.suppressed).toBe(true);
    expect(nonBinary.percents.every((value) => value === null)).toBe(true);
    expect(grid.columns.find((column) => column.label === "Female")!.suppressed).toBe(false);
  });
  it("writes the file back with a weight column and its quoting intact", () => {
    if (result.kind === "blocked") throw new Error("blocked");
    const out = readTable(weightedCsv(table.headers, table.rows, result.weights));
    expect(out.headers.at(-1)).toBe("weight");
    expect(out.rows[1]![5]).toBe('comment, number "1"');
    expect(Number(out.rows[0]![6])).toBeCloseTo(result.weights[0]!, 5);
  });

  it("refuses when a target category has no respondents, names it, and succeeds after the merge", () => {
    const gap = readTable("Age\n20\n25\n50\n55\n70\n80\n");
    const blocked = analyze(gap, [setup("age", "Age", gap, { "18-29": 25, "30-44": 25, "45-64": 25, "65+": 25 })], null);
    expect(blocked.kind).toBe("blocked");
    if (blocked.kind !== "blocked") return;
    expect(blocked.problems[0]!.message).toContain("30 to 44");
    const report = blocked.reports[0]!;
    expect(report.status).toBe("blocked");
    expect(report.emptyCategories).toEqual([1]);
    expect(mergeCandidates("age", report.categories.length, 1)).toEqual([0, 2]);
    expect(mergeCandidates("sex", 2, 0)).toEqual([]);
    expect(mergeCandidates("race", 5, 2)).toEqual([0, 1, 3, 4]);
    const merged = analyze(gap, [{ ...setup("age", "Age", gap, { "18-29": 25, "30-44": 25, "45-64": 25, "65+": 25 }), merges: { "30-44": "45-64" } }], null);
    expect(merged.kind).toBe("weighted");
    if (merged.kind === "blocked") return;
    expect(merged.reports[0]!.categories.map((category) => category.label)).toEqual(["18 to 29", "30 to 44 + 45 to 64", "65 and older"]);
    expect(merged.reports[0]!.categories[1]!.target).toBe(50);
  });

  it("skips a dimension with no targets or no column, and blocks one with a blank target", () => {
    const unweighted = analyze(table, [setup("sex", "Gender", table, {}), setup("age", null, table, { "18-29": 25 })], null);
    expect(unweighted.kind).toBe("unweighted");
    if (unweighted.kind === "blocked") return;
    expect(unweighted.reports.map((report) => [report.status, report.reason])).toEqual([["skipped", "No target percentages entered."], ["skipped", "No column chosen."]]);
    expect(unweighted.kish.deff).toBe(1);
    const partial = analyze(table, [setup("sex", "Gender", table, { male: 48 })], null);
    expect(partial.kind).toBe("blocked");
    if (partial.kind === "blocked") expect(partial.problems[0]!.message).toContain("blank");
  });

  it("trims when asked and reports the cap", () => {
    const trimmed = analyze(table, [sex, age, education], 2);
    if (trimmed.kind === "blocked") throw new Error("blocked");
    expect(trimmed.rake!.trim!.capMultiple).toBe(2);
    expect(trimmed.kish.maxOverMedian).toBeLessThanOrEqual(2 + 1e-9);
    expect(trimmed.kish.deff).toBeLessThanOrEqual(result.kind === "blocked" ? Infinity : result.kish.deff + 1e-9);
  });
});
