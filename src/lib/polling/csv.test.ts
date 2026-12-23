import { describe, expect, it } from "vitest";

import { csvCell, detectDelimiter, parseDelimited, readTable, toCsv } from "./csv";

describe("parseDelimited", () => {
  it("reads quoted commas, doubled quotes and line breaks inside quotes", () => {
    const rows = parseDelimited('id,answer\n1,"rent, up"\n2,"she said ""no"""\n3,"two\nlines"\n');
    expect(rows).toEqual([["id", "answer"], ["1", "rent, up"], ["2", 'she said "no"'], ["3", "two\nlines"]]);
  });
  it("reads CRLF, bare CR and a final line with no line end", () => {
    expect(parseDelimited("a,b\r\n1,2\r\n3,4")).toEqual([["a", "b"], ["1", "2"], ["3", "4"]]);
    expect(parseDelimited("a,b\r1,2\r")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("drops a leading byte-order mark", () => {
    expect(parseDelimited("\uFEFFid,sex\n1,F\n")[0]).toEqual(["id", "sex"]);
  });
  it("keeps empty fields and skips blank lines", () => {
    expect(parseDelimited("a,b,c\n\n1,,3\n,,\n")).toEqual([["a", "b", "c"], ["1", "", "3"], ["", "", ""]]);
  });
  it("keeps a quote that is not at the start of a field", () => {
    expect(parseDelimited('5" tall,x\n')).toEqual([['5" tall', "x"]]);
  });
  it("keeps an unterminated quote's text rather than losing it", () => {
    expect(parseDelimited('a,"open\nstill')).toEqual([["a", "open\nstill"]]);
  });
  it("reads tabs", () => {
    expect(parseDelimited("a\tb\n1\t2", "\t")).toEqual([["a", "b"], ["1", "2"]]);
  });
});

describe("detectDelimiter", () => {
  it("chooses from the header line", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t");
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter('"a,b"\tc\n1\t2')).toBe("\t");
  });
});

describe("readTable", () => {
  it("pads short rows, trims long ones and counts both", () => {
    const table = readTable("a,b,c\n1,2\n1,2,3,4\n1,2,3\n");
    expect(table.rows).toEqual([["1", "2", ""], ["1", "2", "3"], ["1", "2", "3"]]);
    expect([table.shortRows, table.longRows]).toEqual([1, 1]);
  });
  it("names blank and repeated headers", () => {
    expect(readTable("a,,a,a\n1,2,3,4").headers).toEqual(["a", "column 2", "a (2)", "a (3)"]);
  });
  it("returns an empty table for empty text", () => {
    expect(readTable("")).toMatchObject({ headers: [], rows: [] });
  });
});

describe("csv output", () => {
  it("quotes fields that need it and uses CRLF", () => {
    expect(toCsv([["a", "b,c"], ['say "hi"', 3]])).toBe('a,"b,c"\r\n"say ""hi""",3\r\n');
  });
  it("blocks spreadsheet formulas but leaves negative numbers alone", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+1 555")).toBe("'+1 555");
    expect(csvCell("-cmd")).toBe("'-cmd");
    expect(csvCell("-5")).toBe("-5");
    expect(csvCell("-.5")).toBe("-.5");
    expect(csvCell("-1+cmd|x")).toBe("'-1+cmd|x");
    expect(csvCell(null)).toBe("");
  });
  it("round-trips through the reader", () => {
    const rows = [["id", "text"], ["1", 'a, "b"\nc']];
    expect(parseDelimited(toCsv(rows))).toEqual(rows);
  });
});
