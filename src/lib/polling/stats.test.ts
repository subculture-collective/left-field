import { describe, expect, it } from "vitest";

import { contactsPerDay, daysToFinish, effectiveSampleSize, finitePopulationCorrection, leadMargin, marginOfError, minimumDetectableDifference, normalQuantile, recordsToContact, sampleSizeForMargin, subgroupMargin, zForConfidence } from "./stats";

const pts = (value: number) => Math.round(value * 1000) / 10;

describe("normal quantile", () => {
  it("matches table values", () => {
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 5);
    expect(zForConfidence(0.9)).toBeCloseTo(1.644854, 5);
    expect(zForConfidence(0.99)).toBeCloseTo(2.575829, 5);
    expect(normalQuantile(0.8)).toBeCloseTo(0.841621, 5);
    expect(normalQuantile(0.001)).toBeCloseTo(-3.090232, 4);
  });
  it("rejects values outside (0, 1)", () => {
    expect(() => normalQuantile(0)).toThrow();
    expect(() => normalQuantile(1)).toThrow();
  });
});

describe("margin of error", () => {
  it("is ±4.9 points at n = 400 and ±3.1 at n = 1000 (95%, p = 0.5)", () => {
    expect(pts(marginOfError({ n: 400 }))).toBe(4.9);
    expect(pts(marginOfError({ n: 1000 }))).toBe(3.1);
  });
  it("grows with the design effect by its square root", () => {
    expect(marginOfError({ n: 400, deff: 2 })).toBeCloseTo(marginOfError({ n: 400 }) * Math.SQRT2, 10);
  });
  it("is smaller away from 50%", () => {
    expect(marginOfError({ n: 400, p: 0.1 })).toBeLessThan(marginOfError({ n: 400 }));
  });
  it("applies the finite population correction for a small district", () => {
    // 600 of 2,000: sqrt((2000 − 600) / 1999) = 0.8369
    expect(finitePopulationCorrection(600, 2000)).toBeCloseTo(0.83689, 4);
    expect(pts(marginOfError({ n: 600, population: 2000 }))).toBe(3.3);
    expect(pts(marginOfError({ n: 600 }))).toBe(4);
    expect(finitePopulationCorrection(2000, 2000)).toBe(0);
    expect(finitePopulationCorrection(400, null)).toBe(1);
  });
  it("returns NaN, not a number, when n is not positive", () => {
    expect(marginOfError({ n: 0 })).toBeNaN();
  });
});

describe("sample size for a margin", () => {
  it("needs 385 for ±5 and 1,068 for ±3 at 95%", () => {
    expect(sampleSizeForMargin({ margin: 0.05 })).toBe(385);
    expect(sampleSizeForMargin({ margin: 0.03 })).toBe(1068);
  });
  it("shrinks with a finite population and round-trips through the margin", () => {
    const n = sampleSizeForMargin({ margin: 0.05, population: 2000 });
    expect(n).toBe(323);
    expect(marginOfError({ n, population: 2000 })).toBeLessThanOrEqual(0.05);
    expect(marginOfError({ n: n - 1, population: 2000 })).toBeGreaterThan(0.05);
  });
  it("includes the design effect", () => {
    expect(sampleSizeForMargin({ margin: 0.05, deff: 2 })).toBe(769);
  });
});

describe("margin on a lead", () => {
  it("uses (p1 + p2 − (p1 − p2)²) / n", () => {
    const { lead, margin } = leadMargin({ n: 1000, p1: 0.48, p2: 0.44 });
    expect(lead).toBeCloseTo(0.04, 10);
    expect(margin).toBeCloseTo(1.959964 * Math.sqrt((0.48 + 0.44 - 0.04 ** 2) / 1000), 6);
    expect(pts(margin)).toBe(5.9);
  });
  it("is nearly twice the margin of one share when the two are close to even", () => {
    const { margin } = leadMargin({ n: 1000, p1: 0.5, p2: 0.5 });
    expect(margin / marginOfError({ n: 1000 })).toBeCloseTo(2, 10);
  });
});

describe("subgroups", () => {
  it("has a wider margin than the whole sample", () => {
    const sub = subgroupMargin({ n: 1000, share: 0.2 });
    expect(sub.n).toBe(200);
    expect(pts(sub.margin)).toBe(6.9);
  });
});

describe("smallest detectable difference", () => {
  it("is 6.3 points between two samples of 1,000 at 80% power and 5% two-sided", () => {
    expect(pts(minimumDetectableDifference({ n1: 1000, n2: 1000 }))).toBe(6.3);
  });
  it("is wider for split halves of one 1,000 sample", () => {
    expect(pts(minimumDetectableDifference({ n1: 500, n2: 500 }))).toBe(8.9);
  });
});

describe("contact planning", () => {
  it("scales completes by response and eligibility", () => {
    expect(recordsToContact({ completes: 400, responseRate: 0.05 })).toBe(8000);
    expect(recordsToContact({ completes: 400, responseRate: 0.05, eligibleRate: 0.8 })).toBe(10000);
    expect(recordsToContact({ completes: 400, responseRate: 0 })).toBeNaN();
  });
  it("converts between days and contacts per day", () => {
    expect(contactsPerDay(8000, 7)).toBe(1143);
    expect(daysToFinish(8000, 1000)).toBe(8);
    expect(daysToFinish(8000, 0)).toBeNaN();
  });
  it("gives the effective sample size", () => {
    expect(effectiveSampleSize(1000, 1.5)).toBeCloseTo(666.67, 2);
  });
});
