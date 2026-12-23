import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { addressLeaks, withoutAddresses } from "@/rapid-acquisition/new-jersey-addresses";
import { findSourceLockEntry, readSourceLock } from "@/rapid-acquisition/intake/source-lock";

import { NEW_JERSEY_ADDRESS_LISTS, readRedactionRecord, redactCandidateAddresses } from "./redact-candidate-addresses";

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
