import { toCsv } from "./csv";
import { marginOfError } from "./stats";

/**
 * Raking (iterative proportional fitting), weight trimming and the Kish design effect.
 *
 * Each respondent has a category index in every dimension, or -1 when the answer is blank or
 * was left out. A respondent with -1 in a dimension is kept and is not adjusted on that
 * dimension; their weight changes only through the dimensions where they have a category.
 */

export interface RakeDimension {
  readonly id: string;
  readonly label: string;
  readonly categoryLabels: readonly string[];
  /** Share of the population in each category. Must be positive overall; it is rescaled to sum to 1. */
  readonly targets: readonly number[];
  /** Category index per respondent, or -1. */
  readonly assign: ArrayLike<number>;
}

export interface RakeOptions {
  readonly maxIterations?: number;
  /** Largest allowed gap between a weighted share and its target, as a proportion. */
  readonly tolerance?: number;
  /** Cap each weight at this multiple of the median weight, then renormalise and rake again. Null leaves weights untrimmed. */
  readonly trimCap?: number | null;
}

export interface FitRow {
  readonly dimension: string;
  readonly category: string;
  readonly target: number;
  readonly unweighted: number;
  readonly weighted: number;
  readonly respondents: number;
}

export interface RakeProblem {
  readonly kind: "empty-category" | "no-respondents" | "bad-targets";
  readonly dimension: string;
  readonly category?: number;
  readonly message: string;
}

export interface TrimReport {
  readonly capMultiple: number;
  readonly cap: number;
  /** Weights held at the cap in the final result. */
  readonly capped: number;
  readonly rounds: number;
  /** False when rounds ran out with weights still over the cap and the cap was applied last. */
  readonly settled: boolean;
}

export type RakeResult =
  | { readonly ok: false; readonly problems: readonly RakeProblem[] }
  | {
      readonly ok: true;
      /** Mean 1, so they sum to the number of respondents. */
      readonly weights: Float64Array;
      readonly converged: boolean;
      readonly iterations: number;
      /** Largest gap between a weighted share and its target after the last step, as a proportion. */
      readonly maxGap: number;
      readonly trim: TrimReport | null;
      readonly fit: readonly FitRow[];
    };

const sum = (values: ArrayLike<number>): number => { let total = 0; for (let index = 0; index < values.length; index++) total += values[index]!; return total; };

function normalised(targets: readonly number[]): number[] | null {
  if (targets.some((value) => !Number.isFinite(value) || value < 0)) return null;
  const total = sum(targets);
  return total > 0 ? targets.map((value) => value / total) : null;
}

/** Checks everything that would make raking impossible, before any weight moves. */
export function checkRake(n: number, dimensions: readonly RakeDimension[]): RakeProblem[] {
  const problems: RakeProblem[] = [];
  for (const dimension of dimensions) {
    const targets = normalised(dimension.targets);
    if (!targets) { problems.push({ kind: "bad-targets", dimension: dimension.id, message: `${dimension.label}: the targets are missing, negative or all zero.` }); continue; }
    const counts = Array<number>(targets.length).fill(0);
    for (let index = 0; index < n; index++) { const category = dimension.assign[index]!; if (category >= 0) counts[category]!++; }
    if (sum(counts) === 0) { problems.push({ kind: "no-respondents", dimension: dimension.id, message: `${dimension.label}: no respondent has a usable answer here.` }); continue; }
    targets.forEach((target, category) => {
      if (target > 0 && counts[category] === 0) problems.push({ kind: "empty-category", dimension: dimension.id, category, message: `${dimension.label}: nobody answered "${dimension.categoryLabels[category]}", which is ${(target * 100).toFixed(1)}% of the target. A weight cannot be made for people who are not in the sample.` });
    });
  }
  return problems;
}

/** Weighted share of each category among the respondents who have one in this dimension. */
function shares(dimension: RakeDimension, weights: ArrayLike<number>, n: number): { totals: number[]; observed: number } {
  const totals = Array<number>(dimension.targets.length).fill(0);
  for (let index = 0; index < n; index++) { const category = dimension.assign[index]!; if (category >= 0) totals[category]! += weights[index]!; }
  return { totals, observed: sum(totals) };
}

function maxGapOf(dimensions: readonly { dimension: RakeDimension; targets: number[] }[], weights: ArrayLike<number>, n: number): number {
  let gap = 0;
  for (const { dimension, targets } of dimensions) {
    const { totals, observed } = shares(dimension, weights, n);
    if (observed <= 0) continue;
    totals.forEach((total, category) => { gap = Math.max(gap, Math.abs(total / observed - targets[category]!)); });
  }
  return gap;
}

function rakeOnce(weights: Float64Array, dimensions: readonly { dimension: RakeDimension; targets: number[] }[], n: number, maxIterations: number, tolerance: number): { iterations: number; converged: boolean } {
  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    for (const { dimension, targets } of dimensions) {
      const { totals, observed } = shares(dimension, weights, n);
      const factors = totals.map((total, category) => (total > 0 ? (targets[category]! * observed) / total : 1));
      for (let index = 0; index < n; index++) { const category = dimension.assign[index]!; if (category >= 0) weights[index]! *= factors[category]!; }
    }
    if (maxGapOf(dimensions, weights, n) < tolerance) return { iterations: iteration, converged: true };
  }
  return { iterations: maxIterations, converged: false };
}

const scaleToMeanOne = (weights: Float64Array): void => {
  const total = sum(weights);
  if (total > 0) { const factor = weights.length / total; for (let index = 0; index < weights.length; index++) weights[index]! *= factor; }
};

export function median(values: ArrayLike<number>): number {
  const sorted = Array.from(values).sort((left, right) => left - right);
  if (sorted.length === 0) return NaN;
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

const MAX_TRIM_ROUNDS = 25;

export function rake(n: number, dimensions: readonly RakeDimension[], options: RakeOptions = {}): RakeResult {
  const { maxIterations = 200, tolerance = 1e-6, trimCap = null } = options;
  const problems = checkRake(n, dimensions);
  if (problems.length > 0) return { ok: false, problems };
  const prepared = dimensions.map((dimension) => ({ dimension, targets: normalised(dimension.targets)! }));
  const weights = new Float64Array(n).fill(1);
  let { iterations, converged } = rakeOnce(weights, prepared, n, maxIterations, tolerance);
  scaleToMeanOne(weights);

  let trim: TrimReport | null = null;
  if (trimCap !== null && n > 0 && prepared.length > 0) {
    let rounds = 0;
    const limit = () => trimCap * median(Array.from(weights).filter((weight) => weight > 0));
    const over = () => { const cap = limit(); return weights.some((weight) => weight > cap * (1 + 1e-9)); };
    const holdCap = () => { const cap = limit(); for (let index = 0; index < n; index++) if (weights[index]! > cap) weights[index] = cap; scaleToMeanOne(weights); };
    for (; rounds < MAX_TRIM_ROUNDS && over(); rounds++) {
      holdCap();
      const again = rakeOnce(weights, prepared, n, maxIterations, tolerance);
      iterations += again.iterations;
      converged = again.converged;
      scaleToMeanOne(weights);
    }
    // Rounds ran out with weights back over the cap: hold the cap last, so the stated cap is always true,
    // and report the fit that results.
    const settled = !over();
    if (!settled) { holdCap(); converged = false; }
    const cap = limit();
    trim = { capMultiple: trimCap, cap, capped: weights.filter((weight) => Math.abs(weight - cap) <= cap * 1e-9).length, rounds, settled };
  }

  const fit: FitRow[] = [];
  for (const { dimension, targets } of prepared) {
    const { totals, observed } = shares(dimension, weights, n);
    const counts = Array<number>(targets.length).fill(0);
    for (let index = 0; index < n; index++) { const category = dimension.assign[index]!; if (category >= 0) counts[category]!++; }
    const answered = sum(counts);
    targets.forEach((target, category) => fit.push({ dimension: dimension.id, category: dimension.categoryLabels[category]!, target, unweighted: counts[category]! / answered, weighted: observed > 0 ? totals[category]! / observed : NaN, respondents: counts[category]! }));
  }
  return { ok: true, weights, converged, iterations, maxGap: maxGapOf(prepared, weights, n), trim, fit };
}

export interface Kish {
  readonly n: number;
  /** (Σw)² / Σw². */
  readonly effectiveN: number;
  /** n / effective n: how much the weights inflate variance. It ignores clustering and any effect specific to one question. */
  readonly deff: number;
  readonly maxOverMedian: number;
}

export function kish(weights: ArrayLike<number>): Kish {
  const n = weights.length;
  let total = 0, squares = 0, max = 0;
  for (let index = 0; index < n; index++) { const weight = weights[index]!; total += weight; squares += weight * weight; max = Math.max(max, weight); }
  if (n === 0 || squares === 0) return { n, effectiveN: NaN, deff: NaN, maxOverMedian: NaN };
  const effectiveN = (total * total) / squares;
  const positive = Array.from(weights).filter((weight) => weight > 0);
  return { n, effectiveN, deff: n / effectiveN, maxOverMedian: max / median(positive) };
}

/** Margin for a random sample of the weighted size: it uses the Kish design effect and nothing else. */
export const weightedMargin = (weights: ArrayLike<number>, confidence = 0.95): number => { const { n, deff } = kish(weights); return marginOfError({ n, deff, confidence }); };

// ----- Toplines and crosstabs -----

export const MIN_COLUMN_BASE = 30;
export const MAX_CATEGORIES = 40;

const clean = (value: string): string => value.trim().replace(/\s+/g, " ");
const keyOf = (value: string): string => clean(value).toLocaleLowerCase("en-US");

export interface ToplineRow {
  readonly label: string;
  readonly n: number;
  readonly unweightedPercent: number;
  readonly weightedPercent: number;
}
export type Topline =
  | { readonly ok: true; readonly question: string; readonly answered: number; readonly blank: number; readonly rows: readonly ToplineRow[] }
  | { readonly ok: false; readonly question: string; readonly reason: string };

/** Categories of one column in order of weighted share. Blank cells are counted apart and never become a category or a zero. */
export function topline(question: string, values: readonly string[], weights: ArrayLike<number>): Topline {
  const groups = new Map<string, { label: string; n: number; weight: number }>();
  let blank = 0, answered = 0, answeredWeight = 0;
  values.forEach((raw, index) => {
    const label = clean(raw);
    if (label === "") { blank++; return; }
    const group = groups.get(keyOf(label)) ?? { label, n: 0, weight: 0 };
    group.n++; group.weight += weights[index]!;
    groups.set(keyOf(label), group);
    answered++; answeredWeight += weights[index]!;
  });
  if (answered === 0) return { ok: false, question, reason: "Every answer to this question is blank." };
  if (groups.size > MAX_CATEGORIES) return { ok: false, question, reason: `${groups.size} different answers: this looks like free text. Use the open-ended coder, or recode the column into categories first.` };
  const rows = [...groups.values()].sort((left, right) => right.weight - left.weight || left.label.localeCompare(right.label)).map((group) => ({ label: group.label, n: group.n, unweightedPercent: (group.n / answered) * 100, weightedPercent: (group.weight / answeredWeight) * 100 }));
  return { ok: true, question, answered, blank, rows };
}

export interface CrosstabColumn {
  readonly label: string;
  /** Respondents who answered both questions. */
  readonly n: number;
  readonly effectiveN: number;
  /** Margin for a random sample of the column's effective size, in points. */
  readonly marginPoints: number;
  /** Null when the column has fewer than the minimum respondents. */
  readonly percents: readonly (number | null)[]
  readonly counts: readonly number[];
  readonly suppressed: boolean;
}
export type Crosstab =
  | { readonly ok: true; readonly question: string; readonly banner: string; readonly rowLabels: readonly string[]; readonly columns: readonly CrosstabColumn[]; readonly minimumBase: number }
  | { readonly ok: false; readonly question: string; readonly banner: string; readonly reason: string };

/** Column percentages of `rows` within each category of `columns`, weighted. A column under the minimum base shows counts and no percentage. */
export function crosstab(question: string, banner: string, rowValues: readonly string[], columnValues: readonly string[], weights: ArrayLike<number>, minimumBase = MIN_COLUMN_BASE, columnOrder: readonly string[] = []): Crosstab {
  const rowTotals = new Map<string, { label: string; weight: number }>(), columnTotals = new Map<string, { label: string; weight: number }>();
  const cells = new Map<string, { n: number; weight: number }>();
  rowValues.forEach((rawRow, index) => {
    const row = clean(rawRow), column = clean(columnValues[index] ?? "");
    if (row === "" || column === "") return;
    const weight = weights[index]!;
    const r = rowTotals.get(keyOf(row)) ?? { label: row, weight: 0 }; r.weight += weight; rowTotals.set(keyOf(row), r);
    const c = columnTotals.get(keyOf(column)) ?? { label: column, weight: 0 }; c.weight += weight; columnTotals.set(keyOf(column), c);
    const cell = cells.get(`${keyOf(row)}\u0000${keyOf(column)}`) ?? { n: 0, weight: 0 }; cell.n++; cell.weight += weight; cells.set(`${keyOf(row)}\u0000${keyOf(column)}`, cell);
  });
  if (rowTotals.size === 0) return { ok: false, question, banner, reason: "No respondent answered both questions." };
  if (rowTotals.size > MAX_CATEGORIES || columnTotals.size > 12) return { ok: false, question, banner, reason: `Too many categories to cross (${rowTotals.size} rows by ${columnTotals.size} columns). Recode into fewer groups.` };
  const order = columnOrder.map(keyOf);
  const columnKeys = [...columnTotals.keys()].sort((left, right) => { const a = order.indexOf(left), b = order.indexOf(right); return a !== b && a >= 0 && b >= 0 ? a - b : a >= 0 ? -1 : b >= 0 ? 1 : left.localeCompare(right); });
  const rowKeys = [...rowTotals.entries()].sort(([, left], [, right]) => right.weight - left.weight || left.label.localeCompare(right.label)).map(([key]) => key);
  const columns = columnKeys.map((columnKey): CrosstabColumn => {
    const counts = rowKeys.map((rowKey) => cells.get(`${rowKey}\u0000${columnKey}`)?.n ?? 0);
    const n = sum(counts);
    const columnWeights: number[] = [];
    rowValues.forEach((rawRow, index) => { if (clean(rawRow) !== "" && keyOf(columnValues[index] ?? "") === columnKey) columnWeights.push(weights[index]!); });
    const { effectiveN, deff } = kish(columnWeights);
    const base = columnTotals.get(columnKey)!.weight;
    const suppressed = n < minimumBase;
    return { label: columnTotals.get(columnKey)!.label, n, effectiveN, marginPoints: marginOfError({ n, deff }) * 100, counts, suppressed, percents: rowKeys.map((rowKey) => (suppressed ? null : ((cells.get(`${rowKey}\u0000${columnKey}`)?.weight ?? 0) / base) * 100)) };
  });
  return { ok: true, question, banner, rowLabels: rowKeys.map((key) => rowTotals.get(key)!.label), columns, minimumBase };
}

// ----- Downloads -----

const pct = (value: number): string => `${value.toFixed(1)}%`;

export function toplinesMarkdown(toplines: readonly Topline[], context: { n: number; effectiveN: number | null; weighted: boolean }): string {
  const lines = ["# Toplines", "", `Respondents: ${context.n}. ${context.weighted && context.effectiveN !== null ? `Weighted; effective sample size ${context.effectiveN.toFixed(0)}.` : "Unweighted."} Blank answers are left out of each question's percentages and counted below its table.`, ""];
  for (const item of toplines) {
    lines.push(`## ${item.question}`, "");
    if (!item.ok) { lines.push(`Not tabulated: ${item.reason}`, ""); continue; }
    lines.push("| Answer | n | Unweighted % | Weighted % |", "| --- | ---: | ---: | ---: |");
    for (const row of item.rows) lines.push(`| ${row.label.replace(/\|/g, "\\|")} | ${row.n} | ${pct(row.unweightedPercent)} | ${pct(row.weightedPercent)} |`);
    lines.push("", `Answered: ${item.answered}. Blank: ${item.blank} (not in the percentages).`, "");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function toplinesCsv(toplines: readonly Topline[]): string {
  const rows: (string | number)[][] = [["question", "answer", "n", "unweighted_percent", "weighted_percent", "answered", "blank", "note"]];
  for (const item of toplines) {
    if (!item.ok) { rows.push([item.question, "", "", "", "", "", "", `Not tabulated: ${item.reason}`]); continue; }
    for (const row of item.rows) rows.push([item.question, row.label, row.n, row.unweightedPercent.toFixed(2), row.weightedPercent.toFixed(2), item.answered, item.blank, ""]);
  }
  return toCsv(rows);
}

export function crosstabCsv(table: Crosstab): string {
  if (!table.ok) return toCsv([["question", "banner", "note"], [table.question, table.banner, `Not tabulated: ${table.reason}`]]);
  const rows: (string | number)[][] = [["answer", ...table.columns.map((column) => column.label)]];
  table.rowLabels.forEach((label, index) => rows.push([label, ...table.columns.map((column) => (column.percents[index] === null ? `n<${table.minimumBase}` : column.percents[index]!.toFixed(2)))]));
  rows.push(["Respondents (unweighted n)", ...table.columns.map((column) => column.n)]);
  return toCsv(rows);
}

/** The loaded file with a weight column added. The name is changed if the file already has one. */
export function weightedCsv(headers: readonly string[], rows: readonly (readonly string[])[], weights: ArrayLike<number>): string {
  let name = "weight";
  while (headers.includes(name)) name = `poll_${name}`;
  return toCsv([[...headers, name], ...rows.map((row, index) => [...row, weights[index]!.toFixed(6)])]);
}
