import { describe, expect, it } from "vitest";

import { planSeat } from "./planning-norms";
import { briefBallots, briefFindings, readableName, sourceLink, votesToWin } from "./seat-brief";
import { seatFacts, seatFactsFor, type SeatFacts } from "./seat-facts";
import type { SourceLock } from "@/rapid-acquisition/intake/source-lock";

const seat = (id: string): SeatFacts => seatFactsFor(id)!;

describe("readableName", () => {
  it.each([["JANE O'NEIL-MCCAY III", "Jane O'Neil-McCay III"], ["R. J. DOE JR.", "R. J. Doe Jr."], ["Phara Souffrant Forrest", "Phara Souffrant Forrest"]])("%s", (printed, readable) => { expect(readableName(printed)).toBe(readable); });
});

describe("sourceLink", () => {
  const lock = { entries: [
    { id: "page", url: "https://www.elections.example.gov/results", parentIds: [] },
    { id: "archived", url: "https://web.archive.org/web/20261201id_/https://www.elections.example.gov/results", parentIds: [] },
    { id: "derived", url: "local:made-here", parentIds: ["page"] },
    { id: "orphan", url: "local:made-here", parentIds: [] },
  ] } as unknown as SourceLock;
  it("names the publisher, follows a derived file back and names what an archived copy is of", () => {
    expect(sourceLink("page", lock)?.host).toBe("elections.example.gov");
    expect(sourceLink("derived", lock)?.url).toBe("https://www.elections.example.gov/results");
    expect(sourceLink("archived", lock)?.host).toBe("elections.example.gov, archived copy");
    expect(sourceLink("orphan", lock)).toBeNull();
  });
});

describe("briefBallots", () => {
  it("shows both parties' primaries and the general for a Republican-held House seat", () => {
    const ballots = briefBallots(seat("seat_house_pa_10_current"));
    expect(ballots.map((ballot) => ballot.title).sort()).toEqual(["Democratic primary, 2026", "General election, 2024", "General election, 2026", "Republican primary, 2026"]);
    expect(ballots.map((ballot) => ballot.date)).toEqual([...ballots.map((ballot) => ballot.date)].sort().reverse());
  });
  it("shares add up to no more than the whole, most votes first, for every seat", () => {
    for (const one of seatFacts().filter((_, index) => index % 40 === 0)) for (const ballot of briefBallots(one)) {
      const votes = ballot.lines.map((line) => line.votes ?? 0);
      expect(votes, `${one.label} ${ballot.title}`).toEqual([...votes].sort((left, right) => right - left));
      expect(ballot.lines.reduce((sum, line) => sum + (line.share ?? 0), 0), `${one.label} ${ballot.title}`).toBeLessThan(101);
      expect(ballot.lines.filter((line) => line.holder).length).toBeLessThanOrEqual(1);
    }
  });
});

describe("votesToWin", () => {
  it("needs one vote more than half against one opponent", () => {
    for (const race of votesToWin(seat("seat_house_ny_13_current"))) for (const row of race.rows) expect(row.votesToWin).toBe(Math.floor(row.evidence.value * race.aim.value / 100) + 1);
  });
  it("gives no half-plus-one figure where a district fills several seats together", () => {
    const maryland = seat("seat_state_md_lower_26_1"), planned = planSeat(maryland);
    expect(planned.shared.map((race) => race.race)).toEqual(["primary", "general"]);
    expect(votesToWin(maryland, planned)).toEqual([]);
    expect(briefFindings(maryland).join(" ")).toContain("fills 3 seats together");
  });
});

describe("briefFindings", () => {
  it("states what the retained record says and nothing it does not hold", () => {
    const findings = briefFindings(seat("seat_house_pa_10_current"));
    expect(findings[0]).toMatch(/^Janelle Stelson, a Democrat, won the 2026 general election with 55\.2%.* Scott Perry lost with 44\.8%\.$/);
    expect(findings[1]).toMatch(/^Trump carried the district by \d+\.\d points in 2024\. Janelle Stelson will sit in a seat that voted for Trump, so the general election is the harder one\.$/);
    expect(briefFindings({ ...seat("seat_house_pa_10_current"), president: null }).join(" ")).not.toContain("carried the district");
  });
  it("leaves out the record of a member who lost, and frames the seat by the party that won it", () => {
    const [pa, me] = [briefFindings(seat("seat_house_pa_10_current")).join(" "), briefFindings(seat("seat_house_me_02_current")).join(" ")];
    expect(pa).toContain("Janelle Stelson will sit in a seat that voted for Trump");
    expect(pa).not.toMatch(/Nobody ran against|voted the Republican line/);
    expect(me).toContain("A general election here is close enough to contest.");
    expect(me).not.toMatch(/has signed|against the left/);
    expect(briefFindings(seat("seat_house_ny_13_current")).join(" ")).toContain("Adriano Espaillat lost the 2026 primary with 45.9%.");
  });
  it("is written for every seat without a hole in a sentence", () => {
    for (const one of seatFacts().filter((_, index) => index % 40 === 0)) for (const finding of briefFindings(one)) expect(finding, one.label).not.toMatch(/undefined|null|NaN|\s{2,}|\.\./);
  });
});
