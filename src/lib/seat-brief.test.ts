import { describe, expect, it } from "vitest";

import { planSeat } from "./planning-norms";
import { briefBallots, briefFindings, sourceLink, votesToWin } from "./seat-brief";
import { seatFacts, seatFactsFor, type SeatFacts } from "./seat-facts";
import type { SourceLock } from "@/rapid-acquisition/intake/source-lock";

const seat = (id: string): SeatFacts => seatFactsFor(id)!;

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

describe("Louisiana's October ballot", () => {
  const la = (label: string): SeatFacts => seatFacts().find((one) => one.label === label)!;
  it("is one election, not a primary and a general, where a majority settled it", () => {
    const ballots = briefBallots(la("LA House 104")), findings = briefFindings(la("LA House 104")).join(" ");
    expect(ballots.map(({ title, date }) => [title, date])).toEqual([["October election, 2023", "2023-10-14"]]);
    expect(ballots[0]!.notes).toEqual(["Every party shared one ballot in October. A majority on it won the seat, so there was no November runoff."]);
    expect(findings).toContain("Jay Gallé won the October 2023 election with 64.4%, 2,792 votes ahead.");
    expect(findings).not.toMatch(/2023 primary|2023 general election with/);
  });
  it("is the first of two where nobody had a majority", () => {
    expect(briefBallots(la("LA House 105")).map(({ title }) => title)).toEqual(["November runoff, 2023", "October election, 2023"]);
    expect(briefBallots(la("LA House 105"))[1]!.notes).toContain("Nobody passed half, so the first two met in a November runoff.");
    const findings = briefFindings(la("LA House 18")).join(" ");
    expect(findings).toContain("Nobody passed half on the October 2023 ballot. Jeremy LaCombe got 43.1% there and won the November runoff with 55.4%.");
    expect(findings).not.toMatch(/2023 primary|general election/);
  });
  it("says how the present holder got in where they came later", () => {
    expect(briefFindings(la("LA House 100"))).toContain("Dana Henry won the runoff on March 14, 2026 with 2,068 of 3,866 votes, 270 ahead of Kenya Rounds. They were not on the 2023 ballot.");
  });
  it("speaks of Louisiana’s one October ballot, not of a primary", () => {
    const words = briefFindings(la("LA House 100"))[0];
    expect(words).toContain("one October ballot");
    expect(words).not.toMatch(/primary|general election/);
  });
  it("needs half of a usual October turnout, not of the presidential one", () => {
    const [race, ...others] = votesToWin(la("LA House 99"));
    expect(others).toEqual([]);
    expect(race!.rows[0]!.evidence.label).toBe("A typical contested October election here");
    expect(race!.rows[0]!.evidence.value).toBeLessThan(la("LA House 99").president!.harrisVotes! * 0.65);
    expect(briefFindings(la("LA House 99")).at(-1)).toContain("win the seat in October without a runoff.");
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
    expect(findings[1]).toMatch(/^Donald Trump carried the district by \d+\.\d points in 2024\. Janelle Stelson will sit in a seat that voted for Trump, so the general election is the harder one\.$/);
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
  it("never says nobody ran against somebody who was not running", () => {
    const absent = seatFacts().filter(({ primary }) => primary && !primary.contested && primary.holderReason);
    expect(absent.length).toBeGreaterThan(200);
    for (const one of absent) expect(briefFindings(one).join(" "), one.label).not.toContain("Nobody ran against");
  });
  it("is written for every seat without a hole in a sentence", () => {
    for (const one of seatFacts().filter((_, index) => index % 40 === 0)) for (const finding of briefFindings(one)) expect(finding, one.label).not.toMatch(/undefined|null|NaN|\s{2,}|\.\./);
  });
});
