import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";

import {
  COLORADO_ABSTRACT, CONNECTICUT_LOOKUP, DELAWARE_CANDIDATES, FLORIDA_LIST, KENTUCKY_FILINGS, NORTH_CAROLINA_LISTING, OKLAHOMA_BOOK, SOUTH_DAKOTA_LIST,
  VIRGINIA_FEDERAL_LIST, blankedColumns, decodeText, emailLeaks, listText, phoneLeaks, workbookColumns,
} from "@/rapid-acquisition/candidate-contacts";
import { addressLeaks, withoutAddresses } from "@/rapid-acquisition/new-jersey-addresses";
import { findSourceLockEntry, readSourceLock } from "@/rapid-acquisition/intake/source-lock";

import {
  CONTACT_LISTS, NEW_JERSEY_ADDRESS_LISTS, filteredSources, readContactRecord, readRedactionRecord, redactCandidateAddresses, redactCandidateContacts,
} from "./redact-candidate-addresses";

// The addresses below are made up. Real ones are never written into this repository.
const line = (name: string, address: string, party: string, county = "", slogan = "", tally = "") => `${name.padEnd(27)}${address.padEnd(28)}${party.padEnd(13)}${county.padEnd(10)}${slogan.padEnd(38)}${tally}`.trimEnd();
const header = line("Name", "Address", "Party", "County", "Slogan", "Tally");
const page = (...rows: string[]) => [header, line("Fifth Legislative District: BERGEN Counties", "", ""), ...rows, line("", "", "", "", "Total", "1,234")].join("\n");

describe("the filter for New Jersey's candidate lists", () => {
  const raw = page(
    line("ANA EXAMPLE (w) *", "1 SAMPLE ROAD Apt-Unit 2", "Democratic"), line("", "SAMPLETON, NJ 07000", ""), line("", "", "", "BERGEN", "A SLOGAN FOR 100", "1,234"),
    line("BOB SAMPLE", "P.O. BOX 000", "Republican"), line("", "SAMPLETON, NJ 07000", ""), line("", "", "", "BERGEN", "", "321"),
    line("CY PLACEHOLDER", "00 FIXTURE AVENUE", "WE THE PEOPLE"), line("", "SAMPLETON, NJ 07000", ""),
    "MARGUERITE LONGNAME-EXAMPLE 22 SAMPLE STREET      Republican", line("", "SAMPLETON, NJ 07000", ""),
  );

  it("is flagged before and clean after, and says where, never what", () => {
    const before = addressLeaks(raw);
    expect(before.length).toBeGreaterThanOrEqual(8);
    expect(new Set(before.map((leak) => leak.rule))).toEqual(new Set(["digit", "box", "state", "street", "column"].filter((rule) => before.some((leak) => leak.rule === rule))));
    expect(Object.keys(before[0]!).sort()).toEqual(["line", "rule"]);
    expect(addressLeaks(withoutAddresses(raw))).toEqual([]);
  });

  it("blanks the Address column, second address lines and P.O. boxes, and leaves names, parties and votes where they were", () => {
    expect(withoutAddresses(raw)).toBe(page(
      line("ANA EXAMPLE (w) *", "", "Democratic"), "", line("", "", "", "BERGEN", "A SLOGAN FOR 100", "1,234"),
      line("BOB SAMPLE", "", "Republican"), "", line("", "", "", "BERGEN", "", "321"),
      line("CY PLACEHOLDER", "", "WE THE PEOPLE"), "",
      "MARGUERITE LONGNAME-EXAMPLE".padEnd(55) + "Republican", "",
    ));
  });

  it("can run twice", () => {
    const once = withoutAddresses(raw);
    expect(withoutAddresses(once)).toBe(once);
  });

  it("notices an address that is left", () => {
    expect(addressLeaks(page(line("ANA EXAMPLE", "1 SAMPLE ROAD", "Democratic")))).toEqual([{ line: 3, rule: "digit" }]);
    expect(addressLeaks(page(line("ANA EXAMPLE", "", "Democratic"), line("", "SAMPLETON, NJ", "")))).toEqual([{ line: 4, rule: "state" }]);
    expect(addressLeaks(page(line("ANA EXAMPLE", "", "Democratic"), line("", "P.O. BOX", "")))).toEqual([{ line: 4, rule: "box" }]);
    expect(addressLeaks(page(line("ANA EXAMPLE", "", "Democratic"), line("", "SAMPLE STREET", "")))).toEqual([{ line: 4, rule: "street" }]);
    expect(addressLeaks(page(line("ANA EXAMPLE", "", "Democratic"), line("", "SAMPLETON", "")))).toEqual([{ line: 4, rule: "column" }]);
  });

  it("reads a party that is called NJ as a party", () => {
    expect(addressLeaks(page(line("ANA EXAMPLE", "", "NJ PATRIOT PARTY")))).toEqual([]);
  });
});

describe("the retained New Jersey lists", () => {
  const root = process.cwd();
  const lock = readSourceLock(root);

  it("have no address left, in any extract", () => {
    for (const { extract } of NEW_JERSEY_ADDRESS_LISTS) {
      const path = findSourceLockEntry(lock, extract)!.retainedPath!;
      const text = readFileSync(join(root, path), "utf8");
      expect(addressLeaks(text), extract).toEqual([]);
      expect(withoutAddresses(text) === text, `${extract} is already clean`).toBe(true);
    }
  });

  it("keep each PDF only as a URL, a size and a SHA-256 in the lock, and the extract pinned as it is", () => {
    expect(redactCandidateAddresses(root, true).problems).toEqual([]);
    for (const { pdf, extract } of NEW_JERSEY_ADDRESS_LISTS) {
      expect(findSourceLockEntry(lock, pdf)).toMatchObject({ retainedStatus: "nonretained", retainedPath: null, url: expect.stringMatching(/^https:\/\/www\.nj\.gov\/state\/elections\/assets\/pdf\//) });
      expect(findSourceLockEntry(lock, pdf)!.byteSize).toBeGreaterThan(0);
      expect(findSourceLockEntry(lock, extract)).toMatchObject({ retainedStatus: "retained", kind: "derived_extract", parentIds: [pdf], url: `urn:dsa-seats:pdftotext_layout-without-addresses:${pdf}` });
    }
  });

  it("have no PDF in the tree", () => {
    for (const { extract } of NEW_JERSEY_ADDRESS_LISTS) expect(existsSync(join(root, findSourceLockEntry(lock, extract)!.retainedPath!.replace(/(?:-layout)?\.txt$/, ".pdf"))), extract).toBe(false);
  });

  it("are recorded with the original's hashes", () => {
    const record = readRedactionRecord(root)!;
    expect(record.lists.map((list) => list.extractId)).toEqual(NEW_JERSEY_ADDRESS_LISTS.map((list) => list.extract));
    for (const list of record.lists) {
      const pdf = findSourceLockEntry(lock, list.pdfId)!, extract = findSourceLockEntry(lock, list.extractId)!;
      expect([list.pdfUrl, list.pdfByteSize, list.pdfSha256]).toEqual([pdf.url, pdf.byteSize, pdf.sha256]);
      expect([list.extractByteSize, list.extractSha256]).toEqual([extract.byteSize, extract.sha256]);
      if (list.extractBefore) expect(list.extractBefore.sha256).not.toBe(extract.sha256);
    }
  });
});

// Every value below is made up: the names, streets, numbers and emails belong to no one.
describe("the filter for delimited lists", () => {
  const filter = blankedColumns({ delimiter: ",", quotes: true, columns: { street: "address", phone: "phone", email: "email" } });
  const raw = "\uFEFFname,street,county,phone,email\r\n\"Example, Ana\",\"1 Sample Road, Apt \"\"2\"\"\",Wake,555-010-0100,ana@example.test\r\nBob Sample,,Dare,,\r\n";

  it("blanks the named columns, keeps the header, the quoting, the byte order mark and the line endings", () => {
    expect(filter.blank(raw)).toBe("\uFEFFname,street,county,phone,email\r\n\"Example, Ana\",\"\",Wake,,\r\nBob Sample,,Dare,,\r\n");
  });

  it("says where and what kind, never the value, and is clean after", () => {
    const leaks = filter.leaks(raw);
    expect(leaks).toEqual([{ line: 2, rule: "address" }, { line: 2, rule: "phone" }, { line: 2, rule: "email" }]);
    expect(filter.leaks(filter.blank(raw))).toEqual([]);
    expect(filter.blank(filter.blank(raw))).toBe(filter.blank(raw));
  });

  it("reads a tab separated list whose names may hold quote marks", () => {
    const tabs = blankedColumns({ delimiter: "\t", quotes: false, columns: { Addr1: "address", Phone: "phone" } });
    const text = "Name\tAddr1\tPhone\tParty\nANA \"EXAMPLE\" SAMPLE\t1 Sample Road\t555-010-0100\tDEM\n";
    expect(tabs.blank(text)).toBe("Name\tAddr1\tPhone\tParty\nANA \"EXAMPLE\" SAMPLE\t\t\tDEM\n");
  });

  it("fails on a header that does not have the column, rather than leaving it", () => {
    expect(() => filter.blank("name,county\nAna,Wake\n")).toThrow(/CANDIDATE_CONTACTS_/);
  });

  it("is set for North Carolina, South Dakota and Florida with each list's own columns", () => {
    const nc = "county,street_address,city,state,zip_code,phone,office_phone,business_phone,email,name\nWake,1 Sample Road,Sampleton,NC,27000,555-010-0100,,,a@example.test,Ana Example\n";
    expect(NORTH_CAROLINA_LISTING.blank(nc)).toBe("county,street_address,city,state,zip_code,phone,office_phone,business_phone,email,name\nWake,,,,,,,,,Ana Example\n");
    expect(SOUTH_DAKOTA_LIST.blank("Name,\"Mailing Address\"\nAna Example,\"1 Sample Road, Sampleton SD\"\n")).toBe("Name,\"Mailing Address\"\nAna Example,\"\"\n");
    const fl = "Name\tVoterID\tAddr1\tAddr2\tCity\tState\tZip\tPhone\tEmail\tParty\nANA\t123456789\t1 Sample Road\t\tSampleton\tFL\t32000\t555-010-0100\ta@example.test\tDEM\n";
    expect(FLORIDA_LIST.blank(fl)).toBe("Name\tVoterID\tAddr1\tAddr2\tCity\tState\tZip\tPhone\tEmail\tParty\nANA\t\t\t\t\t\t\t\t\tDEM\n");
    expect(FLORIDA_LIST.leaks(fl).length).toBeGreaterThan(0);
  });
});

describe("the filters for the web pages, the book and the lookup file", () => {
  it("empties Delaware's address, email and phone lines and keeps the labels and the website", () => {
    const raw = [
      "<span>Ana Example</span><br>Mailing Address:<br>1 Sample Road<br>Sampleton, DE 19000<br>Residential Address:<br>2 Fixture Lane<br>",
      "Email #1: <a href=\"/cdn-cgi/l/email-protection\" class=\"__cf_email__\" data-cfemail=\"00112233\">[email&#160;protected]</a><br>Phone #1: 555-010-0100<br>Website: https://example.test<br></span>",
    ].join("\n");
    expect(DELAWARE_CANDIDATES.leaks(raw).length).toBeGreaterThanOrEqual(5);
    const clean = DELAWARE_CANDIDATES.blank(raw);
    expect(DELAWARE_CANDIDATES.leaks(clean)).toEqual([]);
    expect(clean).toContain("Mailing Address:<br>");
    expect(clean).toContain("Website: https://example.test");
    expect(clean).not.toMatch(/Sample|555|cfemail/);
    expect(DELAWARE_CANDIDATES.blank(clean)).toBe(clean);
  });

  it("empties the contact cell of each Kentucky row and keeps the other five", () => {
    const row = (contact: string) => `<tr class="boldleft"><td>Ana Example</td><td>${contact}</td><td>Rep</td><td>1</td><td>2</td><td>3</td></tr>`;
    const raw = `<table>\n${row("1 Sample Road<br>Sampleton KY 40000")}\n${row("<a href=\"mailto:ana@example.test\">ana@example.test</a>")}\n</table>`;
    expect(KENTUCKY_FILINGS.leaks(raw)).toEqual([{ line: 2, rule: "contact" }, { line: 3, rule: "contact" }]);
    const clean = KENTUCKY_FILINGS.blank(raw);
    expect(clean).toBe(`<table>\n${row("")}\n${row("")}\n</table>`);
    expect(KENTUCKY_FILINGS.leaks(clean)).toEqual([]);
  });

  it("takes the city off the filing lines of Oklahoma's book and leaves the rest", () => {
    const raw = "OKLAHOMA CANDIDATE LIST\n12345 ANA EXAMPLE                       Sampleton, OK\n12346 BOB SAMPLE   Fort Fixture, OK\nOffice phone 555-010-0100\n";
    expect(OKLAHOMA_BOOK.leaks(raw)).toEqual([{ line: 2, rule: "city" }, { line: 3, rule: "city" }]);
    const clean = OKLAHOMA_BOOK.blank(raw);
    expect(clean).toBe("OKLAHOMA CANDIDATE LIST\n12345 ANA EXAMPLE\n12346 BOB SAMPLE\nOffice phone 555-010-0100\n");
    expect(OKLAHOMA_BOOK.leaks(clean)).toEqual([]);
  });

  it("keeps only the primary's pages of Colorado's abstract, in their places", () => {
    const heading = "          Primary Election Results - June 25, 2024", table = `${heading}\n    State Senator - District 1\nAdams   12   12\n`;
    const raw = `Contents\nPrimary Election Results - June 25, 2024 .... 70\n\fANA EXAMPLE  Surveyor  1 Sample Road  (555) 010-0100\n\f${table}\fGeneral Election Results - November 5, 2024\n`;
    expect(COLORADO_ABSTRACT.leaks(raw)).toEqual([{ line: 1, rule: "page" }, { line: 3, rule: "page" }, { line: 7, rule: "page" }]);
    expect(COLORADO_ABSTRACT.blank(raw)).toBe(`\f\f${table}\f`);
    expect(COLORADO_ABSTRACT.leaks(COLORADO_ABSTRACT.blank(raw))).toEqual([]);
  });

  it("blanks only the addresses under candidateIds in Connecticut's file", () => {
    const raw = "{\"AD\":\"polling place, kept\",\"candidateIds\":{\"1\":{\"NM\":\"Ana Example\",\"AD\":\"1 Sample Road, \\\"Sampleton\\\"\"},\"2\":{\"NM\":\"Bob\",\"AD\":\"\"}},\"other\":1}";
    expect(CONNECTICUT_LOOKUP.leaks(raw)).toEqual([{ line: 1, rule: "address" }]);
    const clean = CONNECTICUT_LOOKUP.blank(raw);
    expect(clean).toBe("{\"AD\":\"polling place, kept\",\"candidateIds\":{\"1\":{\"NM\":\"Ana Example\",\"AD\":\"\"},\"2\":{\"NM\":\"Bob\",\"AD\":\"\"}},\"other\":1}");
    expect(JSON.parse(clean)).toBeTruthy();
    expect(CONNECTICUT_LOOKUP.leaks(clean)).toEqual([]);
    expect(() => CONNECTICUT_LOOKUP.blank("{}")).toThrow(/CANDIDATE_CONTACTS_/);
  });

  it("finds emails and phone numbers anywhere, and decodes a Latin-1 file back to the same bytes", () => {
    expect(emailLeaks("a\nwrite to ana@example.test\n")).toEqual([{ line: 2, rule: "email" }]);
    expect(phoneLeaks("a\n(555) 010-0100 and 555.010.0101\n12345\n")).toEqual([{ line: 2, rule: "phone" }, { line: 2, rule: "phone" }]);
    const bytes = Buffer.from([0x4a, 0x6f, 0x73, 0xe9]);
    const { text, encoding } = decodeText(bytes);
    expect(encoding).toBe("latin1");
    expect(Buffer.from(text, "latin1").equals(bytes)).toBe(true);
    expect(decodeText(Buffer.from("José", "utf8")).encoding).toBe("utf8");
  });
});

describe("the filter for workbooks", () => {
  // A made-up workbook: columns Name, Email, Website, Phone, Street, with shared strings, one of them used twice.
  const strings = ["Name", "Email", "Website", "Phone", "Street", "Ana Example", "ana@example.test", "https://example.test", "555-010-0100", "1 Sample Road", "Bob Sample", "Sampleton"];
  const cell = (reference: string, index: number | null, style = 1) => index === null ? `<c r="${reference}" s="${style}"/>` : `<c r="${reference}" s="${style}" t="s"><v>${index}</v></c>`;
  const sheet = `<?xml version="1.0"?><worksheet><sheetData><row r="1">${["A", "B", "C", "D", "E"].map((column, index) => cell(`${column}1`, index)).join("")}</row>`
    + `<row r="2">${cell("A2", 5)}${cell("B2", 6)}${cell("C2", 7)}${cell("D2", 8)}${cell("E2", 9)}</row>`
    + `<row r="3">${cell("A3", 10)}${cell("B3", null)}${cell("C3", 7)}${cell("D3", null)}${cell("E3", 11)}</row></sheetData></worksheet>`;
  const shared = `<?xml version="1.0"?><sst count="17" uniqueCount="12">${strings.map((value) => `<si><t>${value}</t></si>`).join("")}</sst>`;
  const build = (xml = sheet) => zipSync({ "xl/worksheets/sheet1.xml": strToU8(xml), "xl/sharedStrings.xml": strToU8(shared), "docProps/core.xml": strToU8("<core/>") }, { mtime: new Date(2026, 0, 1) });
  const raw = Buffer.from(build()).toString("latin1");
  const filter = workbookColumns({ columns: { Email: "email", Phone: "phone", Street: "address" } });

  it("is flagged before, by row and kind, and clean after", () => {
    expect(filter.leaks(raw)).toEqual([{ line: 2, rule: "email" }, { line: 2, rule: "phone" }, { line: 2, rule: "address" }, { line: 3, rule: "address" }]);
    expect(filter.leaks(filter.blank(raw))).toEqual([]);
  });

  it("empties those cells and every string only they used, and leaves the other cells, parts and the website as they were", () => {
    const files = unzipSync(new Uint8Array(Buffer.from(filter.blank(raw), "latin1")));
    expect(Object.keys(files)).toEqual(["xl/worksheets/sheet1.xml", "xl/sharedStrings.xml", "docProps/core.xml"]);
    const out = strFromU8(files["xl/worksheets/sheet1.xml"]!);
    expect(out).toContain(cell("A2", 5)); expect(out).toContain(cell("C2", 7)); expect(out).toContain(cell("A3", 10));
    expect(out).toContain('<c r="B2" s="1"/>'); expect(out).toContain('<c r="E2" s="1"/>'); expect(out).toContain('<c r="E3" s="1"/>');
    const words = strFromU8(files["xl/sharedStrings.xml"]!);
    expect(words).not.toMatch(/ana@|555|Sample Road/);
    expect(words).toContain("<si><t>https://example.test</t></si>");
    expect(words).not.toContain("Sampleton");
    expect(words).toContain("<si><t>Bob Sample</t></si>");
    expect(words.match(/<si>/g)).toHaveLength(12);
    expect(words).toContain('count="');
    expect(strFromU8(files["docProps/core.xml"]!)).toBe("<core/>");
  });

  it("returns a workbook that is already clean exactly as it was, so a second run changes nothing", () => {
    const once = filter.blank(raw);
    expect(filter.blank(once)).toBe(once);
  });

  it("notices a value in a part or a column it does not blank", () => {
    const stray = Buffer.from(zipSync({ ...unzipSync(new Uint8Array(Buffer.from(filter.blank(raw), "latin1"))), "docProps/core.xml": strToU8("<core>ana@example.test</core>") })).toString("latin1");
    expect(filter.leaks(stray).map((leak) => leak.rule)).toEqual(["email"]);
  });

  it("fails on a workbook without the columns, or that is not a workbook", () => {
    expect(() => workbookColumns({ columns: { Missing: "email" } }).blank(raw)).toThrow(/CANDIDATE_CONTACTS_/);
    expect(() => filter.blank("not a zip")).toThrow(/CANDIDATE_CONTACTS_/);
    expect(listText(Buffer.from([0x50, 0x4b, 0xff]), true).text).toBe("PK\u00ff");
  });

  it("is set for Virginia's list with its own header labels", () => {
    expect(() => VIRGINIA_FEDERAL_LIST.blank(raw)).toThrow(/CANDIDATE_CONTACTS_/);
  });
});

describe("the other retained candidate lists", () => {
  const root = process.cwd();
  const lock = readSourceLock(root);
  const copyId = (id: string) => id.endsWith("-pdf") ? `${id}-pdftotext-layout` : `${id}-without-addresses`;

  it("have no address, phone number or email left, and are already filtered", () => {
    expect(redactCandidateContacts(root, true).problems).toEqual([]);
    for (const list of CONTACT_LISTS) {
      const entry = findSourceLockEntry(lock, copyId(list.id))!;
      const text = listText(readFileSync(join(root, entry.retainedPath!)), filteredSources().find((source) => source.id === list.id)?.binary).text;
      expect(list.filter.leaks(text), list.id).toEqual([]);
      expect(list.filter.blank(text) === text, `${list.id} is already clean`).toBe(true);
    }
  });

  it("keep the original only as a URL, a size and a SHA-256, and are out of the tree", () => {
    for (const list of CONTACT_LISTS) {
      expect(findSourceLockEntry(lock, list.id), list.id).toMatchObject({ retainedStatus: "nonretained", retainedPath: null });
      expect(findSourceLockEntry(lock, list.id)!.byteSize).toBeGreaterThan(0);
      expect(findSourceLockEntry(lock, copyId(list.id)), list.id).toMatchObject({ retainedStatus: "retained", kind: "derived_extract", parentIds: [list.id] });
    }
  });

  it("cover every adapter source that is filtered", () => {
    const covered = new Set([...CONTACT_LISTS.map((list) => list.id), ...NEW_JERSEY_ADDRESS_LISTS.map((list) => list.pdf)]);
    for (const source of filteredSources()) expect(covered.has(source.id), source.id).toBe(true);
    expect(filteredSources().length).toBeGreaterThanOrEqual(CONTACT_LISTS.length);
  });

  it("are recorded with the original's and the copy's hashes", () => {
    const record = readContactRecord(root)!;
    expect(record.lists.map((entry) => entry.sourceId)).toEqual(CONTACT_LISTS.map((list) => list.id));
    for (const entry of record.lists) {
      const original = findSourceLockEntry(lock, entry.sourceId)!, copy = findSourceLockEntry(lock, entry.copyId)!;
      expect([entry.sourceUrl, entry.sourceByteSize, entry.sourceSha256]).toEqual([original.url.replace(/#post:[\s\S]*$/, ""), original.byteSize, original.sha256]);
      expect([entry.copyByteSize, entry.copySha256]).toEqual([copy.byteSize, copy.sha256]);
    }
  });
});
