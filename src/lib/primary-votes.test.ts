import { describe, expect, it } from "vitest";

import { electorateFor, electorateSeats, ELECTORATES, percent } from "./primary-precincts";
import { findPrimaryVotes, parsePrimaryVotesQuery, primaryBases, primaryVotesCsv, primaryVotesSearch, shareOf } from "./primary-votes";

const read = (search: string) => parsePrimaryVotesQuery(Object.fromEntries(new URLSearchParams(search)));

describe("districts by how their Democrats voted", () => {
  it("starts with the candidate Bernie Sanders endorsed and keeps every choice in the address", () => {
    expect(electorateFor("ma-senate-2026").people[read("primary=ma-senate-2026").by]).toBe("Ed Markey"); expect(electorateFor("pa-philadelphia-mayor-2023").people[read("primary=pa-philadelphia-mayor-2023").by]).toBe("Helen Gym");
    for (const search of ["", "?by=1&office=lower&held=unopposed&sort=low", "?primary=ma-senate-2026&held=challenged", "?primary=pa-philadelphia-mayor-2023&by=0&sort=votes"]) expect(primaryVotesSearch(read(search))).toBe(search);
    expect(primaryVotesSearch(read("primary=nope&by=9&office=mayor&held=x&sort=toString"))).toBe(""); expect(primaryVotesSearch(read(""), 2)).toBe("?page=2");
  });
  it("filters and orders", () => {
    const found = findPrimaryVotes(read("office=lower&held=unopposed")), shares = found.map((one) => shareOf(one, 0));
    expect(found.length).toBeGreaterThan(10); expect(shares).toEqual([...shares].sort((left, right) => right - left));
    expect(found.every(({ seat }) => seat.chamber === "state_house" && seat.party === "Democratic" && seat.primary?.contested === false)).toBe(true);
    const all = ["democrat", "republican"].map((held) => findPrimaryVotes(read(`held=${held}`)).length);
    expect(all[0]! + all[1]!).toBe(electorateSeats(ELECTORATES[0]!).length);
  });
  it("counts the districts where a candidate beat their own share", () => {
    for (const id of ELECTORATES) for (const at of electorateFor(id).people.keys()) for (const { above, unopposed, districts, office } of primaryBases(id, at)) { expect(unopposed).toBeLessThanOrEqual(above); expect(above, `${id} ${office}`).toBeLessThanOrEqual(districts); }
    const mamdani = electorateFor("ny-mayor-2025"), overall = percent(mamdani.totals[0]!, mamdani.cast), lower = primaryBases("ny-mayor-2025", 0).find(({ office }) => office === "lower")!;
    expect(lower.districts).toBe(65); expect(lower.above).toBe(new Set(findPrimaryVotes(read("office=lower")).filter((one) => shareOf(one, 0) > overall).map(({ row }) => row.key)).size);
  });
  it("downloads one line for each seat", () => {
    const query = read("primary=mn-senate-2026"), found = findPrimaryVotes(query), lines = primaryVotesCsv(electorateFor(query.primary), found).trim().split(/\r?\n/);
    expect(lines).toHaveLength(found.length + 1); expect(lines[0]).toContain("Peggy Flanagan,Angie Craig"); expect(new Set(lines.map((line) => line.split(",").length)).size).toBe(1);
  });
});
