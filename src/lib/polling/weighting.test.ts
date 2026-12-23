import { describe, expect, it } from "vitest";

import { checkRake, crosstab, crosstabCsv, kish, median, rake, topline, toplinesCsv, toplinesMarkdown, weightedCsv, weightedMargin, type RakeDimension } from "./weighting";

/** n respondents in a 2×2 of sex (M, F) and age (young, old). */
const cellsOf = (counts: Record<string, number>) => {
  const sex: number[] = [], age: number[] = [];
  for (const [key, count] of Object.entries(counts)) for (let index = 0; index < count; index++) { sex.push(key[0] === "M" ? 0 : 1); age.push(key[1] === "Y" ? 0 : 1); }
  return { sex, age, n: sex.length };
};
const dim = (id: string, labels: string[], targets: number[], assign: number[]): RakeDimension => ({ id, label: id, categoryLabels: labels, targets, assign });

describe("rake: a hand-worked 2×2", () => {
  // Seed table MY 20, MO 30, FY 10, FO 40. Targets: sex 50/50, age 40/60.
  // IPF keeps the cross-ratio 20·40 / (30·10) = 8/3, so with x = the male-young total:
  // x(10 + x) / ((50 − x)(40 − x)) = 8/3, which gives x² − 150x + 3200 = 0 and x = 75 − √2425 = 25.7557.
  const { sex, age, n } = cellsOf({ MY: 20, MO: 30, FY: 10, FO: 40 });
  const x = 75 - Math.sqrt(2425);
  const result = rake(n, [dim("sex", ["M", "F"], [50, 50], sex), dim("age", ["Y", "O"], [40, 60], age)]);

  it("converges to the weights the cross-ratio implies", () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.converged).toBe(true);
    const weight = (s: number, a: number) => result.weights[sex.findIndex((value, index) => value === s && age[index] === a)]!;
    expect(weight(0, 0)).toBeCloseTo(x / 20, 4);
    expect(weight(0, 1)).toBeCloseTo((50 - x) / 30, 4);
    expect(weight(1, 0)).toBeCloseTo((40 - x) / 10, 4);
    expect(weight(1, 1)).toBeCloseTo((10 + x) / 40, 4);
  });
  it("hits both sets of targets and keeps the mean weight at 1", () => {
    if (!result.ok) throw new Error("no result");
    const total = result.weights.reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(100, 6);
    const male = result.weights.reduce((a, w, i) => a + (sex[i] === 0 ? w : 0), 0);
    const young = result.weights.reduce((a, w, i) => a + (age[i] === 0 ? w : 0), 0);
    expect(male).toBeCloseTo(50, 4);
    expect(young).toBeCloseTo(40, 4);
    expect(result.maxGap).toBeLessThan(1e-6);
    expect(result.trim).toBeNull();
  });
  it("rescales targets that do not sum to 1", () => {
    const again = rake(n, [dim("sex", ["M", "F"], [1, 1], sex), dim("age", ["Y", "O"], [0.4, 0.6], age)]);
    if (!again.ok || !result.ok) throw new Error("no result");
    expect(Array.from(again.weights)).toEqual(Array.from(result.weights));
  });
});

describe("rake: missing values", () => {
  // Six respondents. Age is blank for the last two. Age targets 75/25.
  // Observed age total is 4: young gets 3 (factor 1.5 for two people), old gets 1 (factor 0.5 for two). Sex is then already balanced.
  const sex = [0, 0, 1, 1, 0, 1], age = [0, 1, 0, 1, -1, -1];
  const result = rake(6, [dim("age", ["Y", "O"], [0.75, 0.25], age), dim("sex", ["M", "F"], [0.5, 0.5], sex)]);
  it("keeps respondents with a blank answer at their weight on that dimension", () => {
    if (!result.ok) throw new Error("no result");
    expect(Array.from(result.weights).map((w) => Math.round(w * 1e6) / 1e6)).toEqual([1.5, 0.5, 1.5, 0.5, 1, 1]);
    expect(result.fit.filter((row) => row.dimension === "age").map((row) => row.respondents)).toEqual([2, 2]);
  });
  it("lets a respondent missing everywhere stay at weight 1", () => {
    const only = rake(3, [dim("sex", ["M", "F"], [0.5, 0.5], [0, 1, -1])]);
    if (!only.ok) throw new Error("no result");
    expect(only.weights[2]).toBeCloseTo(1, 10);
  });
});

describe("rake: refusals", () => {
  it("refuses a target category nobody is in, and says which", () => {
    const result = rake(4, [dim("age", ["Y", "M", "O"], [0.3, 0.3, 0.4], [0, 0, 2, 2])]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatchObject({ kind: "empty-category", dimension: "age", category: 1 });
    expect(result.problems[0]!.message).toContain("nobody answered \"M\"");
  });
  it("refuses a dimension with no respondents and bad targets", () => {
    expect(checkRake(2, [dim("a", ["x", "y"], [1, 1], [-1, -1])])[0]!.kind).toBe("no-respondents");
    expect(checkRake(2, [dim("a", ["x", "y"], [0, 0], [0, 1])])[0]!.kind).toBe("bad-targets");
    expect(checkRake(2, [dim("a", ["x", "y"], [-1, 2], [0, 1])])[0]!.kind).toBe("bad-targets");
  });
  it("does not refuse a category with a zero target and nobody in it", () => {
    expect(checkRake(2, [dim("a", ["x", "y"], [1, 0], [0, 0])])).toEqual([]);
  });
});

describe("trimming", () => {
  // 98 people in the large group and 2 in a group that is 20% of the target: the rare ones weigh 10 against 0.82.
  const assign = [...Array(98).fill(0), 1, 1];
  const dimension = dim("group", ["common", "rare"], [0.8, 0.2], assign);
  const plain = rake(100, [dimension]);
  const trimmed = rake(100, [dimension], { trimCap: 5 });
  it("shows the untrimmed problem", () => {
    if (!plain.ok) throw new Error("no result");
    expect(plain.weights[99]! / plain.weights[0]!).toBeCloseTo(12.25, 6);
    expect(kish(plain.weights).deff).toBeGreaterThan(1.5);
  });
  it("caps weights at 5× the median, renormalises, and says the targets are no longer met", () => {
    if (!trimmed.ok || !plain.ok) throw new Error("no result");
    expect(trimmed.trim).not.toBeNull();
    const max = Math.max(...trimmed.weights);
    expect(max / median(trimmed.weights)).toBeLessThanOrEqual(5 + 1e-9);
    expect(trimmed.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
    expect(trimmed.trim!.capped).toBe(2);
    expect(trimmed.trim!.settled).toBe(false);
    expect(trimmed.converged).toBe(false);
    expect(trimmed.maxGap).toBeGreaterThan(0.01);
    expect(trimmed.maxGap).toBeLessThan(0.2);
    expect(kish(trimmed.weights).deff).toBeLessThan(kish(plain.weights).deff);
  });
  it("does not touch weights already under the cap", () => {
    const calm = rake(100, [dim("g", ["a", "b"], [0.5, 0.5], [...Array(40).fill(0), ...Array(60).fill(1)])], { trimCap: 5 });
    if (!calm.ok) throw new Error("no result");
    expect(calm.trim).toMatchObject({ capped: 0, rounds: 0, settled: true });
    expect(calm.converged).toBe(true);
  });
  it("re-rakes a case where trimming one group shifts the rest", () => {
    // Two dimensions; the rare-by-both group is heavy, the others recover the targets through re-raking.
    const sex = [...Array(60).fill(0), ...Array(40).fill(1)];
    const age = [...Array(58).fill(0), 1, 1, ...Array(38).fill(0), 1, 1];
    const result = rake(100, [dim("sex", ["M", "F"], [0.5, 0.5], sex), dim("age", ["Y", "O"], [0.8, 0.2], age)], { trimCap: 3 });
    if (!result.ok) throw new Error("no result");
    expect(Math.max(...result.weights) / median(result.weights)).toBeLessThanOrEqual(3 + 1e-9);
    expect(result.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });
});

describe("Kish design effect", () => {
  it("is 1 for equal weights", () => {
    expect(kish([1, 1, 1, 1])).toMatchObject({ n: 4, effectiveN: 4, deff: 1 });
  });
  it("matches n·Σw² / (Σw)² for unequal weights", () => {
    const result = kish([2, 1, 1]);
    expect(result.effectiveN).toBeCloseTo(16 / 6, 10);
    expect(result.deff).toBeCloseTo(3 / (16 / 6), 10);
    expect(result.maxOverMedian).toBe(2);
  });
  it("gives a margin from the effective n", () => {
    const weights = [...Array(500).fill(0.5), ...Array(500).fill(1.5)];
    const { effectiveN } = kish(weights);
    expect(effectiveN).toBeCloseTo(800, 6);
    expect(weightedMargin(weights)).toBeCloseTo(1.959964 * Math.sqrt(0.25 / 800), 6);
  });
  it("is NaN, not a number, for no weights", () => {
    expect(kish([]).deff).toBeNaN();
  });
});

describe("toplines", () => {
  const values = ["Yes", "yes ", "No", "", "Not sure", "no", "Yes"];
  const weights = [1, 1, 2, 1, 1, 2, 1];
  const result = topline("Q", values, weights);
  it("groups spellings, counts blanks apart and never makes blank a zero row", () => {
    if (!result.ok) throw new Error("no result");
    expect(result.answered).toBe(6);
    expect(result.blank).toBe(1);
    expect(result.rows.map((row) => [row.label, row.n])).toEqual([["No", 2], ["Yes", 3], ["Not sure", 1]]);
  });
  it("reports unweighted and weighted percentages", () => {
    if (!result.ok) throw new Error("no result");
    const yes = result.rows.find((row) => row.label === "Yes")!;
    expect(yes.unweightedPercent).toBeCloseTo(50, 6);
    expect(yes.weightedPercent).toBeCloseTo((3 / 8) * 100, 6);
    expect(result.rows.reduce((a, row) => a + row.weightedPercent, 0)).toBeCloseTo(100, 6);
  });
  it("explains why free text and all-blank columns are not tabulated", () => {
    const text = topline("T", Array.from({ length: 60 }, (_, i) => `answer ${i}`), Array(60).fill(1));
    expect(text.ok).toBe(false);
    expect(!text.ok && text.reason).toContain("free text");
    const blank = topline("B", ["", " "], [1, 1]);
    expect(!blank.ok && blank.reason).toContain("blank");
  });
  it("writes Markdown and CSV", () => {
    expect(toplinesMarkdown([result], { n: 7, effectiveN: 6.5, weighted: true })).toContain("| Yes | 3 | 50.0% | 37.5% |");
    expect(toplinesCsv([result])).toContain("Q,Yes,3,50.00,37.50,6,1,");
  });
});

describe("crosstabs", () => {
  const make = (n: number, pick: (i: number) => [string, string]) => Array.from({ length: n }, (_, i) => pick(i));
  it("shows no percentage for a column under 30 respondents", () => {
    const rows = make(80, (i) => [i % 2 ? "Yes" : "No", i < 60 ? "Old" : "Young"]);
    const result = crosstab("Q", "Age", rows.map((r) => r[0]), rows.map((r) => r[1]), Array(80).fill(1));
    if (!result.ok) throw new Error("no result");
    const young = result.columns.find((c) => c.label === "Young")!, old = result.columns.find((c) => c.label === "Old")!;
    expect(young).toMatchObject({ n: 20, suppressed: true });
    expect(young.percents.every((p) => p === null)).toBe(true);
    expect(young.counts.reduce((a, b) => a + b, 0)).toBe(20);
    expect(old.suppressed).toBe(false);
    expect(old.percents.reduce<number>((a, p) => a + (p ?? 0), 0)).toBeCloseTo(100, 6);
    expect(crosstabCsv(result)).toContain("n<30");
  });
  it("weights column percentages and leaves out respondents missing either answer", () => {
    const rowValues = ["a", "a", "b", "b", "", "a"], columnValues = ["x", "x", "x", "x", "x", ""];
    const result = crosstab("Q", "B", rowValues, columnValues, [1, 1, 3, 1, 1, 1], 1);
    if (!result.ok) throw new Error("no result");
    expect(result.columns[0]!.n).toBe(4);
    const a = result.rowLabels.indexOf("a");
    expect(result.columns[0]!.percents[a]).toBeCloseTo(100 / 3, 6); // a: 1 + 1 of 6
  });
  it("refuses a table with too many categories", () => {
    const rows = Array.from({ length: 50 }, (_, i) => `r${i}`);
    expect(crosstab("Q", "B", rows, Array(50).fill("x"), Array(50).fill(1)).ok).toBe(false);
  });
});

describe("weighted download", () => {
  it("adds a weight column and avoids a name clash", () => {
    expect(weightedCsv(["id", "sex"], [["1", "F"]], [1.25])).toBe("id,sex,weight\r\n1,F,1.250000\r\n");
    expect(weightedCsv(["weight"], [["3"]], [0.5]).split("\r\n")[0]).toBe("weight,poll_weight");
  });
});
