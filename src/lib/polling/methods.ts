/**
 * A methods statement that follows the disclosure elements named by the AAPOR Transparency Initiative:
 * sponsor, who did the fieldwork, population and frame, sampling, mode, dates, size and precision,
 * weighting, question wording and how to get more detail. Anything not filled in reads
 * "[not stated: …]" so a gap shows in the text instead of disappearing. Using this text does not make a poll a
 * Transparency Initiative member.
 */

export type Selection = "" | "probability" | "list" | "optin";
export const SELECTION_OPTIONS: readonly { value: Selection; label: string }[] = [
  { value: "", label: "Not stated yet" },
  { value: "probability", label: "Random sample from a list where everyone had a known chance of selection" },
  { value: "list", label: "Contact list or panel, with most people contacted not answering" },
  { value: "optin", label: "People chose to take part (open link, social media, opt-in panel)" },
];

export interface MethodsInputs {
  sponsor: string;
  fieldwork: string;
  population: string;
  frame: string;
  selection: Selection;
  mode: string;
  languages: string;
  dates: string;
  contacted: string;
  responseRate: string;
  targetSource: string;
  contact: string;
  other: string;
}
export const EMPTY_METHODS: MethodsInputs = { sponsor: "", fieldwork: "", population: "", frame: "", selection: "", mode: "", languages: "", dates: "", contacted: "", responseRate: "", targetSource: "", contact: "", other: "" };

export interface WeightingFacts {
  readonly dimensions: readonly { label: string; categories: readonly string[]; blank: number; leftOut: number }[];
  /** Where the targets came from, when the page filled them from the Census package. Empty for hand-typed targets. */
  readonly targetDescription: string;
  readonly trimCap: number | null;
  readonly trimSettled: boolean | null;
  readonly converged: boolean;
  readonly maxGapPoints: number;
}
export interface MethodsFacts {
  readonly completes: number | null;
  readonly deff: number | null;
  readonly effectiveN: number | null;
  /** Margin in points, from completes and design effect. Null when completes are unknown. */
  readonly marginPoints: number | null;
  /** Null when no file has been weighted here; "none" when the file was analysed without weights. */
  readonly weighting: WeightingFacts | "none" | null;
  readonly wording: string | null;
}

export interface MethodsSection { readonly heading: string; readonly body: string }

const gap = (what: string): string => `[not stated: ${what}]`;
const say = (value: string, what: string): string => value.trim() || gap(what);
const points = (value: number): string => value.toFixed(1);
const list = (items: readonly string[]): string => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

export function precisionText(inputs: MethodsInputs, facts: MethodsFacts): string {
  const base = facts.completes === null || facts.marginPoints === null
    ? `The margin for a random sample of this size cannot be stated: ${gap("number of completed interviews")}.`
    : `The margin for a random sample of this size is ±${points(facts.marginPoints)} percentage points at 95% confidence${facts.deff && facts.deff > 1.0005 ? `, including a design effect of ${facts.deff.toFixed(2)} from weighting (effective sample size ${Math.round(facts.effectiveN ?? facts.completes / facts.deff)})` : ""}, for ${facts.completes.toLocaleString("en-US")} completed interviews.`;
  const caveat = inputs.selection === "optin"
    ? " People chose to take part, so this is not a probability sample and it has no true margin of error. The figure is given only so readers can compare it with other polls."
    : inputs.selection === "probability"
      ? " It is a calculation that assumes everyone had a known chance of selection and everyone selected answered. It does not include error from people who did not respond or who were not on the list."
      : " It is a calculation, not a measured error. Most people contacted did not answer, so the real error can be larger, and it cannot be worked out from the sample.";
  const how = inputs.selection === "" ? ` ${gap("how people were chosen")}.` : "";
  return `${base}${caveat}${how} The margin is wider for subgroups and for the gap between two choices.`;
}

export function weightingText(inputs: MethodsInputs, facts: MethodsFacts): string {
  if (facts.weighting === null) return gap("weighting");
  if (facts.weighting === "none") return "The results are not weighted.";
  const w = facts.weighting;
  const used = w.dimensions.map((dimension) => `${dimension.label.toLowerCase()} (${dimension.categories.join(", ")})`);
  const parts = [`Responses were weighted by raking (iterative proportional fitting) on ${used.length ? list(used) : gap("weighting variables")}.`];
  parts.push(w.targetDescription || `Targets: ${say(inputs.targetSource, "source of the weighting targets")}.`);
  const missing = w.dimensions.filter((dimension) => dimension.blank + dimension.leftOut > 0).map((dimension) => `${dimension.blank + dimension.leftOut} on ${dimension.label.toLowerCase()}`);
  if (missing.length > 0) parts.push(`Respondents with no usable answer (${list(missing)}) were kept and were not adjusted on that variable.`);
  if (w.trimCap !== null) parts.push(`Weights were capped at ${w.trimCap} times the median weight, rescaled and raked again${w.trimSettled === false ? "; the cap and the targets could not both be met, so weighted shares differ from some targets by up to " + points(w.maxGapPoints) + " percentage points" : ""}.`);
  else parts.push("Weights were not trimmed.");
  if (!w.converged && w.trimCap === null) parts.push(`Raking did not fully converge; weighted shares differ from the targets by up to ${points(w.maxGapPoints)} percentage points.`);
  if (facts.deff !== null && facts.effectiveN !== null) parts.push(`The Kish design effect from weighting is ${facts.deff.toFixed(2)}, an effective sample size of ${Math.round(facts.effectiveN)}. It does not include clustering or effects specific to one question.`);
  return parts.join(" ");
}

export function buildMethods(inputs: MethodsInputs, facts: MethodsFacts): MethodsSection[] {
  const completes = facts.completes === null ? gap("number of completed interviews") : facts.completes.toLocaleString("en-US");
  const contacted = [`Completed interviews: ${completes}.`, `Records contacted: ${say(inputs.contacted, "number contacted")}.`, `Response rate: ${say(inputs.responseRate, "response rate and the definition used")}.`].join(" ");
  const sections: MethodsSection[] = [
    { heading: "Sponsor", body: say(inputs.sponsor, "who paid for or commissioned the poll") },
    { heading: "Fieldwork", body: `Conducted by ${say(inputs.fieldwork, "who collected the data")}.` },
    { heading: "Population", body: say(inputs.population, "the population the poll describes") },
    { heading: "Sampling frame and design", body: `${say(inputs.frame, "the list or frame people were drawn from").replace(/\.+$/, "")}. ${SELECTION_OPTIONS.find((option) => option.value === inputs.selection)?.label.replace(/^Not stated yet$/, gap("how people were chosen")) ?? gap("how people were chosen")}.` },
    { heading: "Mode and language", body: `${say(inputs.mode, "how interviews were done, such as text to web, phone or online panel")}. Languages: ${say(inputs.languages, "interview languages")}.` },
    { heading: "Dates", body: `Interviews were collected ${say(inputs.dates, "dates of fieldwork")}.` },
    { heading: "Sample size and response", body: contacted },
    { heading: "Weighting", body: weightingText(inputs, facts) },
    { heading: "Precision", body: precisionText(inputs, facts) },
  ];
  if (inputs.other.trim()) sections.push({ heading: "Other information", body: inputs.other.trim() });
  sections.push({ heading: "Question wording", body: facts.wording ? "The full wording and answer choices, in the order asked, follow." : `The full wording and answer choices, in the order asked: ${gap("questionnaire")}.` });
  sections.push({ heading: "More detail", body: `Questions about this poll, and the questionnaire, weighting targets and topline tables, can be requested from ${say(inputs.contact, "contact for details")}.` });
  return sections;
}

export function renderMethods(sections: readonly MethodsSection[], wording: string | null, format: "markdown" | "text"): string {
  const lines: string[] = format === "markdown" ? ["# Methods statement", ""] : ["METHODS STATEMENT", ""];
  for (const section of sections) lines.push(format === "markdown" ? `**${section.heading}.** ${section.body}` : `${section.heading.toUpperCase()}: ${section.body}`, "");
  if (wording) lines.push(format === "markdown" ? `\`\`\`text\n${wording.trimEnd()}\n\`\`\`` : wording.trimEnd(), "");
  lines.push(format === "markdown" ? "_This statement follows the disclosure elements named by the AAPOR Transparency Initiative. Using it does not make a poll a member of that initiative._" : "This statement follows the disclosure elements named by the AAPOR Transparency Initiative. Using it does not make a poll a member of that initiative.");
  return `${lines.join("\n")}\n`;
}
