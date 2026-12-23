import { describe, expect, it } from "vitest";

import type { FilingEvidence } from "./filing-deadlines";
import { readRetainedSource, readSourceLock } from "./intake/source-lock";
import { PRIMARY_CALENDAR_ADAPTERS, primaryCalendar2028, primaryCalendarFor, primaryCalendarSource, type CalendarDate, type PrimaryCalendarRow } from "./primary-calendar-2028";
import { computeRuleDate, isoWeekday, SATURDAY, SUNDAY, TUESDAY, type DateRule } from "./primary-calendar-rules";
import { parsedSourceId } from "./state-legislative-general-results";

const lock = readSourceLock();
const texts = new Map<string, string>();
/** The retained source as one line of words: the PDF extract, or the page without its markup. */
function retainedText(sourceId: string): string {
  const cached = texts.get(sourceId);
  if (cached !== undefined) return cached;
  const source = primaryCalendarSource(sourceId), raw = readRetainedSource(lock, parsedSourceId(source)).bytes.toString("utf8");
  const words = source.pdfLayoutExtract ? raw : raw.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16))).replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code))).replace(/&rsquo;/g, "'");
  const text = words.replace(/\s+/g, " ");
  texts.set(sourceId, text);
  return text;
}

const rows = primaryCalendar2028();
const datesOf = (row: PrimaryCalendarRow): CalendarDate[] => [row.primaryDate, row.filingDeadline, ...(row.legislatureDeadline ? [row.legislatureDeadline] : []), ...(row.runoffDate ? [row.runoffDate] : [])];
const evidenceOf = (row: PrimaryCalendarRow): FilingEvidence[] => [
  ...datesOf(row).flatMap((date) => [...date.evidence, ...(date.basis === "statute" ? date.backCheck.evidence : [])]),
  ...(row.presidentialPrimary?.evidence ?? []), ...row.notes.flatMap((note) => note.evidence),
];
/** The weekday a rule names, when it names one. */
const namedWeekday = (rule: DateRule): number | null => "weekday" in rule ? rule.weekday : rule.kind === "weeks_before_general" ? TUESDAY : null;

describe("2028 primary calendar", () => {
  it("lists each state's deadline, primary and runoff, earliest deadline first", () => {
    expect(rows.map((row) => [row.stateCode, row.filingDeadline.date, row.primaryDate.date, row.runoffDate?.date ?? null])).toEqual([
      ["IL", "2027-11-08", "2028-03-21", null],
      ["AR", "2027-11-09", "2028-03-07", "2028-04-04"],
      ["AL", "2027-11-12", "2028-03-07", "2028-04-04"],
      ["CA", "2027-12-10", "2028-03-07", null],
      ["TX", "2027-12-13", "2028-03-07", "2028-05-23"],
      ["LA", "2027-12-17", "2028-03-25", "2028-05-06"],
      ["NC", "2027-12-17", "2028-03-07", "2028-05-16"],
      ["OH", "2027-12-22", "2028-03-21", null],
      ["MS", "2027-12-30", "2028-03-14", "2028-04-11"],
      ["KY", "2028-01-07", "2028-05-16", null],
      ["UT", "2028-01-07", "2028-06-27", null],
      ["MD", "2028-01-21", "2028-04-25", null],
      ["WV", "2028-01-29", "2028-05-09", null],
      ["NM", "2028-02-01", "2028-06-06", null],
      ["IN", "2028-02-04", "2028-05-02", null],
      ["PA", "2028-02-15", "2028-04-25", null],
      ["ID", "2028-02-25", "2028-05-16", null],
      ["NE", "2028-03-01", "2028-05-09", null],
      ["OR", "2028-03-07", "2028-05-16", null],
      ["MT", "2028-03-08", "2028-06-06", null],
      ["GA", "2028-03-10", "2028-05-23", "2028-06-20"],
      ["TN", "2028-03-14", "2028-08-03", null],
      ["ME", "2028-03-15", "2028-06-13", null],
      ["IA", "2028-03-17", "2028-06-06", null],
      ["NV", "2028-03-17", "2028-06-13", null],
      ["AZ", "2028-03-20", "2028-07-18", null],
      ["CO", "2028-03-21", "2028-06-27", null],
      ["NJ", "2028-03-27", "2028-06-06", null],
      ["MO", "2028-03-28", "2028-08-08", null],
      ["NY", "2028-04-06", "2028-06-27", null],
      ["VA", "2028-04-06", "2028-06-20", null],
      ["OK", "2028-04-07", "2028-06-20", "2028-08-22"],
      ["ND", "2028-04-10", "2028-06-13", null],
      ["MI", "2028-04-25", "2028-08-08", null],
      ["FL", "2028-04-28", "2028-08-22", null],
      ["WA", "2028-05-05", "2028-08-01", null],
      ["MA", "2028-05-09", null, null],
      ["VT", "2028-05-25", "2028-08-08", null],
      ["MN", "2028-05-30", "2028-08-08", null],
      ["AK", "2028-06-01", "2028-08-15", null],
      ["KS", "2028-06-01", "2028-08-01", null],
      ["WI", "2028-06-01", "2028-08-08", null],
      ["WY", "2028-06-02", "2028-08-22", null],
      ["CT", "2028-06-06", "2028-08-08", null],
      ["HI", "2028-06-06", "2028-08-12", null],
      ["RI", "2028-06-28", "2028-09-12", null],
      ["DE", "2028-07-11", "2028-09-12", null],
      ["NH", null, null, null],
      ["SC", null, "2028-06-13", "2028-06-27"],
      ["SD", null, "2028-06-06", "2028-08-01"],
    ]);
  });

  it("reproduces a date the state really used with every statute rule", () => {
    for (const row of rows) for (const date of datesOf(row)) {
      if (date.basis !== "statute") continue;
      const { backCheck } = date;
      expect([2024, 2026], row.stateCode).toContain(backCheck.year);
      expect(backCheck.evidence.length, row.stateCode).toBeGreaterThan(0);
      expect(computeRuleDate(backCheck.rule ?? date.rule, { year: backCheck.year, primaryDate: backCheck.primaryDate }), `${row.stateCode} ${date.text}`).toBe(backCheck.date);
      expect(computeRuleDate(date.rule, { year: 2028, primaryDate: row.primaryDate.date }), row.stateCode).toBe(date.date);
    }
  });

  it("gives real dates in order, on the weekdays the rules name", () => {
    for (const row of rows) {
      for (const date of datesOf(row)) {
        if (date.date === null) continue;
        expect(new Date(`${date.date}T00:00:00Z`).toISOString().slice(0, 10), row.stateCode).toBe(date.date);
        expect(isoWeekday(date.date), `${row.stateCode} ${date.date}`).not.toBe(SUNDAY);
        const weekday = date.basis === "statute" ? namedWeekday(date.rule) : null;
        if (weekday !== null) expect(isoWeekday(date.date), `${row.stateCode} ${date.date}`).toBe(weekday);
      }
      const { filingDeadline: { date: deadline }, primaryDate: { date: primary }, runoffDate } = row;
      if (deadline && isoWeekday(deadline) === SATURDAY) expect(row.stateCode).toBe("WV");
      if (deadline && primary) expect(deadline < primary, row.stateCode).toBe(true);
      const legislature = row.legislatureDeadline?.date;
      if (legislature && primary) expect(legislature < primary, row.stateCode).toBe(true);
      if (runoffDate?.date && primary) expect(primary < runoffDate.date, row.stateCode).toBe(true);
    }
  });

  it("finds the words behind every fact in its retained source", () => {
    for (const row of rows) {
      for (const date of datesOf(row)) expect(date.evidence.length, row.stateCode).toBeGreaterThan(0);
      for (const { sourceId, quote } of evidenceOf(row)) expect(retainedText(sourceId), `${row.stateCode} ${sourceId}`).toContain(quote);
    }
  });

  it("uses every source it retains", () => {
    const used = new Set(rows.flatMap(evidenceOf).map(({ sourceId }) => sourceId));
    expect(PRIMARY_CALENDAR_ADAPTERS.flatMap((adapter) => adapter.sources.map((source) => source.id)).filter((id) => !used.has(id))).toEqual([]);
  });

  it("looks a state up by its code", () => {
    expect(primaryCalendarFor("il")?.stateName).toBe("Illinois");
    expect(primaryCalendarFor("ZZ")).toBeNull();
  });
});

describe("date rules", () => {
  it("counts weekdays around month boundaries", () => {
    expect(computeRuleDate({ kind: "weekday_after_nth_weekday", month: 11, anchor: 1, anchorNth: 1, weekday: TUESDAY, occurrence: 1 }, { year: 2028 })).toBe("2028-11-07");
    expect(computeRuleDate({ kind: "nth_weekday", month: 2, weekday: TUESDAY, nth: -1 }, { year: 2028 })).toBe("2028-02-29");
    expect(computeRuleDate({ kind: "weekday_before_primary", weekday: TUESDAY, nth: 1 }, { year: 2028, primaryDate: "2028-03-07" })).toBe("2028-02-29");
    expect(computeRuleDate({ kind: "month_day", month: 3, day: 1, roll: { holidays: [] } }, { year: 2026 })).toBe("2026-03-02");
    // Labor Day 2026 is September 7; the eighth Tuesday before the election is the day after it.
    expect(computeRuleDate({ kind: "weeks_before_general", weeks: 8, offLaborDay: true }, { year: 2026 })).toBe("2026-09-09");
    expect(computeRuleDate({ kind: "weeks_before_general", weeks: 8, offLaborDay: true }, { year: 2028 })).toBe("2028-09-12");
    // January 1, 2028 is a Saturday and January 1, 2024 a Monday holiday.
    const fifth: DateRule = { kind: "nth_business_day", month: 1, nth: 5, holidays: ["01-01"] };
    expect(computeRuleDate(fifth, { year: 2028 })).toBe("2028-01-07");
    expect(computeRuleDate(fifth, { year: 2024 })).toBe("2024-01-08");
    expect(computeRuleDate({ kind: "later_of", rules: [fifth, { kind: "offset", from: fifth, days: -1 }] }, { year: 2028 })).toBe("2028-01-07");
    expect(() => computeRuleDate({ kind: "days_before_primary", days: 1 }, { year: 2028 })).toThrow("PRIMARY_DATE_REQUIRED");
  });
});
