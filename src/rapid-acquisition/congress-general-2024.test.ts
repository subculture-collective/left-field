import { describe, expect, it } from "vitest";

import { candidateParty, parseCongressGeneral, readCongressGeneral2024 } from "./congress-general-2024";
import { readRetainedSource, readSourceLock } from "./intake/source-lock";

const contests = readCongressGeneral2024();
const house = (stateCode: string, district: string) => contests.find((contest) => contest.office === "house" && contest.stateCode === stateCode && contest.district === district)!;
const clerkText = (): string => readRetainedSource(readSourceLock(process.cwd()), "clerk-text", process.cwd()).bytes.toString("utf8");

describe("the House Clerk's 2024 statistics", () => {
  it("reads the 435 House seats and the Senate seats of the year", () => {
    expect(contests.filter((contest) => contest.office === "house" && contest.stateCode !== "DC")).toHaveLength(435);
    expect(contests.filter((contest) => contest.office === "senate")).toHaveLength(35);
    expect(contests.filter((contest) => contest.unexpiredTerm).map((contest) => contest.stateCode).sort()).toHaveLength(2);
    expect(new Set(contests.filter((contest) => contest.office === "house").map((contest) => `${contest.stateCode}-${contest.district}`)).size).toBe(contests.filter((contest) => contest.office === "house").length);
  });

  it("adds a contest's votes the way the Clerk's table of party totals does, or refuses to read", () => {
    const text = clerkText(), at = text.indexOf("Nick LaLota, Republican"), line = text.indexOf("200,802", at);
    expect(line).toBeGreaterThan(at);
    expect(() => parseCongressGeneral(`${text.slice(0, line)}200,803${text.slice(line + "200,802".length)}`)).toThrow(/^CONGRESS_GENERAL_TOTALS_DIFFER:house:NY:/);
    expect(() => parseCongressGeneral(text.slice(0, text.indexOf("Recapitulation of Votes Cast for United States Representatives")))).toThrow(/^CONGRESS_GENERAL_PUBLISHED_TABLE_MISSING:Representatives/);
  });

  it("gives NY-14 192,551 votes, 132,714 of them for the winner", () => {
    expect(house("NY", "14")).toEqual({
      stateCode: "NY", office: "house", district: "14", unexpiredTerm: false, writeInVotes: 759, totalVotes: 192_551, unopposed: null,
      candidates: [{ name: "Alexandria Ocasio-Cortez", party: "Democrat", votes: 132_714 }, { name: "Tina Forte", party: "Republican", votes: 59_078 }],
    });
  });

  it("counts every ballot line of a candidate on a fusion ballot together, and none of the blank or void ballots", () => {
    // The Clerk prints LaLota 200,802 on the Republican line plus 25,483 on Conservative, and Avlon 181,647 plus 1,893 on Common Sense Suffolk.
    const contest = house("NY", "01");
    expect(contest.candidates).toEqual([{ name: "Nick LaLota", party: "Republican", votes: 200_802 + 25_483 }, { name: "John P. Avlon", party: "Democrat", votes: 181_647 + 1_893 }]);
    expect(contest.writeInVotes).toBe(275);
    expect(contest.totalVotes).toBe(226_285 + 183_540 + 275);
  });

  it("leaves a candidate nobody ran against with no count", () => {
    expect(house("OK", "03")).toMatchObject({ candidates: [], totalVotes: null, writeInVotes: 0, unopposed: { name: "Frank D. Lucas", party: "Republican" } });
    expect(house("FL", "20")).toMatchObject({ candidates: [], totalVotes: null, unopposed: { name: "Sheila Cherfilus-McCormick", party: "Democrat" } });
    expect(contests.filter((contest) => contest.unopposed).map((contest) => `${contest.stateCode}-${contest.district}`).sort()).toEqual(["FL-20", "OK-03"]);
  });

  it("sorts candidates by votes and names the at-large seat", () => {
    for (const contest of contests) for (let index = 1; index < contest.candidates.length; index += 1) expect(contest.candidates[index - 1]!.votes).toBeGreaterThanOrEqual(contest.candidates[index]!.votes);
    expect(house("VT", "AL").candidates[0]).toMatchObject({ name: "Becca Balint", party: "Democrat" });
  });

  it("reads a Senate seat with no district, and marks one filled for an unexpired term", () => {
    const schiff = contests.find((contest) => contest.office === "senate" && contest.stateCode === "CA")!;
    expect(schiff).toMatchObject({ district: null, unexpiredTerm: true, totalVotes: 15_041_688 });
    expect(contests.find((contest) => contest.office === "senate" && contest.stateCode === "AZ")).toMatchObject({ unexpiredTerm: false, candidates: [{ name: "Ruben Gallego" }, { name: "Kari Lake" }, { name: "Eduardo Quintana" }] });
  });
});

describe("candidateParty", () => {
  it("counts the Clerk's party names with the two major parties", () => {
    expect(candidateParty("Democrat")).toBe("Democratic");
    expect(candidateParty("Democratic-Farmer-Labor")).toBe("Democratic");
    expect(candidateParty("DFL")).toBe("Democratic");
    expect(candidateParty("Republican")).toBe("Republican");
    expect(candidateParty("Republican, Libertarian")).toBe("Republican");
    for (const party of ["Independent", "Green", "Libertarian", "Working Families", ""]) expect(candidateParty(party), party).toBe("Other");
  });
});
