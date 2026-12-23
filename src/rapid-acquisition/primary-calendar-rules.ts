/**
 * Date rules as election statutes write them, and the calculator for them.
 * A rule is only trusted once it reproduces a date the state really used; the
 * test does that for every rule in the calendar.
 */

/** 0 is Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const SUNDAY = 0, MONDAY = 1, TUESDAY = 2, WEDNESDAY = 3, THURSDAY = 4, FRIDAY = 5, SATURDAY = 6;

interface Shift {
  /** -1 for a rule that falls in the year before the election. */
  readonly yearOffset?: -1;
  /** A date on a weekend, or on one of `holidays` ("MM-DD"), moves to the next business day. */
  readonly roll?: Readonly<{ holidays: readonly string[] }>;
}

export type DateRule = Shift & Readonly<
  | { kind: "month_day"; month: number; day: number }
  /** `nth` -1 is the last such weekday of the month, -2 the one before it. */
  | { kind: "nth_weekday"; month: number; weekday: Weekday; nth: number }
  /** "The third Tuesday after the first Monday in March": `occurrence` 3 of `weekday` after the `anchorNth` `anchor`. */
  | { kind: "weekday_after_nth_weekday"; month: number; anchor: Weekday; anchorNth: number; weekday: Weekday; occurrence: number }
  | { kind: "days_after_nth_weekday"; month: number; anchor: Weekday; anchorNth: number; days: number }
  /** So many weeks before the November general election, on its weekday; `offLaborDay` moves the day after Labor Day one later. */
  | { kind: "weeks_before_general"; weeks: number; offLaborDay?: true }
  /** "The fifth business day in January": weekends and `holidays` ("MM-DD") do not count. */
  | { kind: "nth_business_day"; month: number; nth: number; holidays: readonly string[] }
  /** So many days after (before, when negative) the date another rule gives. */
  | { kind: "offset"; from: DateRule; days: number }
  /** "Whichever is later." */
  | { kind: "later_of"; rules: readonly DateRule[] }
  | { kind: "days_before_primary"; days: number }
  /** "The tenth Tuesday prior to the primary": the primary itself does not count. */
  | { kind: "weekday_before_primary"; weekday: Weekday; nth: number }
  | { kind: "days_after_primary"; days: number }
>;

const DAY = 86_400_000;
const utc = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day);
export const isoWeekday = (iso: string): Weekday => new Date(`${iso}T00:00:00Z`).getUTCDay() as Weekday;
const iso = (time: number): string => new Date(time).toISOString().slice(0, 10);
const weekdayOf = (time: number): number => new Date(time).getUTCDay();
const nthWeekday = (year: number, month: number, weekday: Weekday, nth: number): number => {
  if (nth < 0) {
    const last = utc(year, month + 1, 0);
    return last - ((weekdayOf(last) - weekday + 7) % 7 + 7 * (-nth - 1)) * DAY;
  }
  const first = utc(year, month, 1);
  return first + ((weekday - weekdayOf(first) + 7) % 7 + 7 * (nth - 1)) * DAY;
};

/** `year` is the election year; `primaryDate` is required by the rules that count from the primary. */
export function computeRuleDate(rule: DateRule, context: Readonly<{ year: number; primaryDate?: string | null }>): string {
  const year = context.year + (rule.yearOffset ?? 0);
  const primary = (): number => {
    if (!context.primaryDate) throw new Error(`PRIMARY_CALENDAR_PRIMARY_DATE_REQUIRED:${rule.kind}`);
    return Date.parse(`${context.primaryDate}T00:00:00Z`);
  };
  const time = ((): number => {
    switch (rule.kind) {
      case "month_day": return utc(year, rule.month, rule.day);
      case "nth_weekday": return nthWeekday(year, rule.month, rule.weekday, rule.nth);
      case "weekday_after_nth_weekday": {
        const anchor = nthWeekday(year, rule.month, rule.anchor, rule.anchorNth);
        return anchor + (((rule.weekday - rule.anchor + 6) % 7) + 1 + 7 * (rule.occurrence - 1)) * DAY;
      }
      case "days_after_nth_weekday": return nthWeekday(year, rule.month, rule.anchor, rule.anchorNth) + rule.days * DAY;
      case "weeks_before_general": {
        const date = nthWeekday(year, 11, MONDAY, 1) + (1 - 7 * rule.weeks) * DAY;
        return rule.offLaborDay && date === nthWeekday(year, 9, MONDAY, 1) + DAY ? date + DAY : date;
      }
      case "nth_business_day": {
        let date = utc(year, rule.month, 1), counted = 0;
        for (;;) {
          if (weekdayOf(date) !== SUNDAY && weekdayOf(date) !== SATURDAY && !rule.holidays.includes(iso(date).slice(5))) counted += 1;
          if (counted === rule.nth) return date;
          date += DAY;
        }
      }
      case "offset": return Date.parse(`${computeRuleDate(rule.from, context)}T00:00:00Z`) + rule.days * DAY;
      case "later_of": return Math.max(...rule.rules.map((each) => Date.parse(`${computeRuleDate(each, context)}T00:00:00Z`)));
      case "days_before_primary": return primary() - rule.days * DAY;
      case "weekday_before_primary": return primary() - (((weekdayOf(primary()) - rule.weekday + 6) % 7) + 1 + 7 * (rule.nth - 1)) * DAY;
      case "days_after_primary": return primary() + rule.days * DAY;
    }
  })();
  if (!rule.roll) return iso(time);
  let rolled = time;
  while (weekdayOf(rolled) === SUNDAY || weekdayOf(rolled) === SATURDAY || rule.roll.holidays.includes(iso(rolled).slice(5))) rolled += DAY;
  return iso(rolled);
}
