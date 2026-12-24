import { describe, expect, it } from "vitest";

import type { RawGeneralContest, StateGeneralSource } from "../state-legislative-general-results";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";
import { oklahomaWithdrawals } from "../state-primary/oklahoma";
import { leftOffBallot, legislativeNominees } from "./left-off-ballot";

const source: StateGeneralSource = { id: "zz-primary", url: "https://example.test/", path: "zz.csv", cycleYear: 2026, electionDate: "2026-06-16", note: "" };
const contest = (district: string, rawParty: string, candidates: RawPrimaryContest["candidates"], more: Partial<RawPrimaryContest> = {}): RawPrimaryContest => ({ office: "state_lower", district, rawParty, candidates, ...more }) as RawPrimaryContest;
const adapter = (contests: readonly RawPrimaryContest[]): StatePrimaryAdapter => ({ stateCode: "ZZ", authority: "", certificationStatus: "official", sources: [source], expectedContests: {}, parse: () => [...contests] }) as unknown as StatePrimaryAdapter;
const nominees = (...contests: RawPrimaryContest[]) => legislativeNominees(adapter(contests), () => Buffer.from(""));

describe("seats filled without a November race", () => {
  it("takes the runoff's winner over the first round's, and leaves out write-ins and unexpired terms", () => {
    const found = nominees(
      contest("1", "DEM", [{ name: "Ann", votes: 50 }, { name: "Bo", votes: 40 }]), contest("1", "DEM", [{ name: "Ann", votes: 45 }, { name: "Bo", votes: 46 }], { stage: "runoff" }),
      contest("2", "REP", [{ name: "Cy", votes: null }]), contest("3", "DEM", [{ name: "Di", votes: 9 }, { name: "Write-in", votes: 12, writeIn: true }]), contest("4", "DEM", [{ name: "Ed", votes: 9 }], { special: true }),
    );
    expect(found.map(({ district, name }) => [district, name])).toEqual([["1", "Bo"], ["2", "Cy"], ["3", "Di"]]);
  });

  it("stops on a tie nobody settled", () => {
    expect(() => nominees(contest("1", "DEM", [{ name: "Ann", votes: 50 }, { name: "Bo", votes: 50 }]))).toThrow("LEFT_OFF_BALLOT_NOMINEE:ZZ:state_lower:1:DEM");
  });

  it("fills a seat only where one party has a nominee and November has no race", () => {
    const list = nominees(contest("1", "DEM", [{ name: "Ann", votes: 5 }]), contest("2", "DEM", [{ name: "Bo", votes: 5 }]), contest("3", "DEM", [{ name: "Cy", votes: 5 }]), contest("3", "REP", [{ name: "Di", votes: 5 }]));
    const held = [{ chamber: "lower", district: "2", candidates: [] }] as unknown as RawGeneralContest[];
    expect(leftOffBallot(list, held, source, "2026-11-03")).toEqual([{ chamber: "lower", district: "1", electionDate: "2026-11-03", candidates: [{ name: "Ann", rawParty: "DEM", votes: null }] }]);
    expect(leftOffBallot(list, held, { ...source, id: "another" }, "2026-11-03")).toEqual([]);
  });
});

describe("Oklahoma's list of withdrawals", () => {
  it("reads the web page and the PDF's text alike", () => {
    const row = [{ number: 516, name: "Ana Example", date: "2026-04-07" }];
    expect(oklahomaWithdrawals(Buffer.from("<table><tr><td>00516</td><td>Ana Example</td><td>State Representative, District 21</td><td>4/7/2026</td></tr></table>"))).toEqual(row);
    expect(oklahomaWithdrawals(Buffer.from("  00516   Ana Example     State Representative, District 21     4/7/2026\n"))).toEqual(row);
    expect(() => oklahomaWithdrawals(Buffer.from("No candidates withdrew."))).toThrow("WITHDRAWALS_EMPTY");
  });
});
