import type { Table } from "./csv";
import { assignCategories, type Mapping } from "./mapping";
import type { DimensionId } from "./targets";
import { kish, rake, type Kish, type RakeDimension, type RakeProblem, type RakeResult } from "./weighting";
import { marginOfError } from "./stats";

/**
 * Takes a loaded table, the column and value mappings for each weighting dimension, and the
 * target percentages, and returns weights or the reasons there are none.
 */

export interface DimensionSetup {
  readonly id: DimensionId;
  readonly label: string;
  /** Categories in the order neighbours should be read. */
  readonly categories: readonly { readonly id: string; readonly label: string }[];
  readonly enabled: boolean;
  /** Header of the mapped column, or null. */
  readonly column: string | null;
  readonly mapping: Mapping;
  /** Category id merged into another category id. */
  readonly merges: Readonly<Record<string, string>>;
  /** Target percentage per category id; null or missing is blank. */
  readonly targetPercent: Readonly<Record<string, number | null | undefined>>;
}

export interface EffectiveCategory {
  /** The category id every member of the group resolves to. */
  readonly id: string;
  readonly ids: readonly string[];
  readonly label: string;
  /** Percent, or null when any member's target is blank. */
  readonly target: number | null;
  readonly respondents: number;
}

export interface DimensionReport {
  readonly id: DimensionId;
  readonly label: string;
  readonly status: "used" | "skipped" | "blocked";
  /** Why the dimension is skipped or blocked. */
  readonly reason: string | null;
  readonly column: string | null;
  /** Blank cells: the respondent is kept and not adjusted on this dimension. */
  readonly blank: number;
  /** Values mapped to "leave out": kept, and not adjusted on this dimension. */
  readonly leftOut: number;
  readonly answered: number;
  readonly categories: readonly EffectiveCategory[];
  /** Positions in `categories` that have a target and no respondents. */
  readonly emptyCategories: readonly number[];
}

export type Analysis =
  | {
      readonly kind: "weighted" | "unweighted";
      readonly n: number;
      readonly weights: Float64Array;
      readonly kish: Kish;
      /** Margin for a random sample of the effective size, in percentage points. */
      readonly marginPoints: number;
      readonly rake: Extract<RakeResult, { ok: true }> | null;
      readonly reports: readonly DimensionReport[];
    }
  | { readonly kind: "blocked"; readonly n: number; readonly reports: readonly DimensionReport[]; readonly problems: readonly RakeProblem[] };

/** Follows merges to the category a value finally belongs to. A merge cycle stops where it started. */
export function resolveMerge(merges: Readonly<Record<string, string>>, id: string): string {
  const seen = new Set<string>();
  let current = id;
  while (merges[current] && !seen.has(current)) { seen.add(current); current = merges[current]!; }
  return current;
}

export function effectiveCategories(setup: Pick<DimensionSetup, "categories" | "merges" | "targetPercent">): EffectiveCategory[] {
  const groups = new Map<string, string[]>();
  for (const category of setup.categories) {
    const root = resolveMerge(setup.merges, category.id);
    groups.set(root, [...(groups.get(root) ?? []), category.id]);
  }
  return [...groups].map(([root, ids]) => {
    const ordered = setup.categories.filter((category) => ids.includes(category.id));
    const targets = ordered.map((category) => setup.targetPercent[category.id]);
    return {
      // The id every member resolves to, so a mapped value can be found by it.
      id: root,
      ids: ordered.map((category) => category.id),
      label: ordered.map((category) => category.label).join(" + "),
      target: targets.every((target) => typeof target === "number" && Number.isFinite(target)) ? targets.reduce<number>((total, target) => total + (target as number), 0) : null,
      respondents: 0,
    };
  });
}

/** Positions of the categories `index` may be merged into: its neighbours for ordered scales, any other for race. */
export function mergeCandidates(id: DimensionId, count: number, index: number): number[] {
  if (count < 3) return [];
  if (id === "race") return Array.from({ length: count }, (_, position) => position).filter((position) => position !== index);
  return [index - 1, index + 1].filter((position) => position >= 0 && position < count);
}

export function analyze(table: Table, setups: readonly DimensionSetup[], trimCap: number | null): Analysis {
  const n = table.rows.length;
  const reports: DimensionReport[] = [];
  const dimensions: RakeDimension[] = [];
  const reportIndex: number[] = [];
  const blocked: RakeProblem[] = [];

  for (const setup of setups) {
    const base = { id: setup.id, label: setup.label, column: setup.column, blank: 0, leftOut: 0, answered: 0, emptyCategories: [] as number[] };
    const column = setup.column === null ? -1 : table.headers.indexOf(setup.column);
    const skip = (reason: string, extra: Partial<DimensionReport> = {}): void => { reports.push({ ...base, status: "skipped", reason, categories: effectiveCategories(setup), ...extra }); };
    if (!setup.enabled) { skip("Not used."); continue; }
    if (column < 0) { skip(setup.column === null ? "No column chosen." : `The column "${setup.column}" is not in this file.`); continue; }
    const categories = effectiveCategories(setup);
    const targets = categories.map((category) => category.target);
    if (targets.every((target) => target === null)) { skip("No target percentages entered."); continue; }
    if (targets.some((target) => target === null)) {
      const names = categories.filter((category) => category.target === null).map((category) => `"${category.label}"`).join(", ");
      const message = `${setup.label}: the target for ${names} is blank. Enter a percentage for every category, or merge it into a neighbour.`;
      reports.push({ ...base, status: "blocked", reason: message, categories });
      blocked.push({ kind: "bad-targets", dimension: setup.id, message });
      continue;
    }
    const ids = categories.map((category) => category.id);
    const assigned = assignCategories(table, column, setup.mapping, ids, (id) => resolveMerge(setup.merges, id));
    const filled: EffectiveCategory[] = categories.map((category, position) => ({ ...category, respondents: assigned.counts[position]! }));
    const rakeDimension: RakeDimension = { id: setup.id, label: setup.label, categoryLabels: filled.map((category) => category.label), targets: filled.map((category) => category.target!), assign: assigned.assign };
    reportIndex.push(reports.length);
    reports.push({ ...base, status: "used", reason: null, blank: assigned.blank, leftOut: assigned.leftOut, answered: n - assigned.blank - assigned.leftOut, categories: filled, emptyCategories: [] });
    dimensions.push(rakeDimension);
  }

  const result = rake(n, dimensions, { trimCap });
  if (!result.ok) {
    const problems = result.problems;
    for (const problem of problems) {
      const slot = dimensions.findIndex((dimension) => dimension.id === problem.dimension);
      if (slot < 0) continue;
      const position = reportIndex[slot]!, report = reports[position]!;
      reports[position] = { ...report, status: "blocked", reason: problem.message, emptyCategories: problem.kind === "empty-category" && problem.category !== undefined ? [...report.emptyCategories, problem.category] : report.emptyCategories };
    }
    return { kind: "blocked", n, reports, problems: [...blocked, ...problems] };
  }
  if (blocked.length > 0) return { kind: "blocked", n, reports, problems: blocked };

  const weights = dimensions.length > 0 ? result.weights : new Float64Array(n).fill(1);
  const summary = kish(weights);
  return { kind: dimensions.length > 0 ? "weighted" : "unweighted", n, weights, kish: summary, marginPoints: n > 0 ? marginOfError({ n, deff: summary.deff }) * 100 : NaN, rake: result, reports };
}
