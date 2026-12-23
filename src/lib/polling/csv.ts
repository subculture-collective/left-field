/**
 * A small CSV reader and writer for the browser. It reads RFC 4180 quoting
 * (quoted fields, doubled quotes, commas and line breaks inside quotes), CRLF,
 * LF and CR line ends, and a leading byte-order mark. It also reads the tab-separated
 * text that comes from copying cells out of a spreadsheet.
 *
 * This is a separate copy of the idea in the server-side roster reader, which
 * lives in a file that imports `fs` and cannot be sent to the browser.
 */

export type Delimiter = "," | "\t" | ";";

/** Splits text into rows of fields. Blank lines are dropped. */
export function parseDelimited(text: string, delimiter: Delimiter = ","): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false, started = false;
  const endField = () => { row.push(field); field = ""; };
  const endRow = () => {
    endField();
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
    started = false;
  };
  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') { field += '"'; index++; } else quoted = false;
      } else field += char;
    } else if (char === '"' && !started) {
      quoted = true;
      started = true;
    } else if (char === delimiter) {
      endField();
      started = false;
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index++;
      endRow();
    } else {
      field += char;
      started = true;
    }
  }
  if (field !== "" || row.length > 0 || quoted) endRow();
  return rows;
}

/** Picks the delimiter that splits the first line into the most fields, ignoring quoted text. */
export function detectDelimiter(text: string): Delimiter {
  const first = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).split(/\r\n|\n|\r/, 1)[0] ?? "";
  let best: Delimiter = ",", bestCount = 0;
  for (const candidate of [",", "\t", ";"] as const) {
    const count = parseDelimited(first, candidate)[0]?.length ?? 0;
    if (count > bestCount) { best = candidate; bestCount = count; }
  }
  return best;
}

export interface Table {
  readonly headers: readonly string[];
  /** Every row has exactly `headers.length` cells. */
  readonly rows: readonly (readonly string[])[];
  readonly delimiter: Delimiter;
  /** Rows that had too few or too many cells. Short rows were padded with blanks; extra cells were dropped. */
  readonly shortRows: number;
  readonly longRows: number;
}

export const MAX_ROWS = 200_000;

/** Reads a header row and the records under it. Blank or repeated header names are made distinct. */
export function readTable(text: string): Table {
  const delimiter = detectDelimiter(text);
  const [head, ...body] = parseDelimited(text, delimiter);
  if (!head) return { headers: [], rows: [], delimiter, shortRows: 0, longRows: 0 };
  const seen = new Map<string, number>();
  const headers = head.map((raw, index) => {
    const name = raw.trim() || `column ${index + 1}`;
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name} (${count})`;
  });
  let shortRows = 0, longRows = 0;
  const rows = body.slice(0, MAX_ROWS).map((cells) => {
    if (cells.length < headers.length) { shortRows++; return [...cells, ...Array<string>(headers.length - cells.length).fill("")]; }
    if (cells.length > headers.length) { longRows++; return cells.slice(0, headers.length); }
    return cells;
  });
  return { headers, rows, delimiter, shortRows, longRows };
}

/**
 * A spreadsheet runs text that starts with = + @ (or a minus before a non-number) as a formula.
 * An apostrophe in front stops that when someone opens a download.
 */
export function csvCell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-(?:\d+\.?\d*|\.\d+)$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const toCsv = (rows: readonly (readonly (string | number | null | undefined)[])[]): string => `${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
