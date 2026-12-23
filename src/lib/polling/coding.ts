/**
 * A transparent coder for open-ended answers. Themes are lists of keywords. Words are matched on
 * stems, so "rent" finds "rents", "renting" and "rented". A keyword ending in * matches any word
 * that starts with it, so "work*" finds "worker" and "workplace". A keyword of several words
 * matches those words next to each other, in order. An answer can have several themes, and an answer
 * with none is left for hand coding. Hand codes replace the automatic ones.
 */

export interface Theme {
  readonly id: string;
  readonly label: string;
  readonly keywords: readonly string[];
}

export const STARTER_THEMES: readonly Theme[] = [
  { id: "housing", label: "Housing costs", keywords: ["rent", "housing", "mortgage", "landlord", "evict*", "apartment", "homeless*", "affordable housing", "home price"] },
  { id: "wages", label: "Wages and work", keywords: ["wage", "salary", "job", "employ*", "unemploy*", "paycheck", "income", "minimum wage", "cost of living", "inflation", "groceries", "union", "worker", "low pay"] },
  { id: "health", label: "Health care", keywords: ["health", "doctor", "hospital", "insurance", "medic*", "prescription", "clinic", "drug price"] },
  { id: "schools", label: "Schools", keywords: ["school", "education", "teacher", "student", "college", "tuition", "universit*", "class size"] },
  { id: "safety", label: "Public safety", keywords: ["crime", "police", "policing", "safety", "violen*", "gun", "shooting", "theft", "public safety"] },
  { id: "taxes", label: "Taxes", keywords: ["tax", "taxes"] },
  { id: "immigration", label: "Immigration", keywords: ["immigra*", "border", "asylum", "deport*", "migrant"] },
  { id: "democracy", label: "Democracy", keywords: ["democra*", "election", "voting right", "gerrymander*", "corrupt*", "money in politics", "free and fair"] },
  { id: "foreign", label: "Foreign policy", keywords: ["war", "foreign", "military", "troop", "nato", "ukrain*", "israel*", "gaza", "china", "russia", "iran", "defense", "defence"] },
  { id: "other", label: "Other", keywords: [] },
];

/** A light stemmer: plurals, -ed, -ing and a final e. It is deliberately simple so it can be read and checked. */
export function stem(word: string): string {
  let value = word.toLowerCase().replace(/['’]s$/, "").replace(/['’]/g, "");
  if (value.length > 4 && value.endsWith("ies")) value = `${value.slice(0, -3)}y`;
  else if (value.length > 4 && value.endsWith("sses")) value = value.slice(0, -2);
  else if (value.length > 5 && value.endsWith("ing")) value = value.slice(0, -3);
  else if (value.length > 4 && value.endsWith("ed")) value = value.slice(0, -2);
  else if (value.length > 3 && value.endsWith("s") && !value.endsWith("ss")) value = value.slice(0, -1);
  if (value.length > 3 && value.endsWith("e")) value = value.slice(0, -1);
  return value;
}

interface Token { readonly raw: string; readonly stem: string }
const tokenise = (text: string): Token[] => (text.toLowerCase().match(/[a-z0-9]+(?:['’][a-z]+)?/g) ?? []).map((raw) => ({ raw: raw.replace(/['’]/g, ""), stem: stem(raw) }));

interface CompiledKeyword { readonly text: string; readonly parts: readonly { readonly value: string; readonly prefix: boolean }[] }
function compile(keyword: string): CompiledKeyword | null {
  const parts = keyword.toLowerCase().split(/\s+/).filter(Boolean).map((word) => {
    const prefix = word.endsWith("*");
    const base = word.replace(/\*/g, "").replace(/['’]/g, "");
    return { value: prefix ? base : stem(base), prefix };
  }).filter((part) => part.value !== "");
  return parts.length > 0 ? { text: keyword.trim(), parts } : null;
}

const matchesAt = (tokens: readonly Token[], start: number, keyword: CompiledKeyword): boolean =>
  start + keyword.parts.length <= tokens.length && keyword.parts.every((part, offset) => (part.prefix ? tokens[start + offset]!.raw.startsWith(part.value) : tokens[start + offset]!.stem === part.value));

export interface CodedRow {
  readonly index: number;
  readonly text: string;
  /** Empty or only spaces: not coded and not in any base. */
  readonly blank: boolean;
  /** Theme ids found by keyword. */
  readonly auto: readonly string[];
  /** For each found theme, the keywords that matched, so the match can be read. */
  readonly hits: Readonly<Record<string, readonly string[]>>;
}

export function codeAnswers(texts: readonly string[], themes: readonly Theme[]): CodedRow[] {
  const compiled = themes.map((theme) => ({ id: theme.id, keywords: theme.keywords.map(compile).filter((keyword): keyword is CompiledKeyword => keyword !== null) }));
  return texts.map((text, index) => {
    const blank = text.trim() === "";
    const hits: Record<string, string[]> = {};
    if (!blank) {
      const tokens = tokenise(text);
      for (const theme of compiled) {
        const found = theme.keywords.filter((keyword) => tokens.some((_, start) => matchesAt(tokens, start, keyword))).map((keyword) => keyword.text);
        if (found.length > 0) hits[theme.id] = found;
      }
    }
    return { index, text, blank, auto: Object.keys(hits), hits };
  });
}

/** Hand codes by row. A row with an empty list was hand-coded as no theme. */
export type HandCodes = Readonly<Record<number, readonly string[]>>;

/** What counts for a row: the hand code when there is one, else the automatic codes. */
export const finalCodes = (row: CodedRow, hand: HandCodes): readonly string[] => hand[row.index] ?? row.auto;
/** Rows with an answer, no automatic theme and no hand code. */
export const needsHandCoding = (rows: readonly CodedRow[], hand: HandCodes): CodedRow[] => rows.filter((row) => !row.blank && row.auto.length === 0 && hand[row.index] === undefined);

export interface ThemeShare {
  readonly themeId: string;
  readonly label: string;
  /** Answers with this theme. */
  readonly n: number;
  readonly weightedPercent: number;
  readonly byHand: number;
}
export interface ThemeReport {
  readonly answered: number;
  readonly blank: number;
  /** Answers with no theme yet, in the base but in no row of themes. */
  readonly uncoded: number;
  readonly uncodedWeightedPercent: number;
  readonly shares: readonly ThemeShare[];
}

/** Share of answers with each theme, weighted. A share is of people who answered, and the shares add to more than 100% because an answer can hold several themes. */
export function themeReport(rows: readonly CodedRow[], themes: readonly Theme[], hand: HandCodes, weights: ArrayLike<number>): ThemeReport {
  const answered = rows.filter((row) => !row.blank);
  const base = answered.reduce((total, row) => total + weights[row.index]!, 0);
  const share = (predicate: (codes: readonly string[]) => boolean) => answered.filter((row) => predicate(finalCodes(row, hand)));
  const percent = (list: readonly CodedRow[]) => (base > 0 ? (list.reduce((total, row) => total + weights[row.index]!, 0) / base) * 100 : NaN);
  const uncoded = share((codes) => codes.length === 0);
  return {
    answered: answered.length,
    blank: rows.length - answered.length,
    uncoded: uncoded.length,
    uncodedWeightedPercent: percent(uncoded),
    shares: themes.map((theme) => {
      const found = share((codes) => codes.includes(theme.id));
      return { themeId: theme.id, label: theme.label, n: found.length, weightedPercent: percent(found), byHand: found.filter((row) => hand[row.index] !== undefined).length };
    }),
  };
}

// ----- Tone -----

const POSITIVE = ["good", "great", "better", "best", "improve", "support", "fair", "safe", "strong", "hope", "happy", "helpful", "affordable", "thrive", "progress", "honest", "trust", "care", "like", "love", "excellent", "works", "grateful", "optimistic", "secure"];
const NEGATIVE = ["bad", "worse", "worst", "terrible", "awful", "unfair", "unsafe", "broken", "corrupt", "angry", "afraid", "worried", "worry", "expensive", "unaffordable", "struggle", "fail", "fear", "hate", "poor", "ignored", "ignore", "hopeless", "scared", "tired", "disaster", "lie", "dishonest", "greed", "suffer"];
const NEGATORS = new Set(["not", "no", "never", "dont", "doesnt", "didnt", "isnt", "arent", "wasnt", "werent", "cant", "cannot", "wont", "couldnt", "shouldnt", "wouldnt", "aint", "hardly", "barely", "without", "nothing"]);
const POSITIVE_STEMS = new Set(POSITIVE.map(stem)), NEGATIVE_STEMS = new Set(NEGATIVE.map(stem));
/** How far back a negator reaches within one clause. */
const NEGATION_WINDOW = 3;

export interface ToneResult {
  readonly label: "positive" | "negative" | "mixed" | "no tone words";
  /** The words that produced the result, with "not" in front where negation flipped them. */
  readonly positiveWords: readonly string[];
  readonly negativeWords: readonly string[];
}

export function tone(text: string): ToneResult {
  const positiveWords: string[] = [], negativeWords: string[] = [];
  for (const clause of text.split(/[.!?;,:\n]+/)) {
    const tokens = tokenise(clause);
    tokens.forEach((token, index) => {
      const polarity = POSITIVE_STEMS.has(token.stem) ? 1 : NEGATIVE_STEMS.has(token.stem) ? -1 : 0;
      if (polarity === 0) return;
      const negated = tokens.slice(Math.max(0, index - NEGATION_WINDOW), index).some((earlier) => NEGATORS.has(earlier.raw));
      const word = negated ? `not ${token.raw}` : token.raw;
      ((negated ? -polarity : polarity) > 0 ? positiveWords : negativeWords).push(word);
    });
  }
  const label = positiveWords.length === 0 && negativeWords.length === 0 ? "no tone words" : positiveWords.length > negativeWords.length ? "positive" : negativeWords.length > positiveWords.length ? "negative" : "mixed";
  return { label, positiveWords, negativeWords };
}
export const TONE_LABELS = ["positive", "negative", "mixed", "no tone words"] as const;
export const TONE_NOTE = "Tone is rough. It counts words from a short list, flips a word that follows \"not\", \"no\" or \"never\" within three words, and misses sarcasm, irony and anything the list does not hold. Check it against answers you code by hand before you report it.";

// ----- Agreement -----

export interface Agreement {
  readonly n: number;
  readonly agree: number;
  readonly percent: number | null;
  /** Cohen's kappa, or null with a reason. */
  readonly kappa: number | null;
  readonly kappaNote: string | null;
}

/** Percent agreement and Cohen's kappa between two codings of the same items. */
export function agreement(first: readonly string[], second: readonly string[]): Agreement {
  const n = Math.min(first.length, second.length);
  if (n === 0) return { n, agree: 0, percent: null, kappa: null, kappaNote: "No answers have been coded by hand yet." };
  let agree = 0;
  const left = new Map<string, number>(), right = new Map<string, number>();
  for (let index = 0; index < n; index++) {
    if (first[index] === second[index]) agree++;
    left.set(first[index]!, (left.get(first[index]!) ?? 0) + 1);
    right.set(second[index]!, (right.get(second[index]!) ?? 0) + 1);
  }
  const observed = agree / n;
  let expected = 0;
  for (const [label, count] of left) expected += (count / n) * ((right.get(label) ?? 0) / n);
  if (expected >= 1) return { n, agree, percent: observed * 100, kappa: null, kappaNote: "Every answer falls in one category for both coders, so kappa is not defined. Code a sample with more variety." };
  return { n, agree, percent: observed * 100, kappa: (observed - expected) / (1 - expected), kappaNote: null };
}

/** Rough reading of kappa after Landis and Koch, which is a convention and not a rule. */
export function kappaWords(kappa: number): string {
  return kappa < 0 ? "worse than chance" : kappa < 0.2 ? "slight" : kappa < 0.4 ? "fair" : kappa < 0.6 ? "moderate" : kappa < 0.8 ? "substantial" : "almost perfect";
}
