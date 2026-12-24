import { describe, expect, it } from "vitest";

import { daysUntil, filingCalendar, filingCalendarFile, filingClosedFor, filingEntryFor, FILING_CALENDAR_CHECKED_ON, foldLine, type FilingDay, type FilingEntry } from "./filing-calendar";

const octets = (text: string): number => new TextEncoder().encode(text).length;
const unfold = (text: string): string => text.replace(/\r\n /g, "");
const open: FilingDay = { date: null, time: null, basis: "open", text: "" };
const entry = (patch: Partial<FilingEntry>): FilingEntry => ({ id: "zz-2028-congress", stateCode: "ZZ", stateName: "Zedland", year: 2028, offices: "Congress", chambers: ["house"], deadline: open, primary: open, runoff: null, notes: [], sources: [], ...patch });
const printed = (date: string, patch: Partial<FilingDay> = {}): FilingDay => ({ date, time: null, basis: "printed", text: "", ...patch });

describe("filingCalendar", () => {
  const entries = filingCalendar();

  it("lists the earliest deadline first, and the entries without a date last", () => {
    const dated = entries.filter((row) => row.deadline.date !== null), undated = entries.filter((row) => row.deadline.date === null);
    expect(undated.length).toBeGreaterThan(0);
    expect(entries.slice(0, dated.length)).toEqual(dated);
    expect(dated.map((row) => row.deadline.date)).toEqual(dated.map((row) => row.deadline.date).sort());
    expect(undated.map((row) => row.stateName)).toEqual(undated.map((row) => row.stateName).sort((left, right) => left.localeCompare(right)));
    for (const row of undated) expect(row.deadline.basis).toBe("open");
  });

  it("starts with Kentucky's 2027 deadline, worked out from its law", () => {
    expect(entries[0]).toMatchObject({ id: "ky-2027-statewide", stateCode: "KY", year: 2027, chambers: ["governor"], deadline: { date: "2027-01-08", basis: "law" }, primary: { date: "2027-05-18", basis: "law" } });
    expect(entries.find((row) => row.stateCode === "KY" && row.year === 2027)).toBe(entries[0]);
  });

  it("gives each entry its own id, a state name and a source", () => {
    const ids = entries.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const row of entries) {
      expect(row.id, row.id).toMatch(/^[a-z]{2}-20(27|28)-(statewide|legislature|congress)$/);
      expect(row.stateName.length, row.id).toBeGreaterThan(2);
      expect(row.sources.length, row.id).toBeGreaterThan(0);
      expect(row.year === 2027 || row.year === 2028, row.id).toBe(true);
    }
  });

  it("is built once", () => {
    expect(filingCalendar()).toBe(entries);
  });
});

describe("filingEntryFor", () => {
  it("counts filing as closed from the day after the last day", () => {
    const seat = { stateCode: "MS", chamber: "state_house", nextElection: 2027 } as const;
    expect(filingClosedFor(seat, new Date("2027-02-01T20:00:00Z"))).toBe(false);
    expect(filingClosedFor(seat, new Date("2027-02-02T20:00:00Z"))).toBe(true);
    expect(filingClosedFor({ ...seat, nextElection: null }, new Date("2030-01-01T20:00:00Z"))).toBe(false);
  });
  it("finds the entry for a House seat's next election", () => {
    expect(filingEntryFor({ stateCode: "NY", chamber: "house", nextElection: 2028 })?.id).toBe("ny-2028-congress");
    expect(filingEntryFor({ stateCode: "NJ", chamber: "house", nextElection: 2028 })?.id).toBe("nj-2028-congress");
  });

  it("gives New Mexico's legislature its own row, with its own deadline", () => {
    const house = filingEntryFor({ stateCode: "NM", chamber: "house", nextElection: 2028 })!, lower = filingEntryFor({ stateCode: "NM", chamber: "state_house", nextElection: 2028 })!, upper = filingEntryFor({ stateCode: "NM", chamber: "state_senate", nextElection: 2028 })!;
    expect(house.id).toBe("nm-2028-congress");
    expect(lower.id).toBe("nm-2028-legislature");
    expect(upper).toBe(lower);
    expect(lower.deadline.date).not.toBe(house.deadline.date);
    expect(lower.chambers).toEqual(["state_house", "state_senate"]);
  });

  it("gives Florida's legislature its own row, and none for a Senate seat not up in 2028", () => {
    expect(filingEntryFor({ stateCode: "FL", chamber: "state_house", nextElection: 2028 })?.id).toBe("fl-2028-legislature");
    expect(filingEntryFor({ stateCode: "FL", chamber: "state_senate", nextElection: 2028 })?.id).toBe("fl-2028-legislature");
    expect(filingEntryFor({ stateCode: "FL", chamber: "house", nextElection: 2028 })?.id).toBe("fl-2028-congress");
    expect(filingEntryFor({ stateCode: "FL", chamber: "state_senate", nextElection: 2030 })).toBeNull();
  });

  it("finds the 2027 entries by chamber", () => {
    expect(filingEntryFor({ stateCode: "NJ", chamber: "state_house", nextElection: 2027 })?.id).toBe("nj-2027-legislature");
    expect(filingEntryFor({ stateCode: "LA", chamber: "governor", nextElection: 2027 })?.id).toBe("la-2027-legislature");
    expect(filingEntryFor({ stateCode: "KY", chamber: "governor", nextElection: 2027 })?.id).toBe("ky-2027-statewide");
    expect(filingEntryFor({ stateCode: "KY", chamber: "state_house", nextElection: 2027 })).toBeNull();
  });

  it("finds nothing for a seat with no next election or no calendar row", () => {
    expect(filingEntryFor({ stateCode: "NY", chamber: "house", nextElection: null })).toBeNull();
    expect(filingEntryFor({ stateCode: "NY", chamber: "house", nextElection: 2030 })).toBeNull();
    expect(filingEntryFor({ stateCode: "ZZ", chamber: "house", nextElection: 2028 })).toBeNull();
  });
});

describe("daysUntil", () => {
  it("counts whole days by the date in New York, and is 0 all through the day itself", () => {
    expect(daysUntil("2027-01-08", new Date("2027-01-07T00:00:00-05:00"))).toBe(1);
    expect(daysUntil("2027-01-08", new Date("2027-01-07T23:59:59-05:00"))).toBe(1);
    expect(daysUntil("2027-01-08", new Date("2027-01-08T00:00:00-05:00"))).toBe(0);
    expect(daysUntil("2027-01-08", new Date("2027-01-08T23:59:59-05:00"))).toBe(0);
    expect(daysUntil("2027-01-08", new Date("2027-01-09T00:00:00-05:00"))).toBe(-1);
    expect(daysUntil("2027-01-08", new Date("2026-12-23T15:00:00Z"))).toBe(16);
  });

  it("counts across a month, a year, a leap day and the change of the clocks", () => {
    expect(daysUntil("2027-03-01", new Date("2027-02-27T12:00:00Z"))).toBe(2);
    expect(daysUntil("2028-03-01", new Date("2028-02-27T12:00:00Z"))).toBe(3);
    expect(daysUntil("2028-01-01", new Date("2027-12-31T23:00:00Z"))).toBe(1);
    expect(daysUntil("2027-03-15", new Date("2027-03-13T12:00:00Z"))).toBe(2);
  });

  it("does not move to the next day in a US evening", () => {
    // 8 p.m. in New York on the 7th is already the 8th in UTC.
    expect(daysUntil("2027-01-08", new Date("2027-01-08T01:00:00Z"))).toBe(1);
  });
});

describe("foldLine", () => {
  it("leaves a line of 75 octets or fewer alone", () => {
    expect(foldLine("")).toBe("");
    expect(foldLine("SUMMARY:short")).toBe("SUMMARY:short");
    expect(foldLine("x".repeat(75))).toBe("x".repeat(75));
  });

  it("folds a longer line at 75 octets, then every 74 with a leading space", () => {
    expect(foldLine("x".repeat(76))).toBe(`${"x".repeat(75)}\r\n x`);
    expect(foldLine("x".repeat(75 + 74))).toBe(`${"x".repeat(75)}\r\n ${"x".repeat(74)}`);
    expect(foldLine("x".repeat(75 + 74 + 1))).toBe(`${"x".repeat(75)}\r\n ${"x".repeat(74)}\r\n x`);
  });

  it("keeps every line within 75 octets and unfolds to the original, multi-byte characters included", () => {
    const lines = ["a".repeat(500), "’".repeat(100), "é".repeat(120), `DESCRIPTION:${"Worked out from the state’s election law; ".repeat(12)}`, "漢字".repeat(60), `${"x".repeat(73)}’tail`, "😀".repeat(40), `${"x".repeat(72)}😀😀 end`];
    for (const line of lines) {
      const folded = foldLine(line);
      for (const [index, part] of folded.split("\r\n").entries()) expect(octets(part), `${line.slice(0, 20)} part ${index}`).toBeLessThanOrEqual(75);
      expect(unfold(folded)).toBe(line);
      // A character is never cut in half.
      expect(folded).not.toContain("\uFFFD");
    }
  });

  it("starts a new line instead of splitting a character that would pass the limit", () => {
    expect(foldLine(`${"x".repeat(74)}’`)).toBe(`${"x".repeat(74)}\r\n ’`);
    expect(foldLine(`${"x".repeat(73)}’`)).toBe(`${"x".repeat(73)}\r\n ’`);
    expect(foldLine(`${"x".repeat(72)}’`)).toBe(`${"x".repeat(72)}’`);
  });
});

describe("filingCalendarFile", () => {
  const page = "https://left-field.subcult.tv/calendar", entries = filingCalendar(), file = filingCalendarFile(entries, page), lines = unfold(file).split("\r\n");

  it("is a calendar with CRLF line ends and nothing else", () => {
    expect(file.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//SUBCULT//Left Field filing calendar//EN\r\n")).toBe(true);
    expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(file.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const physical of file.split("\r\n")) expect(octets(physical)).toBeLessThanOrEqual(75);
  });

  it("has one event for each dated deadline, primary and runoff, a shared primary counted once", () => {
    const days = new Set<string>();
    for (const row of entries) {
      if (row.deadline.date) days.add(`${row.id}-deadline`);
      if (row.primary.date) days.add(`${row.stateCode}-${row.year}-primary`);
      if (row.runoff?.date) days.add(`${row.stateCode}-${row.year}-runoff`);
    }
    expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(days.size);
    expect(lines.filter((line) => line === "END:VEVENT")).toHaveLength(days.size);
    expect(lines.filter((line) => line.startsWith("UID:"))).toHaveLength(days.size);
    expect(lines.filter((line) => line.startsWith("DTSTART;VALUE=DATE:"))).toHaveLength(days.size);
  });

  it("gives every event a stable, unique id that stays the same when the file is made again", () => {
    const ids = lines.filter((line) => line.startsWith("UID:"));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^UID:[a-z]{2}-20(27|28)(-(statewide|legislature|congress))?-(deadline|primary|runoff)@left-field\.subcult\.tv$/);
    expect(ids).toContain("UID:ky-2027-statewide-deadline@left-field.subcult.tv");
    expect(filingCalendarFile(entries, page)).toBe(file);
    expect(lines.filter((line) => line.startsWith("DTSTAMP:"))).toEqual(lines.filter((line) => line.startsWith("UID:")).map(() => `DTSTAMP:${FILING_CALENDAR_CHECKED_ON.replace(/-/g, "")}T000000Z`));
  });

  it("writes Kentucky's deadline as an all-day event for 8 January 2027", () => {
    const start = lines.indexOf("UID:ky-2027-statewide-deadline@left-field.subcult.tv");
    expect(lines.slice(start, start + 4)).toEqual(["UID:ky-2027-statewide-deadline@left-field.subcult.tv", expect.stringMatching(/^DTSTAMP:\d{8}T000000Z$/), "DTSTART;VALUE=DATE:20270108", "DTEND;VALUE=DATE:20270109"]);
    expect(lines[start + 4]).toBe("SUMMARY:Kentucky: filing deadline\\, governor and other statewide offices");
    expect(lines[start + 5]).toMatch(/^DESCRIPTION:Due by 4 p\.m\. The first Friday following the first Monday in January\. Worked out from the state’s election law\\; the state has not published it yet\. Checked \d{4}-\d{2}-\d{2}\./);
    expect(lines.slice(start + 6, start + 9)).toEqual([`URL:${page}#ky-2027-statewide`, "TRANSP:TRANSPARENT", "END:VEVENT"]);
  });

  it("writes a primary that two entries of one state share once", () => {
    expect(lines.filter((line) => line.startsWith("UID:nm-2028-primary@"))).toHaveLength(1);
    expect(entries.filter((row) => row.stateCode === "NM" && row.year === 2028)).toHaveLength(2);
  });

  it("leaves out an entry with no date", () => {
    const undated = entries.find((row) => row.id === "ma-2028-legislature")!;
    expect([undated.deadline.date, undated.primary.date]).toEqual([null, null]);
    expect(lines.some((line) => line.startsWith("UID:ma-2028-legislature-"))).toBe(false);
    expect(filingCalendarFile([entry({})], page).split("\r\n").filter((line) => line === "BEGIN:VEVENT")).toHaveLength(0);
  });

  it("escapes backslashes, semicolons, commas and line breaks", () => {
    const text = filingCalendarFile([entry({ stateName: "Zed, Land", offices: "Congress; state, legislature", deadline: printed("2028-03-01", { time: "before 4 p.m.", text: "Files at the clerk, room 4; bring ID\\badge.\nSecond line." }) })], page);
    const event = unfold(text).split("\r\n");
    expect(event).toContain("SUMMARY:Zed\\, Land: filing deadline\\, Congress\\; state\\, legislature");
    expect(event.find((line) => line.startsWith("DESCRIPTION:"))).toBe(`DESCRIPTION:Due before 4 p.m. Files at the clerk\\, room 4\\; bring ID\\\\badge.\\nSecond line. The state has published this date. Checked ${FILING_CALENDAR_CHECKED_ON}. Confirm with the state before you rely on it.`);
    expect(event).toContain("DTSTART;VALUE=DATE:20280301");
    expect(event.filter((line) => /^[^A-Z]/.test(line) && line !== "")).toEqual([]);
  });

  it("ends an all-day event the next calendar day, across a leap day and a new year", () => {
    const text = unfold(filingCalendarFile([entry({ id: "aa-2028-congress", stateCode: "AA", deadline: printed("2028-02-29") }), entry({ id: "bb-2028-congress", stateCode: "BB", deadline: printed("2028-12-31") })], page));
    expect(text).toContain("DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301");
    expect(text).toContain("DTSTART;VALUE=DATE:20281231\r\nDTEND;VALUE=DATE:20290101");
  });

  it("adds a runoff as its own event, once for the state", () => {
    const text = unfold(filingCalendarFile([entry({ deadline: printed("2028-01-10"), primary: printed("2028-03-07"), runoff: printed("2028-04-04") })], page));
    expect(text).toContain("UID:zz-2028-runoff@left-field.subcult.tv");
    expect(text).toContain("SUMMARY:Zedland: primary runoff");
    expect(text).toContain("DTSTART;VALUE=DATE:20280404");
  });

  it("says when the date is the state's own and when it is worked out", () => {
    const printedText = unfold(filingCalendarFile([entry({ deadline: printed("2028-01-10") })], page)), lawText = unfold(filingCalendarFile([entry({ deadline: { ...printed("2028-01-10"), basis: "law" } })], page));
    expect(printedText).toContain("The state has published this date.");
    expect(lawText).toContain("Worked out from the state’s election law; the state has not published it yet.".replace(";", "\\;"));
  });
});
