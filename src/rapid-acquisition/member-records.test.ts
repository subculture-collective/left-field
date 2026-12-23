import { describe, expect, it } from "vitest";

import { readRetainedSource, readSourceLock } from "./intake/source-lock";
import {
  BILL_REFS,
  buildMemberRecords,
  memberRecordFor,
  memberRecordInputs,
  MEMBER_RECORD_ISSUES,
  parseBillRef,
  parseBillStatus,
  readMemberRecords,
  type MemberRecordInputs,
  type MemberRecordIssueDefinition,
  type MemberRecordRow,
  type RosterPerson,
} from "./member-records";

const lock = readSourceLock();
const records = readMemberRecords(process.cwd(), lock);
const xml = (ref: string): string => readRetainedSource(lock, parseBillRef(ref).sourceId).bytes.toString("utf8");
const standing = (row: MemberRecordRow, issueId: string, congress: 118 | 119) =>
  row.issues.find((issue) => issue.issueId === issueId)!.congresses.find((entry) => entry.congress === congress)!;
const member = (bioguideId: string): MemberRecordRow => records.rows.find((row) => row.bioguideId === bioguideId)!;

describe("member records from the retained files", () => {
  it("rebuilds the retained package", () => {
    const rebuilt = buildMemberRecords(memberRecordInputs(records.rosterSourceId, process.cwd(), lock));
    expect(rebuilt.packageSha256).toBe(records.packageSha256);
    expect(rebuilt).toEqual(records);
  });

  it("covers every voting member once and no delegate", () => {
    expect(records.summary).toEqual({ members: 531, house: 431, senate: 100, withoutVotingScore: 0, issues: 20, bills: 108 });
    expect(new Set(records.rows.map((row) => row.bioguideId)).size).toBe(531);
    expect(records.rows.filter((row) => ["AS", "DC", "GU", "MP", "PR", "VI"].includes(row.stateCode))).toEqual([]);
    for (const row of records.rows) expect(row.issues).toHaveLength(MEMBER_RECORD_ISSUES.length);
  });

  it("counts each bill's cosponsors as its XML lists them", () => {
    for (const bill of records.issues.flatMap((issue) => issue.bills)) {
      const source = xml(bill.billId);
      const listed = source.split("<cosponsors>")[1]?.split("</cosponsors>")[0]?.split("<bioguideId>").length ?? 1;
      expect([bill.billId, bill.cosponsorCount + bill.withdrawnCount]).toEqual([bill.billId, listed - 1]);
    }
    expect(BILL_REFS).toHaveLength(108);
  });

  it("matches facts read by hand from the bill files", () => {
    const house = records.issues.find((issue) => issue.id === "medicare-for-all")!.bills.find((bill) => bill.billId === "119:hr3069")!;
    expect(house).toMatchObject({ citation: "H.R. 3069", title: "Medicare for All Act", sponsorBioguideId: "J000298", introducedDate: "2025-04-29", cosponsorCount: 120, url: "https://www.congress.gov/bill/119th-congress/house-bill/3069" });
    // Jayapal sponsors the House bill and Sanders the Senate one.
    expect(standing(member("J000298"), "medicare-for-all", 119).status).toBe("sponsored");
    expect(standing(member("S000033"), "medicare-for-all", 119).status).toBe("sponsored");
    // Auchincloss signed the 2023 Supreme Court ethics bill on 2024-01-03 and has not signed the 2025 one.
    expect(standing(member("A000148"), "supreme-court-ethics", 118)).toMatchObject({ status: "cosponsored", date: "2024-01-03" });
    expect(standing(member("A000148"), "supreme-court-ethics", 119)).toEqual({ congress: 119, status: "not_signed", billIds: ["119:hr3513"], joinedOn: null });
    // Aguilar is on the 2023 Raise the Wage Act only.
    expect(standing(member("A000371"), "raise-the-wage", 118)).toMatchObject({ status: "cosponsored", date: "2023-07-25", signatures: [{ billId: "118:hr4889", role: "cosponsor" }] });
    expect(standing(member("A000371"), "raise-the-wage", 119).status).toBe("not_signed");
    // The weapons bill has no Senate companion and there was none in the 118th Congress.
    expect(standing(member("S000033"), "israel-weapons-limits", 119)).toMatchObject({ status: "no_bill" });
    expect(standing(member("J000298"), "israel-weapons-limits", 118)).toMatchObject({ status: "no_bill" });
  });

  it("ranks an independent with the party they caucus with and keeps the current party's votes", () => {
    expect(member("K000401")).toMatchObject({ party: "Independent", voting: { rankGroup: "Republican", nominateDimension1: 0.158, rollCallVotes: 229, partySize: 218 } });
    expect(member("S000033").voting).toMatchObject({ rankGroup: "Democrat", partySize: 48 });
  });

  it("looks a member up by bioguide id", () => {
    expect(memberRecordFor("J000298")?.name).toBe("Pramila Jayapal");
    expect(memberRecordFor("Z999999")).toBeUndefined();
  });
});

// The retained bills have no withdrawn cosponsor, so the rules for one are checked on made-up files.
describe("member records rules", () => {
  const item = (id: string, signed: string, withdrawn?: string) =>
    `<item><bioguideId>${id}</bioguideId><sponsorshipDate>${signed}</sponsorshipDate>${withdrawn ? `<sponsorshipWithdrawnDate>${withdrawn}</sponsorshipWithdrawnDate>` : ""}</item>`;
  const bill = (cosponsors: string): string =>
    `<billStatus><bill><number>1</number><type>HR</type><congress>119</congress><introducedDate>2025-03-01</introducedDate><sponsors><item><bioguideId>A000001</bioguideId></item></sponsors><cosponsors>${cosponsors}</cosponsors><titles><item><titleType>Display Title</titleType><title>Test Act</title></item><item><titleType>Official Title as Introduced</titleType><title>To test.</title></item></titles></bill></billStatus>`;
  const person = (id: string, start: string, type: "rep" | "sen" = "rep"): RosterPerson =>
    ({ id: { bioguide: id }, name: { first: "Test", last: id }, terms: [{ type, start, end: "2027-01-03", state: "OH", district: 1, party: "Democrat" }] });
  const votes = "congress,chamber,party_code,bioguide_id,nominate_dim1,nominate_number_of_votes\n";
  const issues: MemberRecordIssueDefinition[] = [{ id: "test", name: "Test", summary: "Test.", topic: "labor", bills: ["119:hr1"], titles: ["Test Act"] }];
  const inputs = (source: string): MemberRecordInputs => ({
    rosterSourceId: "test-roster",
    roster: [person("A000001", "2025-01-03"), person("B000001", "2025-01-03"), person("C000001", "2025-06-01"), person("D000001", "2025-01-03", "sen")],
    voteview: { 118: votes, 119: `${votes}119,House,100,A000001,-0.5,10\n119,House,100,B000001,-0.5,10\n119,House,100,C000001,-0.2,10\n` },
    bills: new Map([["119:hr1", source]]),
    issues,
  });

  it("does not count a withdrawn cosponsor as backing and keeps the date", () => {
    const built = buildMemberRecords(inputs(bill(item("B000001", "2025-03-01", "2025-04-02"))));
    const row = (id: string) => built.rows.find((entry) => entry.bioguideId === id)!;
    expect(built.issues[0]!.bills[0]).toMatchObject({ cosponsorCount: 0, withdrawnCount: 1 });
    expect(standing(row("B000001"), "test", 119)).toMatchObject({ status: "withdrew", date: "2025-04-02" });
    expect(standing(row("C000001"), "test", 119)).toEqual({ congress: 119, status: "not_signed", billIds: ["119:hr1"], joinedOn: "2025-06-01" });
    expect(standing(row("C000001"), "test", 118)).toMatchObject({ status: "not_a_member_then" });
    expect(standing(row("D000001"), "test", 119)).toMatchObject({ status: "no_bill" });
    expect([row("A000001").voting?.partyRank, row("B000001").voting?.partyRank, row("C000001").voting?.partyRank]).toEqual([1, 1, 3]);
    expect(row("D000001").voting).toBeNull();
  });

  it("fails on an unknown signer, a repeated one, a wrong bill and a signature outside service", () => {
    expect(() => buildMemberRecords(inputs(bill(item("X000001", "2025-03-01"))))).toThrow("BIOGUIDE_UNKNOWN:119:hr1:X000001");
    expect(() => buildMemberRecords(inputs(bill(item("B000001", "2025-03-01") + item("B000001", "2025-03-02"))))).toThrow("COSPONSOR_DUPLICATE:119:hr1");
    expect(() => buildMemberRecords(inputs(bill(item("C000001", "2025-03-01"))))).toThrow("SIGNATURE_OUTSIDE_SERVICE:C000001:119:hr1");
    expect(() => parseBillStatus(bill(""), "119:hr2")).toThrow("BILL_IDENTITY:119:hr2");
  });
});
