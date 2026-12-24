import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { readSeatOutcomeLedger } from "./seat-outcome-ledger";
import { pdfLayoutExtractPath, type StateGeneralSource } from "./state-legislative-general-results";
import { NEW_JERSEY_LEGISLATIVE_PRIMARY, withoutAddresses } from "./state-primary/new-jersey";
import { VIRGINIA_LEGISLATIVE_PRIMARY } from "./state-primary/virginia";
import { buildEarlierStatePrimaryResults, readEarlierStatePrimaryResults } from "./state-primary-results-earlier";
import { buildStatePrimaryResults2026, parseStatePrimaryAdapter, type StatePrimaryAdapter } from "./state-primary-results-2026";

const bytesOf = (source: StateGeneralSource): Buffer => readFileSync(join(process.cwd(), source.pdfLayoutExtract ? pdfLayoutExtractPath(source.path) : source.path));
const contestsOf = (adapter: StatePrimaryAdapter) => parseStatePrimaryAdapter(adapter, bytesOf);

describe("New Jersey's 2023 Senate and 2025 Assembly primaries", () => {
  const contests = contestsOf(NEW_JERSEY_LEGISLATIVE_PRIMARY);
  const contest = (id: string) => contests.find((candidate) => candidate.contestId === id);
  const candidatesIn = (sourceId: string, party: string) => contests.filter((candidate) => candidate.sourceId === sourceId && candidate.party === party).reduce((sum, candidate) => sum + candidate.candidates.length, 0);

  it("reads the candidate counts the lists print for each party", () => {
    expect([candidatesIn("nj-2023-primary-state-senate-pdf", "Democratic"), candidatesIn("nj-2023-primary-state-senate-pdf", "Republican")]).toEqual([47, 41]);
    expect([candidatesIn("nj-2025-primary-general-assembly-pdf", "Democratic"), candidatesIn("nj-2025-primary-general-assembly-pdf", "Republican")]).toEqual([120, 82]);
  });

  it("keeps no address in the retained extracts, and the filter leaves everything else", () => {
    for (const source of NEW_JERSEY_LEGISLATIVE_PRIMARY.sources) expect(bytesOf(source).toString("utf8")).not.toMatch(/\bNJ\b|\b0[78]\d{3}\b|\b(?:AVE|AVENUE|STREET|ROAD|LANE|DRIVE|COURT|BOX)\b/);
    const line = (name: string, address: string, party: string, county = "", slogan = "", tally = "") => `${name.padEnd(27)}${address.padEnd(28)}${party.padEnd(13)}${county.padEnd(10)}${slogan.padEnd(38)}${tally}`.trimEnd();
    const page = (address: string, city: string, overflow: string) => [
      line("Name", "Address", "Party", "County", "Slogan", "Tally"), line("ANA EXAMPLE (w) *", address, "Democratic"), line("", city, ""),
      line("", "", "", "BERGEN", "A SLOGAN FOR 100", "1,234"), overflow, line("", "", "", "", "Total", "1,234"),
    ].join("\n");
    expect(withoutAddresses(page("1 SAMPLE ROAD Apt-Unit 2", "SAMPLETON, NJ 07000", "MARGUERITE LONGNAME-EXAMPLE 22 SAMPLE STREET      Republican")))
      .toBe(page("", "", "MARGUERITE LONGNAME-EXAMPLE".padEnd(55) + "Republican"));
  });

  it("joins a wrapped name and drops the bracket, winner and incumbent marks", () => {
    expect(contest("nj:primary:2023:state_upper:4:republican:primary")).toMatchObject({ electionDate: "2023-06-06", seats: 1, candidates: [{ name: "CHRISTOPHER W. DEL BORRELLO", votes: 5335 }, { name: "NICK DESILVIO" }] });
    expect(contest("nj:primary:2025:state_lower:15:democratic:primary")?.sourceMarkedWinners).toEqual(["VERLINA REYNOLDS-JACKSON", "ANTHONY S. VERRELLI"]);
    expect(contests.flatMap((candidate) => candidate.candidates.map((line) => line.name)).filter((name) => /[()*,\d]|BRACKETED| P\.?$| W$/i.test(name))).toEqual([]);
  });

  it("nominates two Assembly candidates together and one senator", () => {
    expect(contests.filter((candidate) => candidate.office === "state_lower").every((candidate) => candidate.seats === 2 && candidate.advance === 2)).toBe(true);
    // The Senate District 35 primary of 2025 filled the rest of a term.
    expect(contests.filter((candidate) => candidate.special).map((candidate) => candidate.contestId)).toEqual(["nj:primary:2025:state_upper:35:democratic:primary:special", "nj:primary:2025:state_upper:35:republican:primary:special"]);
  });
});

describe("Virginia's 2023 Senate and 2025 House of Delegates primaries", () => {
  const contests = contestsOf(VIRGINIA_LEGISLATIVE_PRIMARY);
  const districts = (office: string, party: string) => contests.filter((contest) => contest.office === office && contest.party === party).map((contest) => Number(contest.district)).sort((left, right) => left - right);

  it("reads only the primaries the state ran", () => {
    expect(districts("state_upper", "Democratic")).toEqual([4, 11, 13, 14, 18, 21, 27, 29, 31, 32, 33, 35, 36, 37, 40]);
    expect(districts("state_upper", "Republican")).toEqual([1, 12, 17, 19, 27, 29, 30]);
    expect(districts("state_lower", "Democratic")).toEqual([1, 40, 49, 57, 72, 73, 75, 81, 89]);
    expect(districts("state_lower", "Republican")).toEqual([21, 37, 46, 49, 62, 70, 89, 97]);
  });

  it("leaves out the 2023 House primaries, which nominated for a term that has ended", () => {
    expect(contests.filter((contest) => contest.office === "state_lower").every((contest) => contest.electionDate === "2025-06-17")).toBe(true);
  });
});

describe("earlier state primary results", () => {
  const built = buildEarlierStatePrimaryResults();

  it("covers the states whose last primary for a seat was before 2026", () => {
    const states = [...new Set(built.contests.map((contest) => contest.stateCode))].sort();
    expect(states).toEqual(["AK", "AR", "CA", "CO", "DC", "DE", "FL", "HI", "IA", "IL", "KS", "KY", "LA", "MS", "MT", "ND", "NE", "NJ", "NM", "NV", "OK", "OR", "PA", "SC", "TX", "UT", "VA", "WA", "WI"]);
    expect(built.contests.every((contest) => contest.electionDate >= "2023-06-01" && contest.electionDate < "2026-01-01")).toBe(true);
    // Every count is of votes for this seat: no line is negative, and named lines never pass the total.
    for (const contest of built.contests) expect(contest.candidates.reduce((sum, { votes }) => sum + votes, 0), contest.contestId).toBeLessThanOrEqual(contest.totalVotes);
  });

  it("reads Mississippi's and South Carolina's runoffs beside the first round", () => {
    const votes = (id: string) => built.contests.find((contest) => contest.contestId === id)?.candidates.map(({ name, votes }) => [name, votes]);
    expect(votes("ms:primary:2023:state_lower:27:democrat:primary")).toEqual([["Kenji L. Holloway", 1470], ["James Edward Woods Jr.", 1441]]);
    expect(votes("ms:primary:2023:state_lower:66:democrat:runoff")).toEqual([["Fabian Nelson", 1328], ["Roshunda Harris-Allen", 599]]);
    // The recount, not the first count of the runoff.
    expect(votes("sc:primary:2024:state_upper:35:democratic:runoff")).toEqual([["Jeffrey R Graham", 1791], ["Austin B Floyd Jr", 1766]]);
  });

  it("says who ran as what where every party shared the ballot", () => {
    const shared = built.contests.filter((contest) => contest.system !== "partisan");
    expect([...new Set(shared.map((contest) => contest.stateCode))].sort()).toEqual(["AK", "CA", "LA", "NE", "WA"]);
    // Nebraska's ballot is nonpartisan; the others print a party for each name.
    for (const contest of shared.filter(({ stateCode }) => ["CA", "LA", "WA"].includes(stateCode))) expect(contest.candidates.filter(({ writeIn }) => !writeIn).every(({ party }) => party !== undefined), contest.contestId).toBe(true);
    const louisiana = shared.filter(({ stateCode }) => stateCode === "LA");
    expect([louisiana.filter(({ advance }) => advance === 1).length, louisiana.filter(({ advance }) => advance === 2).length, louisiana.filter(({ unopposedWithoutCount }) => unopposedWithoutCount).length]).toEqual([124, 20, 68]);
  });

  it("accounts for every district and major party", () => {
    const places = (stateCode: string, office: string) => built.contests.filter((contest) => contest.stateCode === stateCode && contest.office === office && !contest.special).length + built.withoutPrimary.filter((row) => row.stateCode === stateCode && row.office === office).length;
    expect([places("NJ", "state_upper"), places("NJ", "state_lower"), places("VA", "state_upper"), places("VA", "state_lower")]).toEqual([80, 80, 80, 200]);
  });

  it("records a nomination made without a primary as one, not as an unopposed primary", () => {
    expect(built.withoutPrimary.find((row) => row.stateCode === "VA" && row.office === "state_upper" && row.district === "34" && row.party === "Democratic")).toMatchObject({ disposition: "nominated_without_primary", cycleYear: 2023, nominees: ["Scott A. Surovell"] });
    expect(built.contests.filter((contest) => contest.unopposedWithoutCount).every((contest) => contest.candidates.length === 1 && contest.totalVotes === 0)).toBe(true);
    expect(built.withoutPrimary.filter((row) => row.disposition === "no_candidate").every((row) => row.nominees.length === 0)).toBe(true);
  });

  it("matches the pinned artifact", () => {
    expect(readEarlierStatePrimaryResults().packageSha256).toBe(built.packageSha256);
  });

  it("cannot reach the 2026 outcomes", () => {
    expect(() => buildEarlierStatePrimaryResults(undefined, undefined, undefined, [{ ...NEW_JERSEY_LEGISLATIVE_PRIMARY, sources: NEW_JERSEY_LEGISLATIVE_PRIMARY.sources.map((source) => ({ ...source, cycleYear: 2026 })) }])).toThrow("CYCLE");
    expect(() => buildStatePrimaryResults2026(undefined, undefined, [NEW_JERSEY_LEGISLATIVE_PRIMARY])).toThrow("CYCLE");
    expect(JSON.stringify(readSeatOutcomeLedger())).not.toMatch(/:primary:202[35]:/);
  });
});
