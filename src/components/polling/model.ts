import { STARTER_THEMES, type Theme } from "@/lib/polling/coding";
import { EMPTY_METHODS, type MethodsInputs } from "@/lib/polling/methods";
import { EMPTY_DRAFT, type Draft } from "@/lib/polling/questionnaire";

/** Every planning assumption is text so it can be edited freely, with a reason shown beside it. */
export interface PlannerSettings {
  confidence: string;
  share: string;
  deff: string;
  completes: string;
  population: string;
  marginTarget: string;
  lead1: string;
  lead2: string;
  responseRate: string;
  eligible: string;
  days: string;
  perDay: string;
  cost: string;
}

export interface Settings {
  planner: PlannerSettings;
  methods: MethodsInputs;
  themes: Theme[];
  trimOn: boolean;
  trimCap: string;
  toneOn: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  planner: { confidence: "95", share: "50", deff: "1.5", completes: "600", population: "", marginTarget: "4", lead1: "48", lead2: "44", responseRate: "5", eligible: "80", days: "7", perDay: "", cost: "" },
  methods: EMPTY_METHODS,
  themes: [...STARTER_THEMES],
  trimOn: true,
  trimCap: "5",
  toneOn: false,
};

export const DEFAULT_DRAFT: Draft = EMPTY_DRAFT;

export const STORAGE_KEYS = { settings: "left-field.poll-kit.settings.v1", draft: "left-field.poll-kit.questionnaire.v1" } as const;

/** Keeps only well-formed themes from storage. */
export function sanitiseSettings(value: Settings): Settings {
  const themes = value.themes.filter((theme): theme is Theme => !!theme && typeof theme.id === "string" && typeof theme.label === "string" && Array.isArray(theme.keywords) && theme.keywords.every((keyword) => typeof keyword === "string"));
  return { ...value, themes: themes.length > 0 ? themes : [...STARTER_THEMES] };
}

export function sanitiseDraft(value: Draft): Draft {
  const items = value.items.filter((item) => !!item && typeof item.uid === "string" && typeof item.text === "string" && Array.isArray(item.options) && item.options.every((option) => typeof option === "string") && typeof item.section === "string" && typeof item.title === "string" && typeof item.bankId === "string");
  return { fields: value.fields, items: items.map((item) => ({ ...item, note: typeof item.note === "string" ? item.note : "", fixedLast: typeof item.fixedLast === "number" ? item.fixedLast : 0, rotation: ["none", "options", "items", "split"].includes(item.rotation) ? item.rotation : "none" })) };
}
