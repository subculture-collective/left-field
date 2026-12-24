import { filingSource, FILING_CHECKED_ON, FILING_RULES, type FilingDate } from "@/rapid-acquisition/filing-deadlines";
import { primaryCalendar2028, primaryCalendarFor, primaryCalendarSource, PRIMARY_CALENDAR_CHECKED_ON, type CalendarDate } from "@/rapid-acquisition/primary-calendar-2028";
import { computeRuleDate } from "@/rapid-acquisition/primary-calendar-rules";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import type { PriorityChamber } from "./house-priority-index";
import { seatFacts } from "./seat-facts";

/**
 * Filing deadlines and primaries for 2027 and 2028 in one shape, for the
 * calendar page, its calendar file and a seat's own page.
 *
 * "printed": the state has published the date. "law": worked out from the
 * state's election law with a rule that reproduces a date the state really
 * used. "open": no date, and `text` says what is known.
 */
export interface FilingDay { readonly date: string | null; readonly time: string | null; readonly basis: "printed" | "law" | "open"; readonly text: string }
export interface FilingEntry {
  readonly id: string;
  readonly stateCode: string;
  readonly stateName: string;
  readonly year: 2027 | 2028;
  readonly offices: string;
  readonly chambers: readonly PriorityChamber[];
  readonly deadline: FilingDay;
  readonly primary: FilingDay;
  readonly runoff: FilingDay | null;
  readonly notes: readonly string[];
  readonly sources: readonly Readonly<{ url: string; label: string }>[];
}
export const FILING_CALENDAR_CHECKED_ON = PRIMARY_CALENDAR_CHECKED_ON > FILING_CHECKED_ON ? PRIMARY_CALENDAR_CHECKED_ON : FILING_CHECKED_ON;

const day = (from: CalendarDate): FilingDay => ({ date: from.date, time: "time" in from ? from.time ?? null : null, text: from.text, basis: from.basis === "official_calendar" ? "printed" : from.basis === "statute" ? "law" : "open" });
const printed = (from: FilingDate): FilingDay => from.status === "published" ? { date: from.date, time: from.time ?? null, basis: "printed", text: from.text } : { date: null, time: null, basis: "open", text: from.text };
function links(ids: readonly string[], source: (id: string) => Readonly<{ url: string; publisher: string; title: string }>): FilingEntry["sources"] {
  return [...new Set(ids)].map((id) => { const { url, publisher, title } = source(id); return { url, label: `${publisher}, ${title}` }; });
}

const LEGISLATURE: readonly PriorityChamber[] = ["state_house", "state_senate"];
/** Offices beyond the legislature whose candidates file by the same day in 2027. */
const WITH_GOVERNOR_2027 = new Set(["LA", "MS"]);

function kentucky2027(): FilingEntry {
  const row = primaryCalendarFor("KY")!, { primaryDate, filingDeadline } = row;
  if (primaryDate.basis !== "statute" || filingDeadline.basis !== "statute") throw new Error("FILING_CALENDAR_KENTUCKY_RULE");
  const primary = computeRuleDate(primaryDate.rule, { year: 2027 });
  return {
    id: "ky-2027-statewide", stateCode: "KY", stateName: row.stateName, year: 2027, offices: "Governor and other statewide offices", chambers: ["governor"], runoff: null, notes: [],
    deadline: { ...day(filingDeadline), date: computeRuleDate(filingDeadline.rule, { year: 2027, primaryDate: primary }) }, primary: { ...day(primaryDate), date: primary },
    sources: links([...filingDeadline.evidence, ...primaryDate.evidence].map((entry) => entry.sourceId), primaryCalendarSource),
  };
}

function build(): readonly FilingEntry[] {
  const inYear = new Set(seatFacts().filter((seat) => seat.nextElection === 2028 && LEGISLATURE.includes(seat.chamber)).map((seat) => seat.stateCode));
  const early = FILING_RULES.filter((rules) => rules.electionYear === 2027).map((rules): FilingEntry => {
    const facts = [rules.deadline, rules.primary, ...(rules.note ? [rules.note] : [])], governor = WITH_GOVERNOR_2027.has(rules.stateCode);
    return {
      id: `${rules.stateCode.toLowerCase()}-2027-legislature`, stateCode: rules.stateCode, stateName: US_STATE_NAMES[rules.stateCode]!, year: 2027, offices: governor ? "State legislature, governor and other statewide offices" : "State legislature", chambers: governor ? [...LEGISLATURE, "governor"] : LEGISLATURE,
      deadline: printed(rules.deadline), primary: printed(rules.primary), runoff: null, notes: rules.note ? [rules.note.text] : [], sources: links(facts.flatMap((fact) => fact.evidence.map((entry) => entry.sourceId)), filingSource),
    };
  });
  const late = primaryCalendar2028().flatMap((row): FilingEntry[] => {
    const separate = row.legislatureDeadline, legislature = inYear.has(row.stateCode), notes = [...row.notes, ...(row.presidentialPrimary ? [row.presidentialPrimary] : [])];
    const entry = (part: "congress" | "legislature", deadline: CalendarDate, offices: string, chambers: readonly PriorityChamber[]): FilingEntry => ({
      id: `${row.stateCode.toLowerCase()}-2028-${part}`, stateCode: row.stateCode, stateName: row.stateName, year: 2028, offices, chambers, deadline: day(deadline), primary: day(row.primaryDate), runoff: row.runoffDate ? day(row.runoffDate) : null, notes: notes.map((note) => note.text),
      sources: links([deadline, row.primaryDate, ...(row.runoffDate ? [row.runoffDate] : []), ...notes].flatMap((fact) => fact.evidence.map((quote) => quote.sourceId)), primaryCalendarSource),
    });
    return [
      entry("congress", row.filingDeadline, legislature && !separate ? "Congress and state legislature" : "Congress", ["house", "senate", ...(legislature && !separate ? LEGISLATURE : [])]),
      ...(separate && legislature ? [entry("legislature", separate, "State legislature", LEGISLATURE)] : []),
    ];
  });
  return [kentucky2027(), ...early, ...late].sort((left, right) => (left.deadline.date ?? `${left.year + 1}`).localeCompare(right.deadline.date ?? `${right.year + 1}`) || left.stateName.localeCompare(right.stateName));
}
let cache: readonly FilingEntry[] | undefined;
/** Earliest deadline first; an entry without one comes after its year's dates. */
export const filingCalendar = (): readonly FilingEntry[] => (cache ??= build());

/** The calendar entry for a seat's next election, or null when none covers it. */
export const filingEntryFor = (seat: Readonly<{ stateCode: string; chamber: PriorityChamber; nextElection: number | null }>): FilingEntry | null =>
  filingCalendar().find((entry) => entry.stateCode === seat.stateCode && entry.year === seat.nextElection && entry.chambers.includes(seat.chamber)) ?? null;

const easternDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
/** Whole days left, counted by the date in New York, so a US evening does not already read as the next day. */
export const daysUntil = (date: string, now: Date): number => Math.round((Date.parse(date) - Date.parse(easternDay.format(now))) / 86_400_000);

/** Whether the last day to file for a seat's next election has passed. False where no day is known. */
export function filingClosedFor(seat: Parameters<typeof filingEntryFor>[0], now = new Date()): boolean {
  const date = filingEntryFor(seat)?.deadline.date;
  return date != null && daysUntil(date, now) < 0;
}

/* ---------- calendar file ---------- */
const escape = (text: string): string => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lines are at most 75 bytes; the rest continues after a space (RFC 5545, 3.1). */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let part = "", size = 0;
  for (const character of line) {
    const bytes = new TextEncoder().encode(character).length;
    if (size + bytes > (parts.length === 0 ? 75 : 74)) { parts.push(part); part = ""; size = 0; }
    part += character; size += bytes;
  }
  return [...parts, part].join("\r\n ");
}
const compact = (date: string): string => date.replace(/-/g, "");
const BASIS_WORDS = { printed: "The state has published this date.", law: "Worked out from the state’s election law; the state has not published it yet.", open: "" } as const;

/** One all-day event. Two with the same `uid` are one day in a calendar, and only the first is written. */
export interface CalendarEvent { readonly uid: string; readonly date: string; readonly summary: string; readonly description: string; readonly url: string }
export function calendarFile(name: string, checkedOn: string, events: readonly CalendarEvent[]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SUBCULT//Left Field filing calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${escape(name)}`], seen = new Set<string>();
  for (const { uid, date, summary, description, url } of events) {
    if (seen.has(uid)) continue;
    seen.add(uid);
    const next = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    lines.push("BEGIN:VEVENT", `UID:${uid}@left-field.subcult.tv`, `DTSTAMP:${compact(checkedOn)}T000000Z`, `DTSTART;VALUE=DATE:${compact(date)}`, `DTEND;VALUE=DATE:${compact(next)}`, `SUMMARY:${escape(summary)}`, `DESCRIPTION:${escape(description)}`, `URL:${url}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  return `${[...lines, "END:VCALENDAR"].map(foldLine).join("\r\n")}\r\n`;
}

/** Every dated deadline, primary and runoff as all-day events. */
export function filingCalendarFile(entries: readonly FilingEntry[], page: string): string {
  const events: CalendarEvent[] = [];
  const event = (entry: FilingEntry, kind: string, title: string, on: FilingDay): void => {
    // Two entries of one state share a primary, so its id leaves out the office.
    if (on.date) events.push({
      uid: `${kind === "deadline" ? entry.id : `${entry.stateCode.toLowerCase()}-${entry.year}`}-${kind}`, date: on.date, summary: `${entry.stateName}: ${title}`, url: `${page}#${entry.id}`,
      description: [on.time ? `Due ${/^before/.test(on.time) ? "" : "by "}${on.time.replace(/\.$/, "")}.` : "", on.text, BASIS_WORDS[on.basis], `Checked ${FILING_CALENDAR_CHECKED_ON}. Confirm with the state before you rely on it.`].filter(Boolean).join(" "),
    });
  };
  for (const entry of entries) {
    event(entry, "deadline", `filing deadline, ${entry.offices.charAt(0).toLowerCase() === "s" || entry.offices.startsWith("Governor") ? entry.offices.charAt(0).toLowerCase() + entry.offices.slice(1) : entry.offices}`, entry.deadline);
    event(entry, "primary", "primary", entry.primary);
    if (entry.runoff) event(entry, "runoff", "primary runoff", entry.runoff);
  }
  return calendarFile("Left Field filing calendar", FILING_CALENDAR_CHECKED_ON, events);
}
