import { describe, expect, it } from "vitest";

import { FILING_ADAPTERS, FILING_CHECKED_ON, FILING_RULES, filingFor, filingSource, type FilingDate, type FilingFact } from "./filing-deadlines";
import { readRetainedSource, readSourceLock } from "./intake/source-lock";
import { parsedSourceId } from "./state-legislative-general-results";

const lock = readSourceLock();
const texts = new Map<string, string>();
/** The retained source as one line of words: the PDF extract, or the page without its markup. */
function retainedText(sourceId: string): string {
  const cached = texts.get(sourceId);
  if (cached !== undefined) return cached;
  const source = filingSource(sourceId), raw = readRetainedSource(lock, parsedSourceId(source)).bytes.toString("utf8");
  const words = source.pdfLayoutExtract ? raw : raw.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'");
  const text = words.replace(/\s+/g, " ");
  texts.set(sourceId, text);
  return text;
}
const when = (date: FilingDate) => date.status === "published" ? [date.date, date.time] : "not published";
const factsOf = (rules: (typeof FILING_RULES)[number]): (FilingFact | FilingDate)[] => [rules.deadline, rules.primary, ...Object.values(rules.toFile), ...(rules.note ? [rules.note] : [])];

describe("filing deadlines", () => {
  it("covers the four 2027 legislatures and Texas's 2028 primary", () => {
    expect(FILING_RULES.map((rules) => [rules.stateCode, rules.electionYear, when(rules.deadline), when(rules.primary)])).toEqual([
      ["MS", 2027, ["2027-02-01", "5 p.m."], ["2027-08-03", undefined]],
      ["NJ", 2027, ["2027-03-29", "before 4 p.m."], ["2027-06-08", undefined]],
      ["VA", 2027, ["2027-04-01", "5 p.m."], ["2027-06-15", undefined]],
      ["LA", 2027, ["2027-08-05", "4:30 p.m."], ["2027-10-09", undefined]],
      ["TX", 2028, ["2027-12-13", "6 p.m."], ["2028-03-07", undefined]],
    ]);
  });

  it("finds the words behind every fact in its retained source", () => {
    for (const rules of FILING_RULES) for (const fact of factsOf(rules)) {
      expect(fact.evidence.length, rules.stateCode).toBeGreaterThan(0);
      for (const { sourceId, quote } of fact.evidence) expect(retainedText(sourceId), `${rules.stateCode} ${sourceId}`).toContain(quote);
    }
  });

  it("uses every source it retains", () => {
    const used = new Set(FILING_RULES.flatMap((rules) => factsOf(rules).flatMap((fact) => fact.evidence.map(({ sourceId }) => sourceId))));
    expect(FILING_ADAPTERS.flatMap((adapter) => adapter.sources.map((source) => source.id)).filter((id) => !used.has(id))).toEqual([]);
  });

  it("says a rule is not published, and when that was checked", () => {
    const mississippi = filingFor("MS", "state_house", 2027)!, texas = filingFor("TX", "state_senate", 2028)!;
    expect(FILING_CHECKED_ON).toBe("2026-12-22");
    expect(mississippi.toFile).toMatchObject({ status: "not_published", checkedOn: FILING_CHECKED_ON });
    expect(texas.toFile).toMatchObject({ status: "not_published", checkedOn: FILING_CHECKED_ON });
    expect(texas.toFile.text).toContain("$1,250");
  });

  it("gives each chamber its own signature and fee rule", () => {
    expect(filingFor("VA", "state_senate", 2027)!.toFile.text).toContain("250 signatures");
    expect(filingFor("VA", "state_house", 2027)!.toFile.text).toContain("125 signatures");
    expect(filingFor("LA", "state_house", 2027)!.toFile.text).toContain("400 signatures");
    expect(filingFor("TX", "house", 2028)!.toFile.text).toContain("$3,125");
  });

  it("stays silent for a seat whose filing calendar is not retained", () => {
    expect(filingFor("VA", "state_house", 2029)).toBeNull();
    expect(filingFor("VA", "house", 2028)).toBeNull();
    expect(filingFor("TX", "state_senate", 2030)).toBeNull();
    expect(filingFor("PA", "state_house", 2028)).toBeNull();
  });
});
