/**
 * Official candidate lists often print each candidate's street or postal address, a phone number or an email beside
 * the name. The repository keeps names, parties, offices and votes, never those. Each list that carries them has a
 * filter here that blanks the values and leaves the file's own format as it was: the header, the column count, the
 * delimiters, the tags. The parsers read the filtered bytes unchanged. Each filter comes with a checker that says
 * where a value is left (a line number and a rule, never the text), so `scripts/redact-candidate-addresses.ts
 * --check` can fail when one comes back.
 *
 * New Jersey's layout extracts have their own filter in `new-jersey-addresses.ts`; it predates this module.
 */

import { unzipSync, zipSync } from "fflate";

export interface ContactLeak {
  /** The line of the file, or for a JSON file the number of the candidate. */
  readonly line: number;
  /** What kind of value it is: the column, the field or the label, as the list names it. */
  readonly rule: string;
}

export interface ContactFilter {
  /** The text with every candidate's address, phone and email blanked and nothing else changed. */
  readonly blank: (text: string) => string;
  /** The values still in the text, one per value; empty when the text is clean. */
  readonly leaks: (text: string) => ContactLeak[];
}

const fail = (code: string): never => { throw new Error(`CANDIDATE_CONTACTS_${code}`); };

/**
 * A list's bytes as the text a filter reads. A workbook or other binary file goes in and out as Latin-1, one character
 * to a byte, so a filter can return exactly the bytes it was given; a text list is decoded by `decodeText`.
 */
export function listText(bytes: Buffer, binary: boolean | undefined): { text: string; encoding: "utf8" | "latin1" } {
  return binary ? { text: bytes.toString("latin1"), encoding: "latin1" } : decodeText(bytes);
}

/** A list's bytes as text and the encoding that gives the same bytes back: UTF-8, or Latin-1 for a file that is not UTF-8. */
export function decodeText(bytes: Buffer): { text: string; encoding: "utf8" | "latin1" } {
  const utf8 = bytes.toString("utf8");
  return Buffer.from(utf8, "utf8").equals(bytes) ? { text: utf8, encoding: "utf8" } : { text: bytes.toString("latin1"), encoding: "latin1" };
}

/** Offsets of each line start, for `lineAt`. */
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let index = text.indexOf("\n"); index >= 0; index = text.indexOf("\n", index + 1)) starts.push(index + 1);
  return starts;
}
function lineAt(starts: readonly number[], offset: number): number {
  let low = 0, high = starts.length - 1;
  while (low < high) { const mid = (low + high + 1) >> 1; if (starts[mid]! <= offset) low = mid; else high = mid - 1; }
  return low + 1;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** An email, a protected email or a mailto link anywhere in the text. For lists whose every email belongs to a candidate. */
export function emailLeaks(text: string): ContactLeak[] {
  const starts = lineStarts(text), leaks: ContactLeak[] = [];
  for (const match of text.matchAll(/data-cfemail=|mailto:|email-protection/gi)) leaks.push({ line: lineAt(starts, match.index!), rule: "email" });
  for (const match of text.matchAll(EMAIL)) leaks.push({ line: lineAt(starts, match.index!), rule: "email" });
  return leaks.sort((left, right) => left.line - right.line);
}

const PHONE = /(?<![\d.])(?:\(\d{3}\)\s?|\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d)/g;

/** A US phone number anywhere in the text. For lists that print no office number of their own. */
export function phoneLeaks(text: string): ContactLeak[] {
  const starts = lineStarts(text);
  return [...text.matchAll(PHONE)].map((match) => ({ line: lineAt(starts, match.index!), rule: "phone" }));
}

// --- Delimited tables (CSV with quoted fields, tab-separated text) --------------------------------------------------

interface Field { readonly start: number; readonly end: number }
interface TableRecord { readonly line: number; readonly fields: readonly Field[] }

/**
 * The fields of a delimited table as spans of the text, so a field can be replaced without touching its neighbours.
 * `quotes` is true for CSV, where a field may sit inside double quotes and hold the delimiter, a quote (doubled) or
 * a line break; a tab-separated list that has literal quote marks in a name is read with `quotes` false. A record
 * ends at a line feed; a carriage return before it belongs to the line ending, not the last field.
 */
function tableRecords(text: string, delimiter: string, quotes: boolean): TableRecord[] {
  const records: TableRecord[] = [];
  let fields: Field[] = [], start = 0, quoted = false, line = 1, recordLine = 1;
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    if (quotes && char === "\"" && (quoted || index === start)) {
      if (quoted && text[index + 1] === "\"") index++;
      else quoted = !quoted;
    } else if (!quoted && char === delimiter) { fields.push({ start, end: index }); start = index + 1; }
    else if (!quoted && char === "\n") {
      fields.push({ start, end: text[index - 1] === "\r" && index - 1 >= start ? index - 1 : index });
      records.push({ line: recordLine, fields }); fields = []; start = index + 1; recordLine = line + 1;
    }
    if (char === "\n") line++;
  }
  if (start < text.length) { fields.push({ start, end: text.length }); records.push({ line: recordLine, fields }); }
  return records.filter((record) => record.fields.length > 1 || text.slice(record.fields[0]!.start, record.fields[0]!.end) !== "");
}

const valueOf = (text: string, field: Field): string => {
  const raw = text.slice(field.start, field.end);
  return raw.startsWith("\"") ? raw.replace(/^"|"$/g, "").replace(/""/g, "\"") : raw;
};

/**
 * A filter for a table whose header names the columns that hold contacts. The values of those columns are emptied:
 * a quoted field stays quoted (`""`), so the table reads exactly as before, in the same number of columns.
 */
export function blankedColumns(options: Readonly<{ delimiter: "," | "\t"; quotes: boolean; columns: Readonly<Record<string, string>> }>): ContactFilter {
  const names = Object.keys(options.columns);
  const locate = (text: string, records: readonly TableRecord[]): { index: number; rule: string }[] => {
    const header = records[0] ?? fail("TABLE_EMPTY");
    const labels = header.fields.map((field) => valueOf(text, field).replace(/^\uFEFF/, "").trim());
    return names.map((name) => ({ index: labels.indexOf(name) >= 0 ? labels.indexOf(name) : fail(`COLUMN_MISSING:${name}`), rule: options.columns[name]! }));
  };
  return {
    blank(text) {
      const records = tableRecords(text, options.delimiter, options.quotes), columns = locate(text, records);
      const edits: { start: number; end: number; with: string }[] = [];
      for (const record of records.slice(1)) for (const { index } of columns) {
        const field = record.fields[index];
        if (!field) continue;
        const raw = text.slice(field.start, field.end);
        const empty = options.quotes && raw.startsWith("\"") ? "\"\"" : "";
        if (raw !== empty) edits.push({ start: field.start, end: field.end, with: empty });
      }
      edits.sort((left, right) => left.start - right.start);
      let out = "", cursor = 0;
      for (const edit of edits) { out += text.slice(cursor, edit.start) + edit.with; cursor = edit.end; }
      return out + text.slice(cursor);
    },
    leaks(text) {
      const records = tableRecords(text, options.delimiter, options.quotes), columns = locate(text, records), leaks: ContactLeak[] = [];
      for (const record of records.slice(1)) for (const { index, rule } of columns) {
        const field = record.fields[index];
        if (field && valueOf(text, field).trim() !== "") leaks.push({ line: record.line, rule });
      }
      return leaks;
    },
  };
}

// --- Delaware: filed-candidates page ----------------------------------------------------------------------------

const blankText = (text: string): string => text.replace(/\S(?:[\s\S]*\S)?/, "");
const DELAWARE_ADDRESS = /((?:Mailing|Residential) Address\s*:\s*<br\s*\/?>)((?:[^<]*[^<\s][^<]*<br\s*\/?>)+)/g;
const DELAWARE_VALUE = /((?:Email|Phone) #\d+\s*:)([^\r\n]*?)(?=\s*(?:<br\s*\/?>|\r?\n|<\/span>|$))/g;

/**
 * Delaware's page lists each filed candidate with a hidden block under the name: "Mailing Address:" and "Residential
 * Address:" with their two lines, then "Email #n:" (a Cloudflare-protected link, which still holds the address in
 * hex), "Phone #n:" and "Website:". The addresses, emails and phones go; the labels, the line breaks and the
 * campaign website stay.
 */
export const DELAWARE_CANDIDATES: ContactFilter = {
  blank: (text) => text
    .replace(DELAWARE_ADDRESS, (_all, head: string, lines: string) => head + lines.replace(/([^<]*)(<br\s*\/?>)/g, (_line, content: string, br: string) => blankText(content) + br))
    .replace(DELAWARE_VALUE, (_all, label: string) => label),
  leaks(text) {
    const starts = lineStarts(text), leaks: ContactLeak[] = [];
    for (const match of text.matchAll(DELAWARE_ADDRESS)) {
      let offset = match.index! + match[1]!.length;
      for (const line of match[2]!.split(/<br\s*\/?>/).slice(0, -1)) { leaks.push({ line: lineAt(starts, offset + line.search(/\S/)), rule: "address" }); offset += line.length; }
    }
    for (const match of text.matchAll(DELAWARE_VALUE)) if (match[2]!.trim() !== "") leaks.push({ line: lineAt(starts, match.index!), rule: match[1]!.startsWith("Email") ? "email" : "phone" });
    for (const leak of emailLeaks(text)) if (!leaks.some((seen) => seen.line === leak.line && seen.rule === "email")) leaks.push(leak);
    return leaks.sort((left, right) => left.line - right.line);
  },
};

// --- Kentucky: Secretary of State filings pages ---------------------------------------------------------------

const KENTUCKY_ROW = /(<tr class="boldleft"[^>]*>)([\s\S]*?)(<\/tr>)/g;
const KENTUCKY_CELL = /(<td\b[^>]*>)([\s\S]*?)(<\/td>)/g;

/**
 * Kentucky's filings tables hold six cells per candidate; the second is how to reach them: a mailing address, an
 * email link, or both. That cell is emptied and the other five stay.
 */
export const KENTUCKY_FILINGS: ContactFilter = {
  blank: (text) => text.replace(KENTUCKY_ROW, (_row, open: string, body: string, close: string) => {
    let cell = 0;
    return open + body.replace(KENTUCKY_CELL, (all, tag: string, _content: string, end: string) => cell++ === 1 ? tag + end : all) + close;
  }),
  leaks(text) {
    const starts = lineStarts(text), leaks: ContactLeak[] = [];
    for (const row of text.matchAll(KENTUCKY_ROW)) {
      const cells = [...row[2]!.matchAll(KENTUCKY_CELL)];
      if (cells[1] && cells[1][2]!.trim() !== "") leaks.push({ line: lineAt(starts, row.index! + row[1]!.length + cells[1].index!), rule: "contact" });
    }
    for (const leak of emailLeaks(text)) if (!leaks.some((seen) => seen.line === leak.line)) leaks.push(leak);
    return leaks.sort((left, right) => left.line - right.line);
  },
};

// --- Oklahoma: candidate list book -------------------------------------------------------------------------------

/** A filing line of the book: the filing number, the ballot name, then the candidate's city, as the parser reads it. */
const OKLAHOMA_FILER = /^(\f?\d{5}\s+\S.*?)\s+(?:[A-Z][a-z]+(?:[A-Z][a-z]+)*\.? )*[A-Z][a-z]+(?:[A-Z][a-z]+)*, OK\s*$/;

/**
 * The book prints no street address, only each filer's city of residence at the end of the filing line. The city is
 * taken off; the filing number and the ballot name stay.
 */
export const OKLAHOMA_BOOK: ContactFilter = {
  blank: (text) => text.split("\n").map((line) => OKLAHOMA_FILER.exec(line)?.[1] ?? line).join("\n"),
  leaks: (text) => text.split("\n").flatMap((line, index) => OKLAHOMA_FILER.test(line) ? [{ line: index + 1, rule: "city" }] : []),
};

// --- Colorado: biennial abstract ------------------------------------------------------------------------------------

/** The heading of the abstract's primary result pages. Every other page is left out, the directory of officials with their addresses and phones among them. */
export const COLORADO_PRIMARY_PAGE = "Primary Election Results - June 25, 2024";
const primaryPage = (page: string): boolean => page.split("\n").some((line) => line.trim() === COLORADO_PRIMARY_PAGE);

/** The abstract runs to 182 pages. The text keeps the primary's result pages; the others stay as empty pages, so page numbers hold. */
export const COLORADO_ABSTRACT: ContactFilter = {
  blank: (text) => text.split("\f").map((page) => primaryPage(page) ? page : "").join("\f"),
  leaks: (text) => {
    let line = 1;
    return text.split("\f").flatMap((page) => {
      const at = line;
      line += page.split("\n").length - 1;
      return page.trim() === "" || primaryPage(page) ? [] : [{ line: at, rule: "page" }];
    });
  },
};

// --- Connecticut: ballot lookup data -------------------------------------------------------------------------------

/** The part of the text that is the `candidateIds` object, found by brace matching so that no other key is touched. */
function candidateIdsSpan(text: string): { start: number; end: number } {
  const key = text.indexOf("\"candidateIds\":{");
  if (key < 0) return fail("CANDIDATE_IDS_MISSING");
  const start = key + "\"candidateIds\":".length;
  let depth = 0, inString = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index]!;
    if (inString) { if (char === "\\") index++; else if (char === "\"") inString = false; }
    else if (char === "\"") inString = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return { start, end: index + 1 };
  }
  return fail("CANDIDATE_IDS_UNTERMINATED");
}

/**
 * The Secretary of the State's ballot lookup file names each candidate with `AD`, the candidate's street address and
 * town, beside the name (`FN`, `MN`, `LN`, `NM`), the party and the town code. `AD` is emptied; the file's other
 * keys, among them the polling places, stay.
 */
export const CONNECTICUT_LOOKUP: ContactFilter = {
  blank(text) {
    const { start, end } = candidateIdsSpan(text);
    return text.slice(0, start) + text.slice(start, end).replace(/"AD":"(?:[^"\\]|\\.)*"/g, "\"AD\":\"\"") + text.slice(end);
  },
  leaks(text) {
    const { start, end } = candidateIdsSpan(text);
    const candidates = JSON.parse(text.slice(start, end)) as Record<string, { AD?: unknown }>;
    return Object.values(candidates).flatMap((candidate, index) => typeof candidate.AD === "string" && candidate.AD !== "" ? [{ line: index + 1, rule: "address" }] : []);
  },
};

// --- Delimited lists -------------------------------------------------------------------------------------------------

/** North Carolina's candidate listing: one row per candidate and county, with the candidate's address, phones and email. */
export const NORTH_CAROLINA_LISTING = blankedColumns({
  delimiter: ",", quotes: true,
  columns: { street_address: "address", city: "address", state: "address", zip_code: "address", phone: "phone", office_phone: "phone", business_phone: "phone", email: "email" },
});

/** South Dakota's candidate list: the candidate's mailing address in the last column. */
export const SOUTH_DAKOTA_LIST = blankedColumns({ delimiter: ",", quotes: true, columns: { "Mailing Address": "address" } });

/** Louisiana's candidate list: the candidate's address, phone and email. Race and gender are taken off too; nothing reads them. */
export const LOUISIANA_CANDIDATES = blankedColumns({
  delimiter: ",", quotes: true,
  columns: { Address: "address", City: "address", State: "address", Zip: "address", "Address Mismatch": "address", Phone: "phone", "Email Address": "email", Race: "race", Gender: "gender" },
});

/** Florida's candidate list: tab separated, with the candidate's address, county phone and email. A name may hold literal quote marks. */
export const FLORIDA_LIST = blankedColumns({
  delimiter: "\t", quotes: false,
  columns: { VoterID: "voter id", Addr1: "address", Addr2: "address", City: "address", State: "address", Zip: "address", Phone: "phone", Email: "email" },
});

// --- Workbooks (.xlsx) ------------------------------------------------------------------------------------------------

const WORKBOOK_SHEET = /^xl\/worksheets\/sheet\d+\.xml$/;
const WORKBOOK_CELL = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
const WORKBOOK_STRING = /<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g;
const WORKBOOK_TEXT = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
const cellAttribute = (attributes: string, name: string): string | undefined => attributes.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
const textOfXml = (xml: string): string => [...xml.matchAll(WORKBOOK_TEXT)].map((match) => match[1]!).join("");
const columnOf = (reference: string): string => reference.replace(/\d+$/, "");
const rowOf = (reference: string): number => Number(reference.replace(/^[A-Z]+/, ""));

type WorkbookCell = { readonly sheet: string; readonly start: number; readonly end: number; readonly reference: string; readonly style: string | undefined; readonly rule: string; readonly filled: boolean };
type WorkbookScan = {
  readonly files: Record<string, Uint8Array>;
  readonly sheets: ReadonlyMap<string, string>;
  readonly strings: readonly string[];
  readonly cells: readonly WorkbookCell[];
  /** The shared strings with a value that no cell at all points at. */
  readonly orphans: readonly number[];
};

/**
 * A filter for an .xlsx workbook whose first row names the columns that hold contacts. Those cells are emptied (the
 * cell stays, with its position and style), and so is every shared string that no remaining cell uses, so the values
 * are not left in `sharedStrings.xml` either. Every other part of the archive is copied as it is, and the sheet's
 * other cells are not touched, so the workbook reads exactly as before. A workbook with nothing to take out comes
 * back as it was given, byte for byte.
 */
export function workbookColumns(options: Readonly<{ columns: Readonly<Record<string, string>> }>): ContactFilter {
  const names = Object.keys(options.columns);
  const scan = (text: string): WorkbookScan => {
    let files: Record<string, Uint8Array>;
    try { files = unzipSync(new Uint8Array(Buffer.from(text, "latin1"))); } catch { return fail("WORKBOOK_UNREADABLE"); }
    const decoder = new TextDecoder("utf-8", { fatal: false });
    const sharedXml = files["xl/sharedStrings.xml"] ? decoder.decode(files["xl/sharedStrings.xml"]) : "";
    const strings = [...sharedXml.matchAll(WORKBOOK_STRING)].map((match) => textOfXml(match[0]));
    const sheets = new Map(Object.keys(files).filter((name) => WORKBOOK_SHEET.test(name)).sort().map((name) => [name, decoder.decode(files[name]!)] as const));
    const cells: WorkbookCell[] = [], used = new Set<number>();
    let located = 0;
    const valueOfCell = (attributes: string, body: string | undefined): string => {
      if (body === undefined) return "";
      const type = cellAttribute(attributes, "t");
      if (type === "s") { const index = Number(body.match(/<v>(\d+)<\/v>/)?.[1]); return strings[index] ?? ""; }
      return type === "inlineStr" ? textOfXml(body) : body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
    };
    for (const [sheet, xml] of sheets) {
      const labels = new Map<string, string>();
      for (const match of xml.matchAll(WORKBOOK_CELL)) {
        const reference = cellAttribute(match[1]!, "r");
        if (reference && rowOf(reference) === 1) labels.set(columnOf(reference), valueOfCell(match[1]!, match[2]).trim());
      }
      const targets = new Map([...labels].filter(([, label]) => names.includes(label)).map(([column, label]) => [column, options.columns[label]!] as const));
      if (targets.size === 0) continue;
      if (targets.size !== names.length) return fail("WORKBOOK_COLUMN_MISSING");
      located++;
      for (const match of xml.matchAll(WORKBOOK_CELL)) {
        const reference = cellAttribute(match[1]!, "r");
        const rule = reference ? targets.get(columnOf(reference)) : undefined;
        if (!reference || rule === undefined || rowOf(reference) < 2) {
          if (cellAttribute(match[1]!, "t") === "s") used.add(Number(match[2]?.match(/<v>(\d+)<\/v>/)?.[1]));
          continue;
        }
        if (cellAttribute(match[1]!, "t") === "s") used.add(Number(match[2]?.match(/<v>(\d+)<\/v>/)?.[1]));
        cells.push({ sheet, start: match.index!, end: match.index! + match[0].length, reference, style: cellAttribute(match[1]!, "s"), rule, filled: valueOfCell(match[1]!, match[2]).trim() !== "" });
      }
    }
    if (located === 0) return fail("WORKBOOK_COLUMNS_MISSING");
    for (const [sheet, xml] of sheets) {
      if (cells.some((cell) => cell.sheet === sheet)) continue;
      for (const match of xml.matchAll(WORKBOOK_CELL)) if (cellAttribute(match[1]!, "t") === "s") used.add(Number(match[2]?.match(/<v>(\d+)<\/v>/)?.[1]));
    }
    const orphans = strings.flatMap((value, index) => value.trim() !== "" && !used.has(index) ? [index] : []);
    return { files, sheets, strings, cells, orphans };
  };
  const blank = (text: string): string => {
      const found = scan(text), filled = found.cells.filter((cell) => cell.filled);
      if (filled.length === 0 && found.orphans.length === 0) return text;
      const files = { ...found.files }, encoder = new TextEncoder();
      for (const [sheet, xml] of found.sheets) {
        let out = "", cursor = 0;
        for (const cell of found.cells.filter((candidate) => candidate.sheet === sheet && candidate.filled)) {
          out += `${xml.slice(cursor, cell.start)}<c r="${cell.reference}"${cell.style === undefined ? "" : ` s="${cell.style}"`}/>`;
          cursor = cell.end;
        }
        if (cursor > 0) files[sheet] = encoder.encode(out + xml.slice(cursor));
      }
      const sharedXml = files["xl/sharedStrings.xml"] ? new TextDecoder().decode(files["xl/sharedStrings.xml"]) : null;
      if (sharedXml !== null) {
        // What the sheets still point at once the blanked cells are gone: every other string with a value is emptied.
        const remaining = new Set<number>();
        let references = 0;
        for (const [name, bytes] of Object.entries(files)) {
          if (!WORKBOOK_SHEET.test(name)) continue;
          for (const match of new TextDecoder().decode(bytes).matchAll(WORKBOOK_CELL)) {
            if (cellAttribute(match[1]!, "t") !== "s") continue;
            remaining.add(Number(match[2]?.match(/<v>(\d+)<\/v>/)?.[1]));
            references++;
          }
        }
        let index = 0;
        files["xl/sharedStrings.xml"] = encoder.encode(sharedXml
          .replace(WORKBOOK_STRING, (all) => { const own = index++; return found.strings[own]!.trim() !== "" && !remaining.has(own) ? "<si><t></t></si>" : all; })
          .replace(/(<sst\b[^>]*?\bcount=")\d+(")/, `$1${references}$2`));
      }
      return Buffer.from(zipSync(files, { mtime: new Date(2026, 0, 1) })).toString("latin1");
  };
  return {
    blank,
    leaks(text) {
      const found = scan(text), leaks: ContactLeak[] = [];
      for (const cell of found.cells) if (cell.filled) leaks.push({ line: rowOf(cell.reference), rule: cell.rule });
      for (const index of found.orphans) leaks.push({ line: index + 1, rule: "unused string" });
      // What the filter would leave: an email or phone number there is in a cell or part it does not blank.
      const left = scan(blank(text));
      const xml = Object.entries(left.files).filter(([name]) => name.endsWith(".xml") || name.endsWith(".rels")).map(([, bytes]) => new TextDecoder().decode(bytes)).join("\n");
      return [...leaks, ...emailLeaks(xml), ...phoneLeaks(xml)];
    },
  };
}

/** Virginia's federal candidate list: each campaign's email, phone and mailing address. The campaign website stays. */
export const VIRGINIA_FEDERAL_LIST = workbookColumns({
  columns: { "Campaign Email": "email", "Campaign Phone": "phone", "Campaign Address Line 1": "address", "Campaign Address Line 2": "address", "Campaign City": "address", "Campaign State": "address", "Campaign Zip": "address" },
});
