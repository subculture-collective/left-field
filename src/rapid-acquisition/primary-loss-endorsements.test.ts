import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  ENDORSING_ORGANIZATIONS,
  primaryLossSeatIds,
  signPackage,
  verifyEndorsementPackage,
  type EndorsementRecord,
  type PrimaryLossEndorsementPackage,
} from "./primary-loss-endorsements";

const pkg = JSON.parse(readFileSync("data/metadata/primary-loss-endorsements-2026-v1.json", "utf8")) as PrimaryLossEndorsementPackage;
const ledger = JSON.parse(readFileSync("data/metadata/seat-outcome-ledger-v1.json", "utf8")) as { version: string; rows: { seatId: string; outcome: string; route: string | null }[] };
const losses = primaryLossSeatIds(ledger.rows);
const readRetained = (path: string) => (existsSync(path) ? readFileSync(path) : null);

/** Re-signs an edited package, so a test sees the rule it breaks rather than only the hash. */
const signed = (edit: (value: PrimaryLossEndorsementPackage) => PrimaryLossEndorsementPackage) => signPackage(edit(pkg));
const withRecord = (change: Record<string, unknown>) =>
  signed((value) => ({ ...value, endorsements: value.endorsements.map((record, index) => (index === 0 ? ({ ...record, ...change } as EndorsementRecord) : record)) }));

describe("primary-loss endorsement package", () => {
  it("passes the verifier and covers every 2026 primary loss on the Democratic-held routes", () => {
    expect(losses.size).toBe(55);
    expect(pkg.ledger.version).toBe(ledger.version);
    expect(verifyEndorsementPackage(pkg, readRetained, losses)).toEqual([]);
    expect(pkg.summary.losses).toBe(55);
    expect(pkg.organizations).toEqual([...ENDORSING_ORGANIZATIONS]);
  });

  it("fails on a missing URL, hash or Wayback copy", () => {
    expect(verifyEndorsementPackage(withRecord({ url: "" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^URL:/));
    expect(verifyEndorsementPackage(withRecord({ sha256: "" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^SHA256:/));
    expect(verifyEndorsementPackage(withRecord({ waybackUrl: "" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^WAYBACK_URL:/));
    expect(verifyEndorsementPackage(withRecord({ retainedPath: "data/source/endorsements/primary-2026/missing.txt" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^RETAINED_TEXT:/));
  });

  it("fails on an organization outside the list, an aggregator page or a quote the page does not carry", () => {
    expect(verifyEndorsementPackage(withRecord({ organization: "Run for Something" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^ORGANIZATION_OUTSIDE_LIST:/));
    expect(verifyEndorsementPackage(withRecord({ url: "https://bluevoterguide.org/district/DE/x" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^AGGREGATOR:/));
    expect(verifyEndorsementPackage(withRecord({ quote: "These words are not on the page." }), readRetained, losses)).toContainEqual(expect.stringMatching(/^QUOTE_NOT_ON_PAGE:/));
  });

  it("fails on any field that labels a candidate's views", () => {
    expect(verifyEndorsementPackage(withRecord({ quote: "a progressive champion" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^VIEW_LABEL:/));
    expect(verifyEndorsementPackage(withRecord({ ideology: "left" }), readRetained, losses)).toContainEqual(expect.stringMatching(/^RECORD_KEYS:/));
    const labelled = signed((value) => ({ ...value, people: value.people.map((person, index) => (index === 0 ? { ...person, searched: [...person.searched, "the moderate in the race"] } : person)) }));
    expect(verifyEndorsementPackage(labelled, readRetained, losses)).toContainEqual(expect.stringMatching(/^VIEW_LABEL:/));
  });

  it("records a person as not found only with the pages searched, and keeps the summary and hash current", () => {
    const unsearched = signed((value) => ({ ...value, people: value.people.map((person) => (person.status === "not_found" ? { ...person, searched: [] } : person)) }));
    expect(verifyEndorsementPackage(unsearched, readRetained, losses)).toContainEqual(expect.stringMatching(/^NOT_FOUND_WITHOUT_SEARCH:/));
    const stale = { ...pkg, summary: { ...pkg.summary, records: pkg.summary.records + 1 } };
    expect(verifyEndorsementPackage(stale, readRetained, losses)).toEqual(expect.arrayContaining(["SUMMARY", "PACKAGE_SHA256"]));
  });
});
