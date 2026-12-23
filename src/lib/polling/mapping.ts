import type { Table } from "./csv";
import { AGE_CATEGORIES, type DimensionId } from "./targets";

/**
 * Turning the raw values in a column into the target categories used for weighting.
 * Suggestions are only a starting point: the user sees every mapping and can change it.
 */

export const LEAVE_OUT = "leave_out";
export type Mapping = Readonly<Record<string, string>>;

export const normaliseValue = (value: string): string => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");

export interface DistinctValue {
  /** First spelling seen. */
  readonly label: string;
  readonly key: string;
  readonly count: number;
}

export const MAX_DISTINCT_VALUES = 100;

/** Distinct non-blank values of a column with how often each appears, most common first. */
export function distinctValues(table: Table, column: number): DistinctValue[] {
  const found = new Map<string, { label: string; count: number }>();
  for (const row of table.rows) {
    const raw = (row[column] ?? "").trim();
    if (raw === "") continue;
    const key = normaliseValue(raw);
    const entry = found.get(key);
    if (entry) entry.count++; else found.set(key, { label: raw.replace(/\s+/g, " "), count: 1 });
  }
  return [...found].map(([key, { label, count }]) => ({ key, label, count })).sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}

/** The age band for a whole number of years, or null under 18 or over 120. */
export function ageBandFor(years: number): string | null {
  if (!Number.isFinite(years) || years < 18 || years > 120) return null;
  return years < 30 ? "18-29" : years < 45 ? "30-44" : years < 65 ? "45-64" : "65+";
}

function suggestAge(key: string): string {
  const numbers = key.match(/\d+/g)?.map(Number) ?? [];
  if (numbers.length === 0) return LEAVE_OUT;
  if (/\+|and (over|older|up)|or (over|older)|plus/.test(key) && numbers.length === 1) return numbers[0]! >= 65 ? "65+" : LEAVE_OUT;
  if (numbers.length === 1) return ageBandFor(numbers[0]!) ?? LEAVE_OUT;
  const [low, high] = [numbers[0]!, numbers[1]!];
  // A published range maps to a band only when the whole range sits inside one.
  const bands = [[18, 29, "18-29"], [30, 44, "30-44"], [45, 64, "45-64"], [65, 120, "65+"]] as const;
  return bands.find(([from, to]) => low >= from && high <= to)?.[2] ?? LEAVE_OUT;
}

/** The target category a raw value most likely means, or `leave_out` when it is unclear. */
export function suggestCategory(dimension: DimensionId, rawValue: string): string {
  const key = normaliseValue(rawValue);
  if (dimension === "sex") {
    if (/^(m|male|man|men|boy)$/.test(key)) return "male";
    if (/^(f|female|woman|women|girl)$/.test(key)) return "female";
    return LEAVE_OUT;
  }
  if (dimension === "age") return suggestAge(key);
  if (dimension === "education") {
    if (/less than (a )?high school|no (high school|hs|diploma)|some high school|did not (finish|complete)|eighth|8th|grade school|elementary/.test(key)) return "lessThanHighSchool";
    if (/bachelor|college grad|four.year|4.year|graduate (degree|school)|grad school|master|doctor|phd|professional (degree|school)|post.?grad|law degree|\bba\b|\bbs\b|\bma\b|\bmba\b/.test(key)) return "bachelorsOrHigher";
    if (/some college|associate|two.year|2.year|technical|vocational|trade school|community college/.test(key)) return "someCollege";
    if (/high school|hs grad|\bged\b|diploma|equivalent/.test(key)) return "highSchool";
    return LEAVE_OUT;
  }
  // "White, not Hispanic" names a race; the phrase must not count as Hispanic.
  const text = key.replace(/\b(not|non)[ -]?(hispanic|latino|latina|latinx)\b( or (latino|latina|latinx|spanish))?/g, " ");
  if (/hispanic|latin|spanish/.test(text)) return "hispanic";
  if (/white|caucasian/.test(text)) return "white";
  if (/black|african/.test(text)) return "black";
  if (/asian/.test(text)) return "asian";
  if (/other|mixed|multi|two or more|native|indian|pacific|islander|alaska|more than one/.test(text)) return "other";
  return LEAVE_OUT;
}

export function suggestMapping(dimension: DimensionId, values: readonly DistinctValue[]): Mapping {
  return Object.fromEntries(values.map((value) => [value.key, suggestCategory(dimension, value.label)]));
}

/** True when nearly every filled cell is a whole number, so ages can be put in bands by value. */
export function looksLikeYears(values: readonly DistinctValue[]): boolean {
  const total = values.reduce((sum, value) => sum + value.count, 0);
  const numeric = values.filter((value) => /^\d{1,3}$/.test(value.key)).reduce((sum, value) => sum + value.count, 0);
  return total > 0 && numeric / total >= 0.9;
}

export interface Assigned {
  /** Index into `categoryIds`, or -1. */
  readonly assign: Int16Array;
  /** Blank cells. */
  readonly blank: number;
  /** Values mapped to "leave out", or values with no mapping. */
  readonly leftOut: number;
  readonly counts: readonly number[];
}

/**
 * Applies a mapping to a column. `resolve` follows merges, so two raw categories can land in one
 * effective category. A respondent whose value is blank, left out or unmapped gets -1.
 */
export function assignCategories(table: Table, column: number, mapping: Mapping, categoryIds: readonly string[], resolve: (id: string) => string = (id) => id): Assigned {
  const assign = new Int16Array(table.rows.length).fill(-1);
  const counts = Array<number>(categoryIds.length).fill(0);
  let blank = 0, leftOut = 0;
  table.rows.forEach((row, index) => {
    const raw = (row[column] ?? "").trim();
    if (raw === "") { blank++; return; }
    const target = mapping[normaliseValue(raw)];
    const position = target && target !== LEAVE_OUT ? categoryIds.indexOf(resolve(target)) : -1;
    if (position < 0) { leftOut++; return; }
    assign[index] = position;
    counts[position]!++;
  });
  return { assign, blank, leftOut, counts };
}

/** Age bands as the Census names them, for reading a numeric age column. */
export const AGE_BAND_IDS: readonly string[] = AGE_CATEGORIES.map((band) => band.id);
