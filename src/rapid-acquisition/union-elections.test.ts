import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { cellReference } from "./intake/workbook";
import { parseElectionReport, parseUnionElections, readUnionElections, unionElectionsText } from "./union-elections";

const HEAD = ["Region", "Case Number", "Case ID", "Case Name", "Case Type", "Dispute Unit City", "Dispute Unit State", "Election Held Date", "Num Eligible Voters", "Valid Votes Against", "Votes for Labor Org 1", "Labor Org 1 Name"];
const ONE = [...HEAD, "Cert of Rep (Win)", "Cert of Results (Loss)", "Closed Date"], TWO = [...HEAD, "Votes for Labor Org 2", "Labor Org 2 Name", "Cert of Rep (Win)", "Cert of Results (Loss)", "Union To Certify", "Closed Date"];
function workbook(rows: readonly (readonly (string | number)[])[]): Buffer {
  const cells = rows.map((row, y) => `<row r="${y + 1}">${row.map((value, x) => value === "" ? "" : typeof value === "number" ? `<c r="${cellReference(x + 1, y + 1)}"><v>${value}</v></c>` : `<c r="${cellReference(x + 1, y + 1)}" t="inlineStr"><is><t>${value.replace(/&/g, "&amp;")}</t></is></c>`).join("")}</row>`).join("");
  return Buffer.from(zipSync({
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="NLRB Elections" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData>${cells}</sheetData></worksheet>`),
  }));
}
const day = 46_000, row = (over: Partial<Record<string, string | number>>, columns = ONE): (string | number)[] => { const base: Record<string, string | number> = { Region: "01", "Case Number": "01-RC-100001", "Case Name": "Mill | Sons", "Case Type": "RC", "Dispute Unit City": "Boston", "Dispute Unit State": "MA", "Election Held Date": day, "Num Eligible Voters": 20, "Valid Votes Against": 4, "Votes for Labor Org 1": 9, "Labor Org 1 Name": "Local 1", "Closed Date": day + 7, ...over }; return columns.map((name) => base[name] ?? ""); };

describe("the Labor Board's election reports", () => {
  it("reads each table by its own headings and leaves out polls on the union shop", () => {
    const report = parseElectionReport(workbook([
      ["Total Elections", 3, 0.5], ONE, row({ "Cert of Rep (Win)": "WON" }), row({ "Case Number": "01-RD-100002", "Case Type": "RD", "Cert of Results (Loss)": "LOSS", "Votes for Labor Org 1": 2, "Election Held Date": "" }),
      TWO, row({ "Case Number": "01-RC-100003", "Votes for Labor Org 2": 6, "Labor Org 2 Name": "Local 2", "Cert of Rep (Win)": "WON", "Union To Certify": "Local 2" }, TWO), row({ "Case Number": "01-UD-100004", "Case Type": "UD" }),
    ]), "NLRB Elections");
    expect(report.stated).toBe(3);
    expect(report.elections).toEqual([
      { caseNumber: "01-RC-100001", kind: "RC", held: "2025-12-09", closed: "2025-12-16", stateCode: "MA", city: "Boston", employer: "Mill / Sons", union: "Local 1", eligible: 20, votesFor: 9, votesAgainst: 4, won: true },
      expect.objectContaining({ caseNumber: "01-RD-100002", held: null, won: false }),
      expect.objectContaining({ caseNumber: "01-RC-100003", union: "Local 2", votesFor: 15, won: true }),
    ]);
    expect(parseUnionElections(unionElectionsText(report.elections))).toHaveLength(3);
  });

  it("goes by the votes when a certificate of results hides who won", () => {
    const results = parseElectionReport(workbook([ONE, row({ "Cert of Results (Loss)": "LOSS" }), row({ "Cert of Rep (Win)": "WON", "Cert of Results (Loss)": "LOSS", "Votes for Labor Org 1": 3 }), row({ "Cert of Results (Loss)": "LOSS", "Votes for Labor Org 1": 4 })]), "NLRB Elections");
    expect(results.elections.map(({ won }) => won)).toEqual([true, false, false]);
  });

  it("stops at a case with no result or an unknown kind", () => {
    expect(() => parseElectionReport(workbook([ONE, row({})]), "NLRB Elections")).toThrow("UNION_ELECTIONS_RESULT");
    expect(() => parseElectionReport(workbook([ONE, row({ "Case Type": "AC", "Cert of Rep (Win)": "WON" })]), "NLRB Elections")).toThrow("UNION_ELECTIONS_KIND");
    expect(() => parseUnionElections("CASE\n")).toThrow("UNION_ELECTIONS_HEADER");
  });

  it("retains six years of them", () => {
    const rows = readUnionElections();
    expect(rows.length).toBeGreaterThan(8_700);
    expect(rows[0]!.closed.slice(0, 7)).toBe("2020-10");
    expect(rows.filter(({ eligible, votesFor, votesAgainst }) => votesFor + votesAgainst > eligible).length).toBeLessThan(rows.length / 100);
  });
});
