import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { readPriorityIndexRelease } from "@/lib/priority-index-release";

import { buildPreElectionSnapshot, buildPreElectionSnapshot2026, planPreElectionFreeze, PRE_ELECTION_MODEL_VERSION, PRE_ELECTION_SNAPSHOT_2026, PRE_PRIMARY_SNAPSHOT_2028, readPreElectionSnapshot2026 } from "./pre-election-snapshot-2026";

// The builder reads the live release and refuses any model but v1.17. After the weekly refresh
// bumps the version, the rebuild comparison no longer applies; the pin's own digest still does.
// The acceptance gate rejects skipped tests, so the one rebuild test branches instead of skipping.
const liveIsFrozenRelease = readPriorityIndexRelease().modelVersion === PRE_ELECTION_MODEL_VERSION;

describe("pre-election 2026 snapshot", () => {
  it("reads the pin whatever the live release is", () => {
    const value = readPreElectionSnapshot2026();
    expect(value.modelVersion).toBe("v1.17");
    expect(value.summary.seats).toBe(7916);
    expect(value.rows).toHaveLength(7916);
  });

  it("rebuilds the pin from the v1.17 release and refuses a later one", () => {
    if (!liveIsFrozenRelease) {
      expect(() => buildPreElectionSnapshot2026()).toThrow("PRE_ELECTION_MODEL_VERSION");
      return;
    }
    const value = buildPreElectionSnapshot2026();
    expect(value.modelVersion).toBe("v1.17");
    expect(value.publishedAt).toBe("2026-11-03");
    expect(value.summary).toEqual({
      seats: 7916,
      scored: 7403,
      byChamber: { house: { seats: 430, scored: 430 }, senate: { seats: 100, scored: 100 }, governor: { seats: 50, scored: 50 }, state_house: expect.any(Object), state_senate: expect.any(Object) },
    });
    expect(value.summary.byChamber.state_house.seats + value.summary.byChamber.state_senate.seats).toBe(7336);
    expect(value.summary.byChamber.state_house.scored + value.summary.byChamber.state_senate.scored).toBe(6823);
    const top = value.rows.find((row) => row.rank === 1)!;
    expect(top.score).toBe(Math.max(...value.rows.map((row) => row.score ?? -1)));
    expect(new Set(value.rows.filter((row) => row.rank !== null).map((row) => row.rank)).size).toBe(7403);
    expect(value.rows.filter((row) => row.scoreStatus !== "scored").every((row) => row.score === null && row.rank === null && row.route === null)).toBe(true);
    expect(value.rows.filter((row) => row.chamber === "house").every((row) => /^[A-Z]\d{6}$/.test(row.holderId) && row.nextElectionYear === 2026)).toBe(true);
    expect(value.rows.filter((row) => row.chamber === "senate" && row.nextElectionYear === 2026)).toHaveLength(35);
    expect(value.rows.filter((row) => row.chamber === "governor" && row.nextElectionYear === 2026)).toHaveLength(36);
    const senateRanks = value.rows.filter((row) => row.chamber === "senate").map((row) => row.chamberRank).sort((a, b) => a! - b!);
    expect(senateRanks).toEqual(Array.from({ length: 100 }, (_, index) => index + 1));
    expect(value.rows.map((row) => `${row.chamber}|${row.seatId}`)).toEqual([...value.rows.map((row) => `${row.chamber}|${row.seatId}`)].sort());
    expect(readPreElectionSnapshot2026().packageSha256).toBe(value.packageSha256);
  });

  it("keeps the 2026 file byte for byte", () => {
    const bytes = readFileSync(join(process.cwd(), PRE_ELECTION_SNAPSHOT_2026.path));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("8464895542f0eed2ec3ecab33f89b386f3e3ab0d1140f86464f3d3416af01c59");
    expect(bytes.length).toBe(4570592);
  });
});

describe("freeze planning", () => {
  const today = "2028-02-01";
  const plan = (input: { id?: string; date?: string; today?: string }) => planPreElectionFreeze({ id: input.id ?? PRE_PRIMARY_SNAPSHOT_2028.id, date: input.date, today: input.today ?? today });

  it("refuses to overwrite the pinned 2026 snapshot, with or without a date", () => {
    expect(() => plan({ id: PRE_ELECTION_SNAPSHOT_2026.id })).toThrow(`PRE_ELECTION_ALREADY_FROZEN:${PRE_ELECTION_SNAPSHOT_2026.id}`);
    expect(() => plan({ id: PRE_ELECTION_SNAPSHOT_2026.id, date: "2026-11-03" })).toThrow("PRE_ELECTION_ALREADY_FROZEN");
  });

  it("refuses an id the command does not know", () => {
    expect(() => plan({ id: "priority-index-pre-primary-2030-v1", date: "2028-02-01" })).toThrow("PRE_ELECTION_UNKNOWN_SNAPSHOT:priority-index-pre-primary-2030-v1");
  });

  it("requires a real freeze date that is not in the future and not after the first primary", () => {
    expect(() => plan({})).toThrow(`PRE_ELECTION_DATE_REQUIRED:${PRE_PRIMARY_SNAPSHOT_2028.id}`);
    expect(() => plan({ date: "2028-02-30" })).toThrow("PRE_ELECTION_DATE_INVALID:2028-02-30");
    expect(() => plan({ date: "02/01/2028" })).toThrow("PRE_ELECTION_DATE_INVALID");
    expect(() => plan({ date: "2028-02-02" })).toThrow("PRE_ELECTION_DATE_IN_FUTURE:2028-02-02");
    expect(() => plan({ date: "2028-03-07", today: "2028-03-07" })).toThrow("PRE_ELECTION_DATE_TOO_LATE:2028-03-07:2028-03-06");
  });

  it("plans the 2028 pre-primary freeze for a valid date without writing anything", () => {
    expect(plan({ date: "2028-02-01" })).toMatchObject({ frozenOn: "2028-02-01", spec: { id: "priority-index-pre-primary-2028-v1", path: "data/metadata/priority-index-pre-primary-2028-v1.json", modelVersion: null } });
    expect(plan({ date: "2028-03-06", today: "2028-03-06" }).frozenOn).toBe("2028-03-06");
  });

  it("builds the 2028 table from the live release with its freeze date, and refuses a date before the release", () => {
    const release = readPriorityIndexRelease();
    const value = buildPreElectionSnapshot(PRE_PRIMARY_SNAPSHOT_2028.id, release.publishedAt);
    expect(value).toMatchObject({ schema: "priority-index-pre-primary-2028-v1", version: 1, modelVersion: release.modelVersion, publishedAt: release.publishedAt, frozenOn: release.publishedAt });
    expect(value.summary.seats).toBe(value.rows.length);
    expect(value.summary.scored).toBeGreaterThan(0);
    expect(() => buildPreElectionSnapshot(PRE_PRIMARY_SNAPSHOT_2028.id, undefined)).toThrow("PRE_ELECTION_DATE_REQUIRED");
    expect(() => buildPreElectionSnapshot(PRE_PRIMARY_SNAPSHOT_2028.id, "2026-01-01")).toThrow("PRE_ELECTION_RELEASE_AFTER_DATE");
  });
});
