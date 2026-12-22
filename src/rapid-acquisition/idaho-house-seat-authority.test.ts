import { describe, expect, it } from "vitest";
import { extractIdahoHousePositionLabels, verifyIdahoHouseSeatAuthority } from "./idaho-house-seat-authority";
import { readSourceLock } from "./intake/source-lock";
import { readRefreshInputs } from "./refresh-inputs";
import { sha } from "./shared";
import { buildStateLegislativeOcdCrosswalk, matchStateSeatOcdDivision } from "./state-legislative-ocd-division";

/**
 * Districts where the Open States Idaho roster does not hold exactly one
 * position A and one position B, with the positions it shows instead. Each was
 * checked against the Idaho Legislature's own roster. The list is keyed by the
 * conflict, not by the snapshot, so the same error in next week's roster does
 * not stop the refresh. A conflict not listed here fails the test below, and a
 * district that Open States has since corrected passes.
 */
const KNOWN_ROSTER_CONFLICTS: Readonly<Record<number, readonly string[]>> = {
  // Open States lists John Vander Woude at 9A beside John Shirts and nobody at
  // 22A (on 2026-12-02 he was at 22A). The Idaho Legislature House roster,
  // checked 2026-12-06, lists Kimberly Royer at 9A, Kelly Walton at 22A and no
  // Vander Woude. Unchanged in the 2026-12-11 copy.
  9: ["A", "A", "B"],
  22: ["B"],
};

describe("Idaho district and separate House positions", () => {
  it("retains all 70 distinct seat identities while sharing 35 district divisions", () => {
    const rows = buildStateLegislativeOcdCrosswalk().rows.filter((row) => row.stateCode === "ID" && row.chamber === "lower");
    expect(rows).toHaveLength(70);
    expect(new Set(rows.map((row) => row.seatId)).size).toBe(70);
    expect(rows.every((row) => row.status === "mapped" && row.planCompatibility === "unreviewed")).toBe(true);
    const mapped = rows.filter((row) => row.status === "mapped");
    expect(new Set(mapped.map((row) => row.divisionId)).size).toBe(35);
    // Each label maps to its own district's division and keeps its position.
    for (const row of mapped) {
      expect(row.divisionId).toBe(`ocd-division/country:us/state:id/sldl:${Number.parseInt(row.district, 10)}`);
      expect(row.districtSeatPosition).toBe(row.district.slice(-1));
    }
    const rosterId = readRefreshInputs().stateLegislativeRosterIds.find((id) => id.startsWith("openstates-people-id-"));
    for (let district = 1; district <= 35; district++) {
      const positions = mapped.filter((row) => row.divisionId.endsWith(`/sldl:${district}`)).map((row) => row.districtSeatPosition).sort();
      const known = KNOWN_ROSTER_CONFLICTS[district];
      expect([["A", "B"], ...(known ? [known] : [])], `district ${district} in ${rosterId} holds ${positions.join(", ")}`).toContainEqual(positions);
    }
  });

  it("does not remove suffixes in other states, accept extra Idaho positions, or hide conflicts", () => {
    const mappings = [{ divisionId: "ocd-division/country:us/state:id/sldl:1", openStatesDistrict: "id-lower-1" }];
    expect(matchStateSeatOcdDivision({ stateCode: "ID", chamber: "lower", district: "1C", seatSlot: 1 }, mappings).status).toBe("unmapped");
    expect(matchStateSeatOcdDivision({ stateCode: "MN", chamber: "lower", district: "1A", seatSlot: 1 }, [{ ...mappings[0]!, openStatesDistrict: "mn-lower-1" }]).status).toBe("unmapped");
    expect(matchStateSeatOcdDivision({ stateCode: "ID", chamber: "lower", district: "1A", seatSlot: 1 }, [...mappings, { ...mappings[0]!, divisionId: "ocd-division/country:us/state:id/sldl:other" }]).status).toBe("ambiguous");
  });

  it("requires pinned authority and a complete privacy-filtered extract", () => {
    const lock = readSourceLock();
    expect(() => verifyIdahoHouseSeatAuthority(process.cwd(), { ...lock, entries: lock.entries.filter((row) => row.id !== "idaho-legislative-position-statute-20261030") })).toThrow("ENTRY_MISSING");
    const html = Buffer.from(Array.from({ length: 35 }, (_, i) => ["A", "B"].map((p) => `<p>District ${i + 1} House Seat ${p}</p><address>private address</address>`).join("")).join(""));
    const fixture = { ...lock, entries: lock.entries.map((row) => row.id === "idaho-house-membership-20261030" ? { ...row, byteSize: html.length, sha256: sha(html) } : row) };
    const value = extractIdahoHousePositionLabels(html, fixture);
    expect(value.positions).toHaveLength(70);
    expect(JSON.stringify(value)).not.toContain("private address");
    expect(() => extractIdahoHousePositionLabels(Buffer.from("changed"), fixture)).toThrow("MEMBERSHIP_BYTES_INVALID");
    const incomplete = Buffer.from("District 1 House Seat A");
    const partial = { ...fixture, entries: fixture.entries.map((row) => row.id === "idaho-house-membership-20261030" ? { ...row, byteSize: incomplete.length, sha256: sha(incomplete) } : row) };
    expect(() => extractIdahoHousePositionLabels(incomplete, partial)).toThrow("POSITION_COVERAGE_INVALID");
  });
});
