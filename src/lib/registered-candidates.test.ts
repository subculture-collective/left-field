import { describe, expect, it } from "vitest";

import type { FecCandidateMasterRow } from "@/rapid-acquisition/fec-candidate-master";

import { registeredEverywhere, registeredFor } from "./registered-candidates";
import { seatFacts } from "./seat-facts";

const row = (over: Partial<FecCandidateMasterRow>): FecCandidateMasterRow => ({ candidateId: "H0", candidateName: "DOE, JANE", party: "DEM", electionYear: 2028, officeState: "NY", office: "H", officeDistrict: "14", incumbentChallengerStatus: null, status: "N", principalCommitteeId: null, ...over });
const house = { chamber: "house", stateCode: "NY", label: "NY-14", nextElection: 2028, holder: "Alexandria Ocasio-Cortez" } as const;
const senate = { chamber: "senate", stateCode: "OH", label: "OH-S3", nextElection: 2028, holder: "Sherrod Brown" } as const;
const from = (...rows: FecCandidateMasterRow[]) => ({ asOf: "2026-12-22", rows });

describe("people registered for a seat's next election", () => {
  it("takes only the seat's own office, state, district and year", () => {
    const names = registeredFor(house, from(row({}), row({ candidateName: "OTHER, DISTRICT", officeDistrict: "13" }), row({ candidateName: "OTHER, YEAR", electionYear: 2026 }), row({ candidateName: "OTHER, STATE", officeState: "NJ" }), row({ candidateName: "OTHER, OFFICE", office: "S", officeDistrict: "00" })))!.candidates.map((person) => person.name);
    expect(names).toEqual(["Jane Doe"]);
  });

  it("reads an at-large seat as district 00", () => {
    expect(registeredFor({ ...house, stateCode: "DE", label: "DE-AL", holder: "Sarah McBride" }, from(row({ officeState: "DE", officeDistrict: "00" })))!.candidates).toHaveLength(1);
  });

  it("lists one person once, and counts them as a candidate if either registration does", () => {
    const { candidates } = registeredFor(house, from(row({ candidateId: "H1" }), row({ candidateId: "H2", candidateName: "DOE, JANE MARIE", status: "C" })))!;
    expect(candidates).toEqual([{ name: "Jane Doe", party: "Democratic", active: true, standing: null }]);
  });

  it("goes by who holds the seat now, not by the file's old incumbent mark", () => {
    const { candidates } = registeredFor(senate, from(row({ office: "S", officeState: "OH", candidateName: "VANCE, J D", party: "REP", incumbentChallengerStatus: "I", status: "C" }), row({ office: "S", officeState: "OH", candidateName: "BROWN, SHERROD", status: "C" })))!;
    expect(candidates.map((person) => [person.name, person.standing])).toEqual([["Sherrod Brown", "holder"], ["J D Vance", "former_holder"]]);
  });

  it("finds a person registered in three states for one year, and nobody else", () => {
    const rows = ["NY", "NJ", "PA"].map((officeState) => row({ office: "S", officeState, candidateName: "DOE, JOHN Q" }));
    expect([...registeredEverywhere([...rows, row({}), row({ officeState: "NJ" })])]).toEqual(["doe|john|2028"]);
    expect(registeredEverywhere([...rows.slice(0, 2), { ...rows[2]!, electionYear: 2030 }]).size).toBe(0);
  });

  it("says nothing about state offices or an unrecorded election year", () => {
    expect(registeredFor({ ...house, chamber: "state_house" }, from(row({})))).toBeNull();
    expect(registeredFor({ ...house, nextElection: null }, from(row({})))).toBeNull();
  });

  it("reads the pinned file for every federal seat", () => {
    const federal = seatFacts().filter((seat) => seat.chamber === "house" || seat.chamber === "senate").map((seat) => registeredFor(seat));
    expect(federal.length).toBeGreaterThan(500);
    expect(federal.every((entry) => entry !== null && entry.asOf >= "2026-12-22")).toBe(true);
    expect(federal.filter((entry) => entry!.candidates.length > 0).length).toBeGreaterThan(50);
  });

  it("no state elects both its senators in the same regular year", () => {
    const years = seatFacts().filter((seat) => seat.chamber === "senate").map((seat) => `${seat.stateCode} ${seat.nextElection}`);
    expect(new Set(years).size).toBe(years.length);
  });
});
