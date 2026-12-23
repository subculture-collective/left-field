import { describe, expect, it } from "vitest";

import { agreement, codeAnswers, finalCodes, kappaWords, needsHandCoding, stem, STARTER_THEMES, themeReport, tone, type Theme } from "./coding";

describe("stem", () => {
  it("puts forms of a word together", () => {
    expect(["rent", "rents", "renting", "rented"].map(stem)).toEqual(["rent", "rent", "rent", "rent"]);
    expect(["house", "houses", "housing"].map(stem)).toEqual(["hous", "hous", "hous"]);
    expect(["tax", "taxes", "taxed", "taxing"].map(stem)).toEqual(["tax", "tax", "tax", "tax"]);
    expect(stem("Mom's")).toBe("mom");
  });
  it("keeps policy and police apart", () => {
    expect(stem("policy")).not.toBe(stem("police"));
  });
});

describe("theme matching", () => {
  const themes: readonly Theme[] = [
    { id: "housing", label: "Housing", keywords: ["rent", "affordable housing"] },
    { id: "work", label: "Work", keywords: ["work*", "wage"] },
    { id: "other", label: "Other", keywords: [] },
  ];
  const rows = codeAnswers(["Rents keep going up", "Hard to find affordable housing here", "workers need better wages", "", "  ", "Nothing really"], themes);
  it("matches stems and phrases and lets one answer hold several themes", () => {
    expect(rows[0]!.auto).toEqual(["housing"]);
    expect(rows[1]!.auto).toEqual(["housing"]);
    expect(rows[1]!.hits.housing).toEqual(["affordable housing"]);
    expect(rows[2]!.auto).toEqual(["work"]);
    const both = codeAnswers(["rent and wages"], themes)[0]!;
    expect(both.auto).toEqual(["housing", "work"]);
  });
  it("needs the words next to each other for a phrase", () => {
    expect(codeAnswers(["housing is not affordable"], themes)[0]!.auto).toEqual([]);
  });
  it("treats blank answers as blank and unmatched ones as needing hand coding", () => {
    expect(rows.map((row) => row.blank)).toEqual([false, false, false, true, true, false]);
    expect(needsHandCoding(rows, {}).map((row) => row.index)).toEqual([5]);
    expect(needsHandCoding(rows, { 5: ["other"] })).toEqual([]);
    expect(needsHandCoding(rows, { 5: [] })).toEqual([]);
  });
  it("lets a hand code replace the automatic one, and keeps it when the codebook changes", () => {
    const hand = { 0: ["work"] };
    expect(finalCodes(rows[0]!, hand)).toEqual(["work"]);
    const recoded = codeAnswers(rows.map((row) => row.text), [...themes, { id: "x", label: "X", keywords: ["rent"] }]);
    expect(finalCodes(recoded[0]!, hand)).toEqual(["work"]);
  });
  it("ignores empty keywords", () => {
    expect(codeAnswers(["anything"], [{ id: "t", label: "T", keywords: ["", "  ", "*"] }])[0]!.auto).toEqual([]);
  });
});

describe("starter codebook", () => {
  const code = (text: string) => codeAnswers([text], STARTER_THEMES)[0]!.auto;
  it("finds the obvious cases", () => {
    expect(code("Rent is too high")).toContain("housing");
    expect(code("I can't afford my doctor or my prescriptions")).toContain("health");
    expect(code("Crime and police response times")).toContain("safety");
    expect(code("Property taxes")).toEqual(["taxes"]);
    expect(code("Our schools are underfunded")).toEqual(["schools"]);
    expect(code("The war")).toEqual(["foreign"]);
    expect(code("Immigration and the border")).toEqual(["immigration"]);
  });
  it("does not match inside other words", () => {
    expect(code("A warm welcome")).toEqual([]);
    expect(code("Public policy")).toEqual([]);
  });
});

describe("theme report", () => {
  const themes: readonly Theme[] = [{ id: "a", label: "A", keywords: ["alpha"] }, { id: "b", label: "B", keywords: ["beta"] }];
  const rows = codeAnswers(["alpha", "alpha beta", "beta", "", "nothing"], themes);
  const weights = [1, 1, 2, 5, 4];
  it("weights shares of people who answered, leaves out blanks and shows the uncoded", () => {
    const report = themeReport(rows, themes, {}, weights);
    expect(report.answered).toBe(4);
    expect(report.blank).toBe(1);
    expect(report.shares[0]).toMatchObject({ themeId: "a", n: 2 });
    expect(report.shares[0]!.weightedPercent).toBeCloseTo((2 / 8) * 100, 6);
    expect(report.shares[1]!.weightedPercent).toBeCloseTo((3 / 8) * 100, 6);
    expect(report.uncoded).toBe(1);
    expect(report.uncodedWeightedPercent).toBeCloseTo(50, 6);
  });
  it("counts hand codes", () => {
    const report = themeReport(rows, themes, { 4: ["a"] }, weights);
    expect(report.uncoded).toBe(0);
    expect(report.shares[0]).toMatchObject({ n: 3, byHand: 1 });
  });
});

describe("tone", () => {
  it("counts words from a short list and shows them", () => {
    expect(tone("It is great and things are getting better")).toMatchObject({ label: "positive", positiveWords: ["great", "better"] });
    expect(tone("Awful. Prices are terrible")).toMatchObject({ label: "negative", negativeWords: ["awful", "terrible"] });
  });
  it("flips a word after a negator within three words and shows the flip", () => {
    expect(tone("It is not good")).toMatchObject({ label: "negative", negativeWords: ["not good"] });
    expect(tone("It never felt safe")).toMatchObject({ label: "negative", negativeWords: ["not safe"] });
    expect(tone("It isn't bad")).toMatchObject({ label: "positive", positiveWords: ["not bad"] });
  });
  it("stops negation at a clause break and at three words", () => {
    expect(tone("No. Good")).toMatchObject({ label: "positive" });
    expect(tone("not a very very good idea").label).toBe("positive");
  });
  it("says mixed and no tone words rather than guessing", () => {
    expect(tone("good but also bad").label).toBe("mixed");
    expect(tone("the bus").label).toBe("no tone words");
  });
});

describe("agreement", () => {
  it("gives kappa 0.4 for the standard 2×2 example (20, 5, 10, 15)", () => {
    const first = [...Array(20).fill("yes"), ...Array(5).fill("yes"), ...Array(10).fill("no"), ...Array(15).fill("no")];
    const second = [...Array(20).fill("yes"), ...Array(5).fill("no"), ...Array(10).fill("yes"), ...Array(15).fill("no")];
    const result = agreement(first, second);
    expect(result.n).toBe(50);
    expect(result.percent).toBeCloseTo(70, 10);
    expect(result.kappa).toBeCloseTo(0.4, 10);
    expect(kappaWords(result.kappa!)).toBe("fair");
  });
  it("is 1 for identical codes and below 0 for systematic disagreement", () => {
    expect(agreement(["a", "b", "a", "b"], ["a", "b", "a", "b"]).kappa).toBe(1);
    expect(agreement(["a", "b", "a", "b"], ["b", "a", "b", "a"]).kappa).toBe(-1);
  });
  it("explains why kappa is undefined", () => {
    expect(agreement(["a", "a"], ["a", "a"])).toMatchObject({ kappa: null, percent: 100 });
    expect(agreement(["a", "a"], ["a", "a"]).kappaNote).toContain("not defined");
    expect(agreement([], [])).toMatchObject({ percent: null, kappa: null });
  });
});
