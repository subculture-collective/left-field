import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { PreElectionSeatRow } from "./pre-election-snapshot-2026";
import { buildPrimaryEvidenceIndex, primaryEvidenceForSeat, seatPrimaryKey, statePrimaryEntries } from "./seat-outcome-evidence";
import { pdfLayoutExtractPath, type StateGeneralSource } from "./state-legislative-general-results";
import { ARIZONA_PRIMARY } from "./state-primary/arizona";
import { HAWAII_PRIMARY } from "./state-primary/hawaii";
import { ILLINOIS_PRIMARY } from "./state-primary/illinois";
import { MICHIGAN_PRIMARY } from "./state-primary/michigan";
import { buildStatePrimaryResults2026, houseDistrictOf, normalizePrimaryContest, parseStatePrimaryAdapter, readStatePrimaryResults2026, type RawPrimaryContest } from "./state-primary-results-2026";

const source: StateGeneralSource = { id: "xx-2026-primary", url: "https://example.test/primary.csv", path: "data/x.csv", cycleYear: 2026, electionDate: "2026-06-02", note: "" };
const partisan = { stateCode: "XX", system: "partisan" as const };
const normalize = (raw: Partial<RawPrimaryContest>, adapter: { stateCode: string; system: "partisan" | "top_two" | "top_four" } = partisan) =>
  normalizePrimaryContest({ office: "us_house", district: "3", rawParty: "Democratic", candidates: [{ name: "Ann Lee", votes: 10 }], ...raw }, source, adapter);

describe("state primary results 2026", () => {
  it("names House districts the way the ledger's seat labels do", () => {
    expect(["1", "01", "12", "AL", "at-large", "0"].map(houseDistrictOf)).toEqual(["01", "01", "12", "AL", "AL", "AL"]);
    expect(() => houseDistrictOf("Ward 3")).toThrow("HOUSE_DISTRICT_INVALID");
  });

  it("normalizes a partisan contest and refuses one without a party", () => {
    expect(normalize({ candidates: [{ name: "Ann  Lee", votes: 10 }, { name: "Bo Kim", votes: 20, winner: true }] })).toMatchObject({
      contestId: "xx:primary:2026:us_house:03:democratic:primary", district: "03", party: "Democratic", advance: 1, countStatus: "certified",
      candidates: [{ name: "Bo Kim", votes: 20 }, { name: "Ann Lee", votes: 10 }], sourceMarkedWinners: ["Bo Kim"], totalVotes: 30,
    });
    expect(() => normalize({ rawParty: null })).toThrow("PARTY_MISSING");
    expect(normalize({ office: "state_lower", district: "Belknap-01" }).district).toBe("belknap 01");
    expect(normalize({ rawParty: "Green" }).party).toBeNull();
  });

  it("advances two or four places on an all-party ballot, with no party", () => {
    expect(normalize({ rawParty: null }, { stateCode: "CA", system: "top_two" })).toMatchObject({ system: "top_two", party: null, advance: 2 });
    expect(normalize({ rawParty: null }, { stateCode: "AK", system: "top_four" }).advance).toBe(4);
    expect(() => normalize({}, { stateCode: "CA", system: "top_two" })).toThrow("PARTY_ON_ALL_PARTY_BALLOT");
  });

  it("accepts unopposed nominees named without a count, up to the seats", () => {
    expect(normalize({ candidates: [{ name: "Ann Lee", votes: null, winner: true }] })).toMatchObject({ unopposedWithoutCount: true, sourceMarkedWinners: ["Ann Lee"], totalVotes: 0 });
    expect(normalize({ seats: 2, candidates: [{ name: "Ann Lee", votes: null, winner: true }, { name: "Bo Kim", votes: null, winner: true }] }).sourceMarkedWinners).toEqual(["Ann Lee", "Bo Kim"]);
    expect(() => normalize({ candidates: [{ name: "Ann Lee", votes: null, winner: true }, { name: "Bo Kim", votes: null, winner: true }] })).toThrow("UNCOUNTED_NOT_UNOPPOSED_NOMINEES");
    expect(() => normalize({ candidates: [{ name: "Ann Lee", votes: null }] })).toThrow("UNCOUNTED_NOT_UNOPPOSED_NOMINEES");
    expect(() => normalize({ candidates: [{ name: "Ann Lee", votes: null, winner: true }, { name: "Bo Kim", votes: 4 }] })).toThrow("UNCOUNTED_NOT_UNOPPOSED_NOMINEES");
  });

  it("keeps a primary nobody filed for, so the holder reads as absent from it", () => {
    expect(normalize({ candidates: [{ name: "Write-ins", votes: 3, writeIn: true }] }).candidates).toHaveLength(1);
    expect(() => normalize({ candidates: [] })).toThrow("NO_CANDIDATE_LINE");
  });

  it("matches the pinned artifact", () => {
    const pinned = readStatePrimaryResults2026();
    expect(pinned.summary.states).toBeGreaterThanOrEqual(45);
    expect(buildStatePrimaryResults2026().packageSha256).toBe(pinned.packageSha256);
  });
});

describe("Arizona and Michigan 2026 primaries", () => {
  const bytesOf = (path: string): Buffer => readFileSync(join(process.cwd(), path));
  const michigan = () => bytesOf("data/source/rapid/state-primary/mi/2026-primary-mvic.html");
  const arizona = () => bytesOf("data/source/rapid/state-primary/az/2026-primary-canvass-transcription.tsv");
  const parseMichigan = (bytes: Buffer) => MICHIGAN_PRIMARY.parse(bytes, MICHIGAN_PRIMARY.sources[0]!, () => bytes);
  const parseArizona = (bytes: Buffer) => ARIZONA_PRIMARY.parse(bytes, ARIZONA_PRIMARY.sources[0]!, () => bytes);

  it("reads Michigan's contests by party and refuses rows that miss a printed total", () => {
    expect(parseMichigan(michigan()).find((contest) => contest.office === "us_house" && contest.district === "1" && contest.rawParty === "DEMOCRATIC")?.candidates).toEqual([
      { name: "Barr, Callie", votes: 62197 }, { name: "Blomquist, Kyle", votes: 37936 }, { name: "Stiles, Wayne", votes: 6213 },
    ]);
    // Unnamed write-ins are not opponents: Cynthia Neeley was unopposed in House 70.
    expect(parseMichigan(michigan()).find((contest) => contest.office === "state_lower" && contest.district === "70" && contest.rawParty === "DEMOCRATIC")?.candidates.map((candidate) => [candidate.name, candidate.writeIn ?? false])).toEqual([["NEELEY, CYNTHIA R.", false], ["WRITE-IN", true]]);
    const html = michigan().toString("utf8");
    expect(() => parseMichigan(Buffer.from(html.replace(">62,197<", ">62,198<")))).toThrow("MICHIGAN_PRIMARY_PARTY_VOTES_MISMATCH");
    expect(() => parseMichigan(Buffer.from(html.replace("STATE PRIMARY, OFFICIAL", "STATE PRIMARY, UNOFFICIAL")))).toThrow("MICHIGAN_PRIMARY_NOT_OFFICIAL");
  });

  it("reads Arizona's transcription with the canvass's nominees", () => {
    const contests = parseArizona(arizona());
    expect(contests.find((contest) => contest.office === "us_house" && contest.district === "4" && contest.rawParty === "Democratic")?.candidates).toEqual([
      { name: "Kai Newkirk", votes: 21544 }, { name: "Greg Stanton", votes: 35551, winner: true },
    ]);
    // A write-in who led but fell short of the minimum vote was not nominated.
    expect(contests.find((contest) => contest.office === "us_house" && contest.district === "3" && contest.rawParty === "Republican")?.candidates).toEqual([{ name: "Nicholas N Glenn", votes: 437 }]);
    for (const contest of contests) expect(contest.candidates.filter((candidate) => candidate.winner).length).toBeLessThanOrEqual(contest.seats!);
    expect(() => parseArizona(Buffer.from(arizona().toString("utf8").replace("us_house\t4\t", "us_house\t10\t")))).toThrow("ARIZONA_PRIMARY_DISTRICT");
  });
});

describe("Hawaii 2026 primary", () => {
  const contests = parseStatePrimaryAdapter(HAWAII_PRIMARY, (source) => readFileSync(join(process.cwd(), source.pdfLayoutExtract ? pdfLayoutExtractPath(source.path) : source.path)));
  const find = (id: string) => contests.find((contest) => contest.contestId === `hi:primary:2026:${id}`);

  it("reads the two tied Republican primaries with the records that settled them", () => {
    // Senate 20 was drawn by lot; the office's notice names the winner.
    expect(find("state_upper:20:republican:primary")).toMatchObject({ candidates: [{ name: "Bob Mcdermott", votes: 1212 }, { name: "Kurt Fevella", votes: 1212 }, { votes: 333 }], sourceMarkedWinners: ["Bob Mcdermott"] });
    // House 43's drawing was set aside, and the vote on the November ballot decided it.
    expect(find("state_lower:43:republican:primary")).toMatchObject({ candidates: [{ name: "Kanani Souza", votes: 842 }, { name: "Sheila Medeiros", votes: 842 }], sourceMarkedWinners: null });
    expect(find("state_lower:43:republican:runoff")).toMatchObject({ candidates: [{ name: "Kanani Souza", votes: 2591 }, { name: "Sheila Medeiros", votes: 2488 }], electionDate: "2026-11-03", sourceId: "hi-2026-general-summary-txt" });
  });
});

describe("Illinois 2026 primary", () => {
  it("keeps a surname that wraps onto the next line of the canvass, lowercase letters and all", () => {
    const canvass = readFileSync(join(process.cwd(), "data/source/rapid/state-primary/il/2026GPOfficialVote-layout.txt"));
    const contests = ILLINOIS_PRIMARY.parse(canvass, ILLINOIS_PRIMARY.sources[0]!, () => canvass);
    expect(contests.find((contest) => contest.office === "state_lower" && contest.district === "5" && contest.rawParty?.startsWith("D"))?.candidates).toEqual([{ name: "KIMBERLY NEELY DuBUCLET", votes: 12943, winner: true }]);
  });
});

describe("primary evidence for a seat", () => {
  const row = (overrides: Partial<PreElectionSeatRow> = {}): PreElectionSeatRow => ({
    chamber: "house", seatId: "seat_house_tx_09_current", seatLabel: "TX-09", stateCode: "TX", holderName: "Al Green", holderId: "G000553", holderParty: "Democratic", scoreStatus: "scored",
    route: "democratic_incumbent_primary", score: 50, rank: 1, chamberRank: 1, nextElectionYear: 2026, openSeatSignal: null, rowSha256: "", ...overrides,
  });
  const contest = (district: string, rawParty: string, names: readonly string[], office: RawPrimaryContest["office"] = "us_house") =>
    normalizePrimaryContest({ office, district, rawParty, candidates: names.map((name, index) => ({ name, votes: 100 - index })) }, source, { stateCode: "TX", system: "partisan" });
  const index = (contests: ReturnType<typeof contest>[]) => buildPrimaryEvidenceIndex(statePrimaryEntries({ contests }));
  const green = { familyName: "Green", givenName: "Al" };

  it("keys seats by office and district", () => {
    expect(seatPrimaryKey(row())).toEqual({ office: "us_house", district: "09" });
    expect(seatPrimaryKey(row({ chamber: "state_house", seatId: "seat_state_nh_lower_belknap-1_2", seatLabel: "NH House Belknap 1" }))).toEqual({ office: "state_lower", district: "belknap 1" });
    expect(seatPrimaryKey(row({ chamber: "governor", seatId: "seat_governor_tx_current", seatLabel: "TX-Gov" }))).toEqual({ office: "governor", district: null });
  });

  it("follows a holder into another district and drops the one they left", () => {
    const found = primaryEvidenceForSeat(index([contest("9", "Democratic", ["Someone New"]), contest("18", "Democratic", ["Christian Menefee", "Al Green"])]), row(), green);
    expect(found.map((evidence) => evidence.contestId)).toEqual(["tx:primary:2026:us_house:18:democratic:primary"]);
  });

  it("ignores a namesake in another district when the holder's own district names them", () => {
    const found = primaryEvidenceForSeat(index([contest("9", "Democratic", ["Al Green"]), contest("18", "Democratic", ["Al B. Green", "Christian Menefee"])]), row(), green);
    expect(found.map((evidence) => evidence.contestId)).toEqual(["tx:primary:2026:us_house:09:democratic:primary"]);
  });

  it("keeps the district's own-party contest as evidence of absence when the holder is nowhere", () => {
    const found = primaryEvidenceForSeat(index([contest("9", "Democratic", ["Someone New"]), contest("9", "Republican", ["Al Greene"])]), row(), green);
    expect(found.map((evidence) => evidence.contestId)).toEqual(["tx:primary:2026:us_house:09:democratic:primary"]);
  });

  it("counts a party primary for a holder the roster lists as independent only when it names them", () => {
    const contests = [contest("9", "Democratic", ["Al Green", "Other"]), contest("9", "Republican", ["Someone"])];
    expect(primaryEvidenceForSeat(index(contests), row({ holderParty: "Independent" }), green).map((evidence) => evidence.party)).toEqual(["Democratic"]);
  });
});
