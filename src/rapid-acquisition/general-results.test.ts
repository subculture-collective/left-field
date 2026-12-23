import { describe, expect, it } from "vitest";

import { candidateParty } from "./congress-general-2024";
import { GENERAL_RESULTS } from "./general-results";

const find = (office: string, stateCode: string, district: string | null, year: string) => GENERAL_RESULTS.filter((contest) => contest.office === office && contest.stateCode === stateCode && contest.district === district && contest.date.startsWith(year));

describe("GENERAL_RESULTS", () => {
  it("holds every House seat's 2026 election once, both later classes of senator and every governor's last election", () => {
    const house = GENERAL_RESULTS.filter((contest) => contest.office === "house");
    expect(house).toHaveLength(435);
    expect(new Set(house.map((contest) => `${contest.stateCode}-${contest.district}`)).size).toBe(435);
    expect(GENERAL_RESULTS.filter((contest) => contest.office === "senate" && contest.date.startsWith("2026"))).toHaveLength(35);
    expect(GENERAL_RESULTS.filter((contest) => contest.office === "senate" && contest.date.startsWith("2022")).map((contest) => contest.stateCode)).toHaveLength(33); // Florida's seat was filled again in 2026.
    expect(new Set(GENERAL_RESULTS.filter((contest) => contest.office === "governor").map((contest) => contest.stateCode)).size).toBe(50);
  });

  it("puts the winner first and adds up", () => {
    for (const contest of GENERAL_RESULTS) {
      const votes = contest.candidates.map((candidate) => candidate.votes), label = `${contest.office} ${contest.stateCode} ${contest.district} ${contest.date}`;
      expect(votes, label).toEqual([...votes].sort((left, right) => right - left));
      if (contest.unopposed) expect(contest.totalVotes, label).toBeNull();
      else expect(contest.totalVotes, label).toBe(votes.reduce((sum, value) => sum + value, contest.writeInVotes));
      for (const candidate of contest.candidates) expect(candidate.name, label).toMatch(/^[^[\]{}|<>=]+$/);
      expect(contest.page, label).toMatch(/^https:\/\/en\.wikipedia\.org\/w\/index\.php\?title=[^&]+&oldid=\d+$/);
    }
  });

  it("uses the state's own count where the page mistypes it", () => {
    expect(find("house", "AL", "05", "2026")[0]!.candidates[0]).toEqual({ name: "Dale Strong", party: "Republican", votes: 142_386 });
    expect(find("house", "WI", "07", "2026")[0]!.totalVotes).toBe(340_789);
  });

  it("counts a candidate once across a state's fusion lines, and the last round of a runoff or a ranked count", () => {
    // New York's certified results print these on several lines each.
    expect(find("house", "NY", "14", "2026")[0]!.candidates.filter((candidate) => candidateParty(candidate.party) === "Democratic")).toHaveLength(1);
    expect(find("house", "ME", "02", "2026")[0]).toMatchObject({ settledBy: "ranked", candidates: [{ name: "Paul LePage", votes: 170_890 }, { name: "Matthew Dunlap", votes: 165_432 }] });
    expect(find("house", "LA", "05", "2026")[0]).toMatchObject({ settledBy: "runoff", date: "2026-12-12" });
    expect(find("governor", "LA", null, "2023")[0]).toMatchObject({ settledBy: "primary", date: "2023-10-14" });
  });
});
