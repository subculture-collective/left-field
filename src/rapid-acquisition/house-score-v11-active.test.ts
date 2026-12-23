import { describe, expect, it } from "vitest";

import { buildHouseIncumbentCandidacy, senateFilingMatch } from "./house-incumbent-candidacy";
import { buildHouseScoreV11ActiveProjection, ownSeatNomination, readHouseScoreV11ActiveProjection } from "./house-score-v11-active";
import { readStatePrimaryResults2026 } from "./state-primary-results-2026";

const row = (candidateName: string) => ({ candidateId: "S6XX00001", candidateName, party: "DEM", electionYear: 2026, officeState: "XX", office: "S" as const, officeDistrict: "00", incumbentChallengerStatus: "O" as const, status: "C" as const, principalCommitteeId: null });

describe("house incumbent candidacy and v0.11 open seats", () => {
  it("gates Senate filings on last name plus a given-name token, initial, or unique last name", () => {
    const barry = { first: "Barry", middle: null, nickname: null, officialFull: "Barry Moore", last: "Moore" };
    expect(senateFilingMatch(row("MOORE, FELIX BARRY"), barry, false)).toBe("given_name_token");
    expect(senateFilingMatch(row("MOORE, JOHN"), barry, false)).toBeNull();
    const raja = { first: "Raja", middle: null, nickname: null, officialFull: "Raja Krishnamoorthi", last: "Krishnamoorthi" };
    expect(senateFilingMatch(row("KRISHNAMOORTHI, S"), raja, true)).toBe("unique_last_name_in_state");
    expect(senateFilingMatch(row("KRISHNAMOORTHI, S"), raja, false)).toBeNull();
    expect(senateFilingMatch(row("KRISHNAMOORTHI, R"), raja, false)).toBe("given_name_initial");
  });

  it("finds sixteen House incumbents filed for the 2026 Senate and nothing else", () => {
    const value = buildHouseIncumbentCandidacy();
    expect(value.summary).toMatchObject({ seats: 430, filedForSenate: 16, noHouseRow: 0 });
    expect(value.rows.filter((r) => r.openSeatSignal).map((r) => r.districtLabel).sort()).toEqual(["AL-01", "GA-01", "IL-02", "IL-08", "KY-06", "LA-05", "MA-06", "MI-11", "MN-02", "NH-01", "OK-01", "SC-05", "SC-07", "TX-30", "TX-38", "WY-AL"]);
  });

  it("omits incumbent components on open seats and leaves every other seat unchanged", () => {
    const value = buildHouseScoreV11ActiveProjection();
    expect(value.summary).toMatchObject({ seats: 430, openSeats: 15, democraticOpenSeats: 7, republicanOpenSeats: 8, changedSeats: 15, unchangedSeats: 415 });
    expect(value.rows.filter((r) => r.openSeatSignal === null).every((r) => r.movementFromV10 === 0 && r.omittedComponents.length === 0)).toBe(true);
    expect(value.rows.filter((r) => r.openSeatSignal && r.incumbentParty === "Democratic").every((r) => r.omittedComponents.join() === "incumbent_alignment_gap,cash_vulnerability")).toBe(true);
    expect(readHouseScoreV11ActiveProjection().packageSha256).toBe(value.packageSha256);
  });

  it("does not open a seat whose member filed for the Senate but won their own House primary", () => {
    const nominated = readHouseScoreV11ActiveProjection().rows.filter((r) => r.ownSeatPrimaryId !== null);
    expect(nominated).toHaveLength(1);
    expect(nominated[0]).toMatchObject({ districtLabel: "SC-07", openSeatSignal: null, ownSeatPrimaryId: "sc:primary:2026:us_house:07:republican:primary", omittedComponents: [], movementFromV10: 0 });
    expect(nominated[0]!.senateCandidateIds.length).toBeGreaterThan(0);
  });

  it("reads a nomination only from the member's own party in their own district", () => {
    const results = readStatePrimaryResults2026(), fry = { familyName: "Fry", givenName: "Russell" };
    expect(ownSeatNomination(results, { districtLabel: "SC-07", incumbentParty: "Republican" }, fry)).toBe("sc:primary:2026:us_house:07:republican:primary");
    expect(ownSeatNomination(results, { districtLabel: "SC-07", incumbentParty: "Democratic" }, fry)).toBeNull();
    expect(ownSeatNomination(results, { districtLabel: "SC-05", incumbentParty: "Republican" }, fry)).toBeNull();
    expect(ownSeatNomination(results, { districtLabel: "SC-07", incumbentParty: "Republican" }, { familyName: "Norman", givenName: "Ralph" })).toBeNull();
  });
});
