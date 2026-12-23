/**
 * Poll planning arithmetic. Every function is pure and takes proportions as
 * numbers between 0 and 1. Margins come back as proportions too.
 *
 * A margin here is "the margin for a random sample of this size". It is a
 * calculation, not a measured error: it assumes everyone sampled had the same
 * chance of being chosen and everyone chosen answered. A sample of people who
 * opted in, or one where most people contacted did not respond, has no true
 * margin of error.
 */

/** Inverse of the standard normal CDF (Acklam's rational approximation, relative error under 1.2e-9). */
export function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError("normalQuantile needs 0 < p < 1");
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const low = 0.02425;
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
  }
  if (p > 1 - low) return -normalQuantile(1 - p);
  const q = p - 0.5, r = q * q;
  return ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) / (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1);
}

/** Two-sided critical value, for example 1.96 at 95%. */
export const zForConfidence = (confidence: number): number => normalQuantile(1 - (1 - confidence) / 2);

/**
 * Finite population correction. It is 1 when the population size is unknown or very large,
 * and it only matters when the sample is a noticeable share of the population.
 */
export function finitePopulationCorrection(n: number, population: number | null | undefined): number {
  if (population == null || !(population > 1)) return 1;
  if (n >= population) return 0;
  return Math.sqrt((population - n) / (population - 1));
}

export interface PrecisionInput {
  readonly n: number;
  /** Share answering one way. 0.5 gives the widest margin and is the safe default. */
  readonly p?: number;
  /** Design effect: how much weighting and sample design inflate the variance. 1 means none. */
  readonly deff?: number;
  readonly population?: number | null;
  readonly confidence?: number;
}

/** Margin for a proportion: z × sqrt(deff × p(1−p) / n) × finite population correction. */
export function marginOfError({ n, p = 0.5, deff = 1, population = null, confidence = 0.95 }: PrecisionInput): number {
  if (!(n > 0)) return NaN;
  return zForConfidence(confidence) * Math.sqrt((deff * p * (1 - p)) / n) * finitePopulationCorrection(n, population);
}

/** Completed interviews needed for a chosen margin, rounded up. */
export function sampleSizeForMargin({ margin, p = 0.5, deff = 1, population = null, confidence = 0.95 }: { margin: number; p?: number; deff?: number; population?: number | null; confidence?: number }): number {
  if (!(margin > 0)) return NaN;
  const z = zForConfidence(confidence);
  const infinite = (z * z * deff * p * (1 - p)) / (margin * margin);
  if (population == null || !(population > 1)) return Math.ceil(infinite);
  // Solving margin = z·sqrt(deff·p·q/n)·sqrt((N−n)/(N−1)) for n.
  return Math.ceil((infinite * population) / (infinite + population - 1));
}

/**
 * Margin on the gap between two candidates in the same sample. Their shares move together,
 * so the variance of the difference is (p1 + p2 − (p1 − p2)²) / n, larger than for one share.
 */
export function leadMargin({ n, p1, p2, deff = 1, population = null, confidence = 0.95 }: { n: number; p1: number; p2: number; deff?: number; population?: number | null; confidence?: number }): { lead: number; margin: number } {
  const variance = (p1 + p2 - (p1 - p2) ** 2) / n;
  return { lead: p1 - p2, margin: zForConfidence(confidence) * Math.sqrt(deff * variance) * finitePopulationCorrection(n, population) };
}

/** Margin inside a subgroup that makes up `share` of the sample. Its own n is smaller, so its margin is wider. */
export function subgroupMargin({ n, share, p = 0.5, deff = 1, confidence = 0.95 }: { n: number; share: number; p?: number; deff?: number; confidence?: number }): { n: number; margin: number } {
  const size = n * share;
  return { n: size, margin: marginOfError({ n: size, p, deff, confidence }) };
}

/**
 * Smallest difference between two independent samples (two waves, or two random halves of one
 * sample) that a test at `alpha` would detect with the chosen power: (z(1−α/2) + z(power)) × SE.
 */
export function minimumDetectableDifference({ n1, n2, p = 0.5, deff = 1, alpha = 0.05, power = 0.8 }: { n1: number; n2: number; p?: number; deff?: number; alpha?: number; power?: number }): number {
  if (!(n1 > 0 && n2 > 0)) return NaN;
  return (normalQuantile(1 - alpha / 2) + normalQuantile(power)) * Math.sqrt(deff * p * (1 - p) * (1 / n1 + 1 / n2));
}

/** Kish effective sample size given a design effect. */
export const effectiveSampleSize = (n: number, deff: number): number => n / deff;

/** Records to contact for `completes` interviews, given the share of contacts who are eligible and respond. */
export function recordsToContact({ completes, responseRate, eligibleRate = 1 }: { completes: number; responseRate: number; eligibleRate?: number }): number {
  const yieldRate = responseRate * eligibleRate;
  return yieldRate > 0 ? Math.ceil(completes / yieldRate) : NaN;
}

/** Contacts per day to finish in `days`, or days to finish at `perDay`. */
export const contactsPerDay = (contacts: number, days: number): number => (days > 0 ? Math.ceil(contacts / days) : NaN);
export const daysToFinish = (contacts: number, perDay: number): number => (perDay > 0 ? Math.ceil(contacts / perDay) : NaN);
