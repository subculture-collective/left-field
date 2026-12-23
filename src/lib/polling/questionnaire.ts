import { toCsv } from "./csv";

/**
 * A bank of neutral, standard-form survey questions, a builder that fills in names and orders
 * them, a wording lint, and exports. The lint is a set of simple pattern checks: a flag is a
 * prompt to reread a question, not a verdict, and an unflagged question can still lead.
 */

export type SectionId = "screener" | "direction" | "ballot" | "image" | "open" | "priorities" | "policy" | "message" | "demographics" | "custom";
export type Rotation = "none" | "options" | "items" | "split";

export interface Section {
  readonly id: SectionId;
  readonly title: string;
  /** Why the section sits where it does in the default order. */
  readonly why: string;
}

export const SECTIONS: readonly Section[] = [
  { id: "screener", title: "Screener", why: "Screeners come first so people who do not qualify leave before any opinion question." },
  { id: "direction", title: "Direction", why: "General questions come before anything that names a candidate or an issue, so those do not shape the answer." },
  { id: "ballot", title: "Ballot test", why: "The ballot test comes before any message, issue list or favourability question. Anything asked earlier can change how people answer it, and a vote choice read after a message is not a measure of where people stand now." },
  { id: "image", title: "Name recognition and favourability", why: "Asked right after the ballot test, so the candidate's image is measured without messages in between." },
  { id: "open", title: "Open-ended", why: "The open question comes before the closed issue list. Once people have seen a list, their own words follow the list." },
  { id: "priorities", title: "Issue priorities", why: "A closed list comes after the open question for the reason above." },
  { id: "policy", title: "Policy support", why: "Each item gives both sides or asks support or oppose, so the wording does not pick a side." },
  { id: "message", title: "Message test (split sample)", why: "Messages come last among opinion questions. Each respondent reads one message, chosen at random, so the groups can be compared. The answers are about the message, not about the vote. The vote after a message is labelled as such." },
  { id: "demographics", title: "Demographics", why: "These come last because they are the questions people are most likely to decline. Their answer options match the Census categories used as weighting targets." },
  { id: "custom", title: "Your own questions", why: "Questions you write. Check them with the wording prompts." },
];
/** Answer choices are kept as typed, blank lines included, while someone is editing; blanks are not choices. */
const usable = (options: readonly string[]): string[] => options.filter((option) => option.trim() !== "");
const SECTION_INDEX = new Map(SECTIONS.map((section, index) => [section.id, index]));

export interface BankQuestion {
  readonly id: string;
  readonly section: SectionId;
  readonly title: string;
  /** Question wording. `{office}`, `{place}`, `{election}`, `{candidateA}`, `{candidateB}`, `{partyA}` and `{partyB}` are filled in from the fields. */
  readonly text: string;
  readonly options: readonly string[];
  readonly rotation: Rotation;
  /** With option rotation: how many options at the end stay in place ("Not sure", "Undecided"). */
  readonly fixedLast: number;
  readonly askIf?: string;
  readonly group?: string;
  readonly note: string;
}

const AGREE4 = ["Strongly support", "Somewhat support", "Somewhat oppose", "Strongly oppose", "Not sure"];
const CONVINCING = ["Very convincing", "Somewhat convincing", "Not too convincing", "Not at all convincing", "Not sure"];
const BALLOT_OPTIONS = ["{candidateA} ({partyA})", "{candidateB} ({partyB})", "Someone else", "Undecided"];
const bothSides = (a: string, b: string) => `Some people say ${a}. Others say ${b}. Which comes closer to your view?`;

export const QUESTION_BANK: readonly BankQuestion[] = [
  { id: "adult18", section: "screener", title: "Age 18 or older", text: "Are you 18 years of age or older?", options: ["Yes", "No"], rotation: "none", fixedLast: 0, note: "End the interview on No." },
  { id: "registered", section: "screener", title: "Registered at this address", text: "Are you registered to vote at your current address?", options: ["Yes", "No", "Not sure"], rotation: "none", fixedLast: 0, note: "This is self-reported. If your contact list is a voter file, you already know registration; use this to confirm the address." },
  { id: "likelihood", section: "screener", title: "Likelihood of voting", text: "How likely are you to vote in {election}?", options: ["Almost certain", "Very likely", "Somewhat likely", "Not very likely", "Not at all likely", "Don't know"], rotation: "none", fixedLast: 0, note: "Self-reported likelihood overstates turnout. Decide before fieldwork how you will use it, and say so in the methods statement." },
  { id: "direction_country", section: "direction", title: "Direction of the country", text: "Overall, do you think things in the country are going in the right direction, or are they off on the wrong track?", options: ["Right direction", "Wrong track", "Not sure"], rotation: "none", fixedLast: 0, note: "A long-standing standard form. Keep the wording as written so results can be compared with other surveys." },
  { id: "direction_place", section: "direction", title: "Direction of the local area", text: "Overall, do you think things in {place} are going in the right direction, or are they off on the wrong track?", options: ["Right direction", "Wrong track", "Not sure"], rotation: "none", fixedLast: 0, note: "Same form, applied to the area." },
  { id: "ballot", section: "ballot", title: "Ballot test", text: "The candidates for {office} are {candidateA} ({partyA}) and {candidateB} ({partyB}). If the election were held today, for whom would you vote?", options: BALLOT_OPTIONS, rotation: "options", fixedLast: 2, note: "List names and parties as they will appear on the ballot. Randomise the order of the two candidates for each respondent; keep the last two choices in place." },
  { id: "ballot_lean", section: "ballot", title: "Undecided follow-up", text: "Even if you have not decided, which candidate are you leaning toward?", options: ["{candidateA} ({partyA})", "{candidateB} ({partyB})", "Neither", "Not sure"], rotation: "options", fixedLast: 2, askIf: "Ask only if the ballot answer was Undecided.", note: "Report the first answer and the leaners separately, so readers can see how many were still undecided." },
  { id: "fav_a", section: "image", title: "Favourability, first candidate", text: "Do you have a favorable or unfavorable opinion of {candidateA}?", options: ["Very favorable", "Somewhat favorable", "Somewhat unfavorable", "Very unfavorable", "Heard of {candidateA}, but no opinion", "Have not heard of {candidateA}"], rotation: "items", fixedLast: 0, group: "Favourability items", note: "Randomise the order in which the two candidates are asked about. The last two answers give name recognition." },
  { id: "fav_b", section: "image", title: "Favourability, second candidate", text: "Do you have a favorable or unfavorable opinion of {candidateB}?", options: ["Very favorable", "Somewhat favorable", "Somewhat unfavorable", "Very unfavorable", "Heard of {candidateB}, but no opinion", "Have not heard of {candidateB}"], rotation: "items", fixedLast: 0, group: "Favourability items", note: "Asked in random order with the first candidate." },
  { id: "open_matters", section: "open", title: "What matters most", text: "In your own words, what matters most to you in deciding how to vote for {office}?", options: [], rotation: "none", fixedLast: 0, note: "Record the answer as given. Code it afterwards with the open-ended coder." },
  { id: "top_issue", section: "priorities", title: "Most important issue", text: "Which one of these issues is most important to you in deciding how to vote for {office}?", options: ["Housing costs and rent", "Wages and jobs", "Health care", "Schools and education", "Public safety and policing", "Taxes", "Immigration", "Protecting democracy and elections", "Foreign policy", "Something else", "Not sure"], rotation: "options", fixedLast: 2, note: "Randomise the order of the issues; keep the last two in place. Edit the list to the issues in your district." },
  { id: "pol_rent", section: "policy", title: "Rent limits", text: bothSides("limiting how much landlords can raise rents each year protects renters from sudden costs", "limiting rent increases leads to fewer homes being built or kept up"), options: ["Yearly rent increases should be limited by law", "Yearly rent increases should not be limited by law", "Not sure"], rotation: "options", fixedLast: 1, note: "Both sides get a reason. Randomise which side is read first; keep Not sure last." },
  { id: "pol_wages", section: "policy", title: "Minimum wage", text: bothSides("the minimum wage should go up to help workers keep up with living costs", "a higher minimum wage would lead some employers to cut jobs or hours"), options: ["The minimum wage should go up", "The minimum wage should not go up", "Not sure"], rotation: "options", fixedLast: 1, note: "Both sides get a reason. Randomise which side is read first." },
  { id: "pol_health", section: "policy", title: "Health care coverage", text: bothSides("the government should provide health insurance for everyone through one public program", "people should get coverage mainly through private insurance and employers"), options: ["One public program should cover everyone", "Coverage should come mainly from private insurance", "Not sure"], rotation: "options", fixedLast: 1, note: "Avoids program brand names, which carry opinions of their own." },
  { id: "pol_unions", section: "policy", title: "Unions", text: "Do you support or oppose workers at a company forming a union if most of them vote for it?", options: AGREE4, rotation: "none", fixedLast: 0, note: "Support or oppose, with a middle step on each side." },
  { id: "pol_transit", section: "policy", title: "Public transit", text: "Do you support or oppose spending more public money on public transit in your area, even if that means less money for other programs?", options: AGREE4, rotation: "none", fixedLast: 0, note: "Names the trade-off, so support is not free." },
  { id: "pol_childcare", section: "policy", title: "Child care", text: bothSides("the government should help pay for child care so more parents can work", "child care costs are a family matter that the government should not pay for"), options: ["The government should help pay for child care", "The government should not help pay for child care", "Not sure"], rotation: "options", fixedLast: 1, note: "Both sides get a reason." },
  { id: "pol_police", section: "policy", title: "Police spending", text: bothSides("your area should spend more on police", "your area should spend less on police and more on other services"), options: ["Spend more on police", "Spend about the same on police", "Spend less on police", "Not sure"], rotation: "none", fixedLast: 0, note: "A middle option, because many people hold one." },
  { id: "pol_taxes", section: "policy", title: "Taxes on high incomes", text: bothSides("taxes should be raised on the highest-income households to pay for public services", "raising taxes on those households would slow the economy"), options: ["Taxes on the highest-income households should be raised", "Taxes on the highest-income households should not be raised", "Not sure"], rotation: "options", fixedLast: 1, note: "Both sides get a reason. Add a threshold if your district's debate uses one." },
  { id: "msg_a", section: "message", title: "Message A (half the sample)", text: "Please read this statement about {candidateA}. [Message A: paste one factual statement here, about 40 words.] How convincing is this as a reason to vote for {candidateA}?", options: CONVINCING, rotation: "split", fixedLast: 0, group: "Message split", note: "Show Message A to a random half and Message B to the other half. Keep the two messages the same length and tone. Never show both to one respondent in this design." },
  { id: "msg_b", section: "message", title: "Message B (other half)", text: "Please read this statement about {candidateA}. [Message B: paste one factual statement here, about 40 words.] How convincing is this as a reason to vote for {candidateA}?", options: CONVINCING, rotation: "split", fixedLast: 0, group: "Message split", note: "Shown to the half who did not see Message A." },
  { id: "ballot_informed", section: "message", title: "Vote after a message", text: "Now that you have read more, if the election for {office} were held today, for whom would you vote?", options: BALLOT_OPTIONS, rotation: "options", fixedLast: 2, note: "Report this as the vote after hearing a message, next to the plain ballot test. It shows how a message might move people, not how they would vote today." },
  { id: "demo_sex", section: "demographics", title: "Sex", text: "What is your sex?", options: ["Male", "Female", "Another answer", "Prefer not to say"], rotation: "none", fixedLast: 0, note: "The Census table has two categories. People who give another answer, or none, are kept in the data and are not adjusted on this variable." },
  { id: "demo_age", section: "demographics", title: "Age group", text: "Which of these age groups are you in?", options: ["18 to 29", "30 to 44", "45 to 64", "65 or older", "Prefer not to say"], rotation: "none", fixedLast: 0, note: "The groups match the Census age bands used as weighting targets. Asking for exact age lets you regroup later." },
  { id: "demo_education", section: "demographics", title: "Education", text: "What is the highest level of school you have completed?", options: ["Less than high school", "High school graduate or equivalent", "Some college or associate degree", "Bachelor's degree or higher", "Prefer not to say"], rotation: "none", fixedLast: 0, note: "The four answers match the Census education categories used as weighting targets. You can split the last one in the questionnaire and merge it back for weighting." },
  { id: "demo_race", section: "demographics", title: "Race and ethnicity", text: "Which of these best describes your race or ethnicity?", options: ["White, not Hispanic", "Black, not Hispanic", "Asian, not Hispanic", "Hispanic or Latino", "Another race or more than one, not Hispanic", "Prefer not to say"], rotation: "none", fixedLast: 0, note: "The Census asks origin and race as two questions. This one combined question gives the five groups used as targets. The Census table covers all residents, not only adults." },
  { id: "demo_party", section: "demographics", title: "Party identification", text: "Generally speaking, do you think of yourself as a Democrat, a Republican, an independent, or something else?", options: ["Democrat", "Republican", "Independent", "Something else", "Prefer not to say"], rotation: "none", fixedLast: 0, note: "Useful for reading results by party. This page does not weight on it, because there is no district-level target for it here." },
  { id: "demo_tenure", section: "demographics", title: "Rent or own", text: "Do you rent or own the place where you live?", options: ["Rent", "Own, with or without a mortgage", "Another arrangement", "Prefer not to say"], rotation: "none", fixedLast: 0, note: "Helps read housing questions by who rents." },
];

export interface Fields {
  office: string;
  place: string;
  election: string;
  candidateA: string;
  candidateB: string;
  partyA: string;
  partyB: string;
}
export const DEFAULT_FIELDS: Fields = { office: "", place: "your area", election: "the next general election", candidateA: "", candidateB: "", partyA: "", partyB: "" };
export const FIELD_LABELS: Readonly<Record<keyof Fields, string>> = {
  office: "Office",
  place: "How respondents know the area",
  election: "Election",
  candidateA: "First candidate",
  candidateB: "Second candidate",
  partyA: "First candidate's party",
  partyB: "Second candidate's party",
};
const PLACEHOLDER_NAMES: Readonly<Record<keyof Fields, string>> = { office: "office", place: "place", election: "election", candidateA: "candidate A", candidateB: "candidate B", partyA: "party A", partyB: "party B" };

/** Replaces `{name}` with the field's value, or with `[name]` so the gap shows. */
export function fill(template: string, fields: Fields): string {
  return template.replace(/\{(office|place|election|candidateA|candidateB|partyA|partyB)\}/g, (_, name: keyof Fields) => fields[name].trim() || `[${PLACEHOLDER_NAMES[name]}]`);
}

export interface DraftItem {
  readonly uid: string;
  /** Bank question id, or "custom". */
  readonly bankId: string;
  readonly section: SectionId;
  readonly title: string;
  readonly text: string;
  readonly options: readonly string[];
  readonly rotation: Rotation;
  readonly fixedLast: number;
  readonly askIf?: string;
  readonly group?: string;
  readonly note: string;
}
export interface Draft {
  readonly fields: Fields;
  readonly items: readonly DraftItem[];
}
export const EMPTY_DRAFT: Draft = { fields: DEFAULT_FIELDS, items: [] };

let counter = 0;
const newUid = (): string => `i${Date.now().toString(36)}${(counter++).toString(36)}`;

const sectionIndex = (section: SectionId): number => SECTION_INDEX.get(section) ?? SECTIONS.length;
const bankOrder = new Map(QUESTION_BANK.map((question, index) => [question.id, index]));

/** Ticks a bank question: it goes after every item that belongs at or before it in the default order. */
export function addFromBank(draft: Draft, bankId: string): Draft {
  const question = QUESTION_BANK.find((candidate) => candidate.id === bankId);
  if (!question || draft.items.some((item) => item.bankId === bankId)) return draft;
  const rank = bankOrder.get(bankId)!;
  let at = 0;
  draft.items.forEach((item, index) => { const other = bankOrder.get(item.bankId); if (other === undefined ? sectionIndex(item.section) <= sectionIndex(question.section) : other < rank) at = index + 1; });
  const { id, ...rest } = question;
  const items = [...draft.items];
  items.splice(at, 0, { uid: newUid(), bankId: id, ...rest, options: [...question.options] });
  return { ...draft, items };
}
export const addCustom = (draft: Draft): Draft => ({ ...draft, items: [...draft.items, { uid: newUid(), bankId: "custom", section: "custom", title: "Your question", text: "", options: [], rotation: "none", fixedLast: 0, note: "" }] });
export const removeItem = (draft: Draft, uid: string): Draft => ({ ...draft, items: draft.items.filter((item) => item.uid !== uid) });
export const removeBank = (draft: Draft, bankId: string): Draft => ({ ...draft, items: draft.items.filter((item) => item.bankId !== bankId) });
export function moveItem(draft: Draft, uid: string, by: -1 | 1): Draft {
  const index = draft.items.findIndex((item) => item.uid === uid), target = index + by;
  if (index < 0 || target < 0 || target >= draft.items.length) return draft;
  const items = [...draft.items];
  [items[index], items[target]] = [items[target]!, items[index]!];
  return { ...draft, items };
}
export const updateItem = (draft: Draft, uid: string, change: Partial<Pick<DraftItem, "text" | "options" | "rotation" | "fixedLast" | "title" | "askIf">>): Draft => ({ ...draft, items: draft.items.map((item) => (item.uid === uid ? { ...item, ...change } : item)) });

// ----- Wording prompts -----

export interface LintFinding {
  readonly rule: "double-barrelled" | "loaded-word" | "leading-phrase" | "one-sided" | "no-dont-know" | "unfilled";
  /** The text that triggered the rule. */
  readonly match: string;
  readonly explanation: string;
}
export const LINT_INTRO = "These are simple pattern checks. A flag is a prompt to reread the question, not a verdict, and a question with no flag can still lead.";

const LOADED_WORDS = ["radical", "extreme", "extremist", "failed", "so-called", "obviously", "clearly", "unfair", "greedy", "corrupt", "reckless", "crisis", "handout", "handouts", "scheme", "regime", "tyranny", "gouging", "slashing", "gutting", "devastating", "job-killing", "freeloaders", "illegal aliens", "scam", "rigged", "bailout", "giveaway", "socialist", "fascist", "woke", "elites", "special interests", "fat cats", "common-sense", "commonsense"];
const LOADED = new RegExp(`(?<![\\w-])(${LOADED_WORDS.map((word) => word.replace(/[-]/g, "[- ]?")).join("|")})(?![\\w-])`, "i");
const LEADING: readonly { pattern: RegExp; why: string }[] = [
  { pattern: /\b(don['’]?t|doesn['’]?t|wouldn['’]?t|isn['’]?t|aren['’]?t|shouldn['’]?t|wasn['’]?t|can['’]?t) (you|we|they|it|he|she|everyone)\b|\bisn['’]?t it true\b/i, why: "A question that starts this way expects \"yes\". Ask it neutrally." },
  { pattern: /\b(do|would) you agree\b|\bagree or disagree\b|\bstrongly (dis)?agree\b/i, why: "Agree or disagree questions pull toward agreeing. Ask support or oppose, or give two statements and ask which is closer." },
  { pattern: /\bmost (people|americans|voters|experts)\b|\beveryone knows\b|\bwe all know\b|\bexperts? (say|agree|believe|warn)\b/i, why: "Saying what most people or experts think pushes answers toward it." },
];
const DONT_KNOW = /don['’]?t know|not sure|unsure|undecided|no opinion|(have|haven['’]?t) (not )?heard|neither|prefer not|refuse/i;

/** Splits off the last sentence, which is the one that asks. Abbreviations such as "U.S." do not end a sentence. */
export function askSentence(text: string): string {
  const parts = text.trim().split(/(?<![A-Z]\.)(?<=[.?!])\s+(?=[A-Z"“(\[])/);
  return parts[parts.length - 1] ?? text;
}

export function lintItem(item: Pick<DraftItem, "text" | "options" | "section">, fields: Fields): LintFinding[] {
  const text = fill(item.text, fields), options = usable(item.options).map((option) => fill(option, fields));
  const findings: LintFinding[] = [];
  const unfilled = [...text.matchAll(/\[[^\]]+\]/g), ...options.flatMap((option) => [...option.matchAll(/\[[^\]]+\]/g)])].map((match) => match[0]);
  if (unfilled.length > 0) findings.push({ rule: "unfilled", match: [...new Set(unfilled)].join(" "), explanation: "A placeholder is still in the wording. Fill it in before fieldwork." });
  if (item.text.trim() === "") return findings;
  const ask = askSentence(text);
  const both = /\s(and|as well as|plus)\s/i.exec(ask);
  if (both) findings.push({ rule: "double-barrelled", match: ask, explanation: `"${both[1]}" may join two things in one question. If someone could say yes to one part and no to the other, split it into two questions.` });
  const loaded = LOADED.exec([text, ...options].join(" \n "));
  if (loaded) findings.push({ rule: "loaded-word", match: loaded[0], explanation: `"${loaded[0]}" carries a judgement. Use a neutral word, or state both sides in their own words.` });
  for (const { pattern, why } of LEADING) {
    const found = pattern.exec([text, ...options].join(" \n "));
    if (found) findings.push({ rule: "leading-phrase", match: found[0], explanation: why });
  }
  if (/\bsome (people|voters|americans)? ?(say|think|believe|argue)\b/i.test(text) && !/\b(others|other people|but some)\b/i.test(text)) findings.push({ rule: "one-sided", match: "Some people say …", explanation: "The question gives one side. Add what others say, or ask support or oppose without an argument." });
  if (options.length > 0 && item.section !== "screener" && item.section !== "demographics" && !options.some((option) => DONT_KNOW.test(option))) findings.push({ rule: "no-dont-know", match: "answer choices", explanation: "There is no \"not sure\" or \"don't know\" choice. Someone with no view may pick one anyway, which adds noise and can tilt the result." });
  return findings;
}

/** Order problems: things asked before a question they can change. */
export function orderWarnings(items: readonly DraftItem[]): string[] {
  const warnings: string[] = [];
  const first = (predicate: (item: DraftItem) => boolean) => items.findIndex(predicate);
  const priming = first((item) => ["message", "policy", "priorities"].includes(item.section) && item.bankId !== "ballot_informed");
  items.forEach((item, index) => {
    if ((item.bankId === "ballot" || item.bankId === "ballot_lean") && priming >= 0 && priming < index) warnings.push(`"${item.title}" comes after "${items[priming]!.title}". Anything asked before a ballot test can change it. Move the ballot test up, or do not report it as current vote choice.`);
  });
  const open = first((item) => item.bankId === "open_matters"), list = first((item) => item.bankId === "top_issue");
  if (open >= 0 && list >= 0 && list < open) warnings.push("The closed issue list comes before the open-ended question, so people may repeat the list. Put the open question first.");
  const informed = first((item) => item.bankId === "ballot_informed"), plainBallot = first((item) => item.bankId === "ballot");
  if (informed >= 0 && plainBallot < 0) warnings.push("The vote after a message is in the questionnaire without a plain ballot test before it. There is nothing to compare it with.");
  if (informed >= 0 && plainBallot > informed) warnings.push("The vote after a message comes before the plain ballot test. Put the plain test first.");
  const screenerLate = items.findIndex((item, index) => item.section === "screener" && items.slice(0, index).some((earlier) => earlier.section !== "screener"));
  if (screenerLate >= 0) warnings.push(`"${items[screenerLate]!.title}" is a screener but comes after other questions. Screeners go first.`);
  const message = items.some((item) => item.section === "message" && item.bankId !== "ballot_informed");
  if (message && !items.some((item) => item.bankId === "ballot")) warnings.push("There is a message test and no plain ballot test. Message answers say how convincing a statement is, not how people would vote.");
  return warnings;
}

// ----- Exports -----

export interface RenderedItem {
  readonly number: number;
  readonly variable: string;
  readonly section: string;
  readonly title: string;
  readonly text: string;
  readonly options: readonly string[];
  readonly instructions: readonly string[];
}

const slug = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

export function instructionsFor(item: Pick<DraftItem, "rotation" | "fixedLast" | "group" | "askIf" | "note">): string[] {
  const out: string[] = [];
  if (item.askIf) out.push(item.askIf);
  if (item.rotation === "options") out.push(item.fixedLast > 0 ? `Randomise the order of the answer choices; keep the last ${item.fixedLast} in place.` : "Randomise the order of the answer choices.");
  if (item.rotation === "items") out.push(`Randomise the order of the questions in the group "${item.group ?? "items"}".`);
  if (item.rotation === "split") out.push(`Split sample: randomly show only one question of the group "${item.group ?? "split"}" to each respondent.`);
  return out;
}

export function renderDraft(draft: Draft): RenderedItem[] {
  return draft.items.map((item, index) => {
    const number = index + 1;
    return {
      number,
      variable: `q${String(number).padStart(2, "0")}_${slug(item.bankId === "custom" ? item.title || "custom" : item.bankId) || "custom"}`,
      section: SECTIONS.find((section) => section.id === item.section)?.title ?? "",
      title: item.title,
      text: fill(item.text, draft.fields),
      options: usable(item.options).map((option) => fill(option, draft.fields)),
      instructions: instructionsFor(item),
    };
  });
}

export function toPlainText(draft: Draft): string {
  const lines = ["QUESTIONNAIRE", "Notes in [brackets] are for whoever runs the survey and are not read aloud.", ""];
  let section = "";
  for (const item of renderDraft(draft)) {
    if (item.section !== section) { section = item.section; lines.push(section.toUpperCase(), ""); }
    lines.push(`Q${item.number}. ${item.text}`);
    for (const instruction of item.instructions) lines.push(`   [${instruction}]`);
    if (item.options.length === 0) lines.push("   [Record the answer in the respondent's own words.]");
    item.options.forEach((option, index) => lines.push(`   ${index + 1}. ${option}`));
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function toMarkdown(draft: Draft): string {
  const lines = ["# Questionnaire", "", "_Notes in italics are for whoever runs the survey and are not read aloud._", ""];
  let section = "";
  for (const item of renderDraft(draft)) {
    if (item.section !== section) { section = item.section; lines.push(`## ${section}`, ""); }
    lines.push(`**Q${item.number}.** ${item.text}`, "");
    for (const instruction of item.instructions) lines.push(`_${instruction}_`, "");
    if (item.options.length === 0) lines.push("_Record the answer in the respondent's own words._", "");
    item.options.forEach((option, index) => lines.push(`${index + 1}. ${option}`));
    if (item.options.length > 0) lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/** One row per answer choice, with the value code a data file would carry. */
export function toCodebookCsv(draft: Draft): string {
  const rows: (string | number)[][] = [["number", "variable", "section", "question", "type", "rotation", "value", "label"]];
  for (const item of renderDraft(draft)) {
    const rotation = item.instructions.join(" ");
    if (item.options.length === 0) rows.push([item.number, item.variable, item.section, item.text, "open text", rotation, "", "(text)"]);
    item.options.forEach((option, index) => rows.push([item.number, item.variable, item.section, item.text, "single choice", rotation, index + 1, option]));
  }
  return toCsv(rows);
}

/** Every question's wording and answer choices as one text, for the methods statement. */
export const wordingForMethods = (draft: Draft): string => toPlainText(draft);
