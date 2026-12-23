"use client";

import { useMemo, useState } from "react";

import { analyze, type Analysis, type DimensionSetup } from "@/lib/polling/analysis";
import { readTable, type Table } from "@/lib/polling/csv";
import { distinctValues, LEAVE_OUT, suggestMapping, type Mapping } from "@/lib/polling/mapping";
import { DIMENSION_META, DIMENSION_ORDER, percentagesOf, type DimensionId, type TargetSet } from "@/lib/polling/targets";

/**
 * Everything about the loaded file and the weighting set-up. The respondent rows live only in this
 * hook's memory: they are never written to storage and never sent anywhere.
 */

export interface DimensionState {
  enabled: boolean;
  column: string | null;
  mapping: Mapping;
  merges: Record<string, string>;
}
const emptyDimension = (): DimensionState => ({ enabled: true, column: null, mapping: {}, merges: {} });
const emptyDimensions = (): Record<DimensionId, DimensionState> => ({ sex: emptyDimension(), age: emptyDimension(), education: emptyDimension(), race: emptyDimension() });

const COLUMN_GUESS: Readonly<Record<DimensionId, RegExp>> = {
  sex: /(^|[^a-z])(sex|gender)([^a-z]|$)/i,
  age: /(^|[^a-z])age([^a-z]|$)/i,
  education: /educ|schooling|degree/i,
  race: /race|ethnic|hispanic/i,
};

export const MANUAL_KEY = "manual";

type Edits = Record<string, Partial<Record<DimensionId, Record<string, string>>>>;

/** The text shown in a target box: what the user typed, else the Census share, else blank. */
function targetTextFor(edits: Edits, sourceKey: string, set: TargetSet | null, dimension: DimensionId, category: string): string {
  const typed = edits[sourceKey]?.[dimension]?.[category];
  if (typed !== undefined) return typed;
  const target = set?.dimensions.find((candidate) => candidate.id === dimension);
  const shares = target ? percentagesOf(target) : null;
  const position = target?.categories.findIndex((candidate) => candidate.id === category) ?? -1;
  return shares && position >= 0 ? shares[position]!.toFixed(2) : "";
}

function buildSetups(dimensions: Record<DimensionId, DimensionState>, edits: Edits, sourceKey: string, set: TargetSet | null): DimensionSetup[] {
  return DIMENSION_ORDER.map((id) => {
    const meta = DIMENSION_META[id], state = dimensions[id];
    const targetPercent = Object.fromEntries(meta.categories.map((category) => {
      const text = targetTextFor(edits, sourceKey, set, id, category.id).trim();
      const value = text === "" ? NaN : Number(text);
      return [category.id, Number.isFinite(value) && value >= 0 ? value : null];
    }));
    return { id, label: meta.label, categories: meta.categories, enabled: state.enabled, column: state.column, mapping: state.mapping, merges: state.merges, targetPercent };
  });
}
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export function useWeighting(initial: TargetSet | null, states: readonly TargetSet[], trimOn: boolean, trimCap: number) {
  const [table, setTable] = useState<Table | null>(null);
  const [fileName, setFileName] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sourceKey, setSourceKey] = useState<string>(initial?.key ?? MANUAL_KEY);
  const [edits, setEdits] = useState<Edits>({});
  const [dimensions, setDimensions] = useState<Record<DimensionId, DimensionState>>(emptyDimensions);
  const [questions, setQuestions] = useState<string[]>([]);
  const [banner, setBanner] = useState("");

  const sources = useMemo(() => (initial ? [initial, ...states.filter((state) => state.key !== initial.key)] : [...states]), [initial, states]);
  const targetSet = sources.find((source) => source.key === sourceKey) ?? null;

  const targetText = (dimension: DimensionId, category: string): string => targetTextFor(edits, sourceKey, targetSet, dimension, category);
  const edited = (dimension: DimensionId): boolean => Object.keys(edits[sourceKey]?.[dimension] ?? {}).length > 0;
  const setups = useMemo(() => buildSetups(dimensions, edits, sourceKey, targetSet), [dimensions, edits, sourceKey, targetSet]);
  const analysis: Analysis | null = useMemo(() => (table ? analyze(table, setups, trimOn ? trimCap : null) : null), [table, setups, trimOn, trimCap]);

  const patch = (id: DimensionId, change: Partial<DimensionState>) => setDimensions((current) => ({ ...current, [id]: { ...current[id], ...change } }));

  function load(text: string, name: string) {
    const next = readTable(text);
    if (next.headers.length === 0 || next.rows.length === 0) { setLoadError("No rows were found. The first line must be the column names, with one respondent on each line below it."); return; }
    setLoadError(null);
    setQuestions([]);
    setBanner("");
    setTable(next);
    setFileName(name);
    const guessed = emptyDimensions();
    for (const id of DIMENSION_ORDER) {
      const column = next.headers.find((header) => COLUMN_GUESS[id].test(header)) ?? null;
      if (column) guessed[id] = { enabled: true, column, mapping: suggestMapping(id, distinctValues(next, next.headers.indexOf(column))), merges: {} };
    }
    setDimensions(guessed);
  }

  return {
    table, fileName, loadError, analysis, setups, dimensions, sources, targetSet, sourceKey, edited, targetText,
    loadText: load,
    async loadFile(file: File) {
      if (file.size > MAX_FILE_BYTES) { setLoadError("This file is over 25 MB. Remove columns you do not need, or split it."); return; }
      try { load(await file.text(), file.name); } catch { setLoadError("The file could not be read."); }
    },
    questions, banner,
    setQuestion(column: string, on: boolean) { setQuestions((current) => (on ? [...current.filter((name) => name !== column), column] : current.filter((name) => name !== column))); },
    setBanner,
    clear() { setQuestions([]); setBanner(""); setTable(null); setFileName(""); setLoadError(null); setDimensions(emptyDimensions()); },
    setSource(key: string) { setSourceKey(key); setDimensions((current) => Object.fromEntries(DIMENSION_ORDER.map((id) => [id, { ...current[id], merges: {} }])) as Record<DimensionId, DimensionState>); },
    setTarget(dimension: DimensionId, category: string, text: string) { setEdits((current) => ({ ...current, [sourceKey]: { ...current[sourceKey], [dimension]: { ...current[sourceKey]?.[dimension], [category]: text } } })); },
    resetTargets(dimension: DimensionId) { setEdits((current) => ({ ...current, [sourceKey]: { ...current[sourceKey], [dimension]: {} } })); },
    setEnabled(id: DimensionId, enabled: boolean) { patch(id, { enabled }); },
    setColumn(id: DimensionId, column: string | null) {
      if (!table || column === null) { patch(id, { column: null, mapping: {}, merges: {} }); return; }
      patch(id, { column, mapping: suggestMapping(id, distinctValues(table, table.headers.indexOf(column))), merges: {} });
    },
    setMapping(id: DimensionId, key: string, category: string) { setDimensions((current) => ({ ...current, [id]: { ...current[id], mapping: { ...current[id].mapping, [key]: category } } })); },
    merge(id: DimensionId, from: string, into: string) { setDimensions((current) => ({ ...current, [id]: { ...current[id], merges: { ...current[id].merges, [from]: into } } })); },
    unmerge(id: DimensionId, from: string) { setDimensions((current) => { const { [from]: removed, ...rest } = current[id].merges; void removed; return { ...current, [id]: { ...current[id], merges: rest } }; }); },
    LEAVE_OUT,
  };
}
export type Weighting = ReturnType<typeof useWeighting>;
