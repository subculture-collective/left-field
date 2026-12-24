"use client";

import { useCallback, useMemo, useState } from "react";

import type { MethodsFacts, MethodsInputs } from "@/lib/polling/methods";
import { wordingForMethods, type Draft } from "@/lib/polling/questionnaire";
import type { Theme } from "@/lib/polling/coding";
import type { TargetSet } from "@/lib/polling/targets";

import { CodingPanel } from "./CodingPanel";
import { MethodsPanel } from "./MethodsPanel";
import { DEFAULT_DRAFT, DEFAULT_SETTINGS, sanitiseDraft, sanitiseSettings, STORAGE_KEYS, type PlannerSettings, type Settings } from "./model";
import { PlannerPanel, type SubgroupShares } from "./PlannerPanel";
import { QuestionnairePanel } from "./QuestionnairePanel";
import { useCoding } from "./useCoding";
import { useStoredState } from "./stored";
import { useWeighting, MANUAL_KEY } from "./useWeighting";
import { WeightingPanel } from "./WeightingPanel";

const TABS = [
  { id: "plan", label: "1. Plan" },
  { id: "questions", label: "2. Questionnaire" },
  { id: "weight", label: "3. Weight and report" },
  { id: "open", label: "4. Open-ended answers" },
  { id: "methods", label: "5. Methods statement" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function PollKit({ initial, states, office }: { initial: TargetSet | null; states: readonly TargetSet[]; /** The chosen seat’s office, as a question would name it. */ office?: string }) {
  const [tab, setTab] = useState<TabId>("plan");
  const [settings, setSettings] = useStoredState<Settings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS, sanitiseSettings);
  const [draft, setDraft] = useStoredState<Draft>(STORAGE_KEYS.draft, DEFAULT_DRAFT, sanitiseDraft);
  const trimCap = Number(settings.trimCap);
  const w = useWeighting(initial, states, settings.trimOn, Number.isFinite(trimCap) && trimCap > 1 ? trimCap : 5);
  const coding = useCoding();

  const patchPlanner = useCallback((patch: Partial<PlannerSettings>) => setSettings((current) => ({ ...current, planner: { ...current.planner, ...patch } })), [setSettings]);
  const patchMethods = useCallback((patch: Partial<MethodsInputs>) => setSettings((current) => ({ ...current, methods: { ...current.methods, ...patch } })), [setSettings]);
  const setThemes = useCallback((themes: Theme[]) => setSettings((current) => ({ ...current, themes })), [setSettings]);

  const subgroups = useMemo<SubgroupShares[]>(() => w.setups.flatMap((setup) => {
    const total = setup.categories.reduce((sum, category) => sum + (setup.targetPercent[category.id] ?? NaN), 0);
    if (!Number.isFinite(total) || total <= 0) return [];
    return [{ label: setup.label, rows: setup.categories.map((category) => ({ label: category.label, share: ((setup.targetPercent[category.id] as number) / total) * 100 })) }];
  }), [w.setups]);

  const analysis = w.analysis;
  const weighted = analysis && (analysis.kind === "weighted" || analysis.kind === "unweighted") ? analysis : null;
  const facts: MethodsFacts = useMemo(() => {
    const census = w.sourceKey !== MANUAL_KEY && w.targetSet !== null && w.setups.every((setup) => !w.edited(setup.id));
    return {
      completes: weighted ? weighted.n : null,
      deff: weighted ? weighted.kish.deff : null,
      effectiveN: weighted ? weighted.kish.effectiveN : null,
      marginPoints: weighted && Number.isFinite(weighted.marginPoints) ? weighted.marginPoints : null,
      weighting: !weighted ? null : weighted.kind === "unweighted" || !weighted.rake ? "none" : {
        dimensions: weighted.reports.filter((report) => report.status === "used").map((report) => ({ label: report.label, categories: report.categories.map((category) => category.label), blank: report.blank, leftOut: report.leftOut })),
        targetDescription: census && w.targetSet ? `Targets are percentages of adults in ${w.targetSet.label} from the Census Bureau's American Community Survey, 2020–2024 five-year estimates. They describe residents, not registered or likely voters. Race and ethnicity cover residents of all ages. No voter file was used.` : "",
        trimCap: weighted.rake.trim ? weighted.rake.trim.capMultiple : null,
        trimSettled: weighted.rake.trim ? weighted.rake.trim.settled : null,
        converged: weighted.rake.converged,
        maxGapPoints: weighted.rake.maxGap * 100,
      },
      wording: draft.items.length > 0 ? wordingForMethods(draft) : null,
    };
  }, [weighted, w, draft]);

  const kish = weighted ? { n: weighted.n, deff: weighted.kish.deff } : null;
  return (
    <div className="poll-kit">
      <nav aria-label="Poll kit steps" className="poll-tabs">
        {TABS.map((item) => <button key={item.id} type="button" className="poll-tab" aria-current={tab === item.id ? "step" : undefined} onClick={() => setTab(item.id)}>{item.label}</button>)}
      </nav>
      {tab === "plan" ? <PlannerPanel settings={settings.planner} onChange={patchPlanner} adults={w.targetSet?.adults ?? null} subgroups={subgroups} kish={kish} /> : null}
      {tab === "questions" ? <QuestionnairePanel draft={draft} onChange={setDraft} office={office} /> : null}
      {tab === "weight" ? <WeightingPanel w={w} trimOn={settings.trimOn} trimCap={settings.trimCap} onTrim={(patch) => setSettings((current) => ({ ...current, ...patch }))} /> : null}
      {tab === "open" ? <CodingPanel w={w} coding={coding} themes={settings.themes} onThemes={setThemes} toneOn={settings.toneOn} onTone={(on) => setSettings((current) => ({ ...current, toneOn: on }))} /> : null}
      {tab === "methods" ? <MethodsPanel inputs={settings.methods} onChange={patchMethods} facts={facts} /> : null}
    </div>
  );
}
