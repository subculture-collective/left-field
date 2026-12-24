import { describe, expect, it } from "vitest";

import { districtName, isCandidateRow, placePrecincts, PrecinctCollector, precinctName, tallyPresident, tallyQuestion, tallyTotal, type PrecinctOffice, type PrecinctRow, type PrecinctUnit, type SideVotes } from "./precinct-vote-allocation";

const sides = (democratic: number, republican: number, other = 0): SideVotes => ({ democratic, republican, other });
const unit = (precinct: string, president: SideVotes, lower: Record<string, SideVotes>, patch: Partial<PrecinctUnit> = {}): PrecinctUnit => ({ county: "A", jurisdiction: "A", precinct, president, offices: new Map([["lower" as PrecinctOffice, new Map(Object.entries(lower))]]), races: new Map(), questions: new Map(), ...patch });
const place = (units: readonly PrecinctUnit[]) => placePrecincts(units, { office: "lower", districtsFor: (own) => own, turnout: "president" });

describe("districtName", () => {
  it("reads a number with or without zeros as the same district", () => {
    expect(districtName("017")).toBe("17");
    expect(districtName("17")).toBe("17");
    expect(districtName(" 5 ")).toBe("5");
    expect(districtName("007")).toBe(districtName("7"));
  });

  it("reads an ordinal word and its numeral as the same district", () => {
    expect(districtName("FIRST SUFFOLK DISTRICT")).toBe("1st suffolk");
    expect(districtName("1st Suffolk")).toBe("1st suffolk");
    expect(districtName("Second Middlesex")).toBe("2nd middlesex");
    expect(districtName("Third Worcester District")).toBe("3rd worcester");
    expect(districtName("Fourth Essex")).toBe("4th essex");
    expect(districtName("Fifth Norfolk")).toBe("5th norfolk");
  });

  it("drops the zeros before a number after a name", () => {
    expect(districtName("BELKNAP 001")).toBe("belknap 1");
    expect(districtName("Belknap 1")).toBe("belknap 1");
    // The number is part of the name: Rockingham 13 is not Rockingham 1.
    expect(districtName("Rockingham 13")).toBe("rockingham 13");
    expect(districtName("Rockingham 13")).not.toBe(districtName("Rockingham 1"));
  });

  it("reads & and and alike", () => {
    expect(districtName("Cape & Islands")).toBe("cape islands");
    expect(districtName("Cape and Islands")).toBe("cape islands");
    expect(districtName("CAPE AND ISLANDS")).toBe(districtName("Cape & Islands"));
  });

  it("drops the word district", () => {
    expect(districtName("District 12")).toBe("12");
    expect(districtName("House District 12")).toBe("house 12");
  });

  it("reads each of Idaho's two seats in a district as the district", () => {
    expect(districtName("DISTRICT 10 SEAT A")).toBe("10");
    expect(districtName("District 10 Seat B")).toBe("10");
    expect(districtName("district 07 seat a")).toBe("7");
    expect(districtName("DISTRICT 10 SEAT C")).not.toBe("10");
  });

  it("ignores accents and punctuation", () => {
    expect(districtName("Saint-Jean's")).toBe(districtName("Saint Jean s"));
    expect(districtName("Cañon")).toBe("canon");
  });
});

describe("precinctName and isCandidateRow", () => {
  it("keeps what stays the same between two years' files", () => {
    expect(precinctName("Precinct 007")).toBe("7");
    expect(precinctName("PCT. 7")).toBe("7");
    expect(precinctName("Ward 3 Precinct 04.0")).toBe("3 4");
    expect(precinctName("ABS 14")).toBe(precinctName("14 Absentee"));
  });

  it("tells a candidate from a count of ballots", () => {
    for (const row of ["Jane Smith", "YES", "Write-in"]) expect(isCandidateRow(row), row).toBe(true);
    for (const row of ["Total Votes", "Undervotes", "OVER VOTE", "Blank", "Registered Voters", "Cast Votes"]) expect(isCandidateRow(row), row).toBe(false);
  });
});

describe("placePrecincts", () => {
  // District 1 and district 2 each have a precinct that voted wholly in it, so each has a usual rate of votes.
  const whole1 = unit("P1", sides(350, 250, 10), { "1": sides(300, 200) }), whole2 = unit("P3", sides(100, 400, 5), { "2": sides(80, 330) });

  it("gives a precinct in one district all its votes", () => {
    const { placements, unplaced } = place([whole1, whole2]);
    expect(unplaced).toEqual([]);
    expect(placements).toHaveLength(2);
    expect(placements[0]).toMatchObject({ district: "1", split: false, everyone: 1, parties: sides(1, 1, 1) });
    const tallies = tallyPresident(place([whole1, whole2]));
    expect(tallies.get("1")).toMatchObject({ votes: sides(350, 250, 10), mixedVotes: 0 });
    expect(tallies.get("2")).toMatchObject({ votes: sides(100, 400, 5), mixedVotes: 0 });
  });

  describe("a precinct split between two districts", () => {
    // Districts 1 and 2 got 100 and 50 Democratic votes, 60 and 140 Republican ones, in the same precinct.
    const split = unit("P2", sides(200, 220, 20), { "1": sides(100, 60), "2": sides(50, 140) });
    const placed = place([whole1, split, whole2]), parts = placed.placements.filter((placement) => placement.unit === split);

    it("gives each district a share of each party that follows that party's legislative votes", () => {
      expect(parts.map((part) => part.district)).toEqual(["1", "2"]);
      expect(parts[0]!.parties.democratic).toBeCloseTo(100 / 150, 10);
      expect(parts[1]!.parties.democratic).toBeCloseTo(50 / 150, 10);
      expect(parts[0]!.parties.republican).toBeCloseTo(60 / 200, 10);
      expect(parts[1]!.parties.republican).toBeCloseTo(140 / 200, 10);
      expect(parts.every((part) => part.split)).toBe(true);
    });

    it("gives the votes that follow no party, and a ballot question, a share of everyone's legislative votes", () => {
      expect(parts[0]!.everyone).toBeCloseTo(160 / 350, 10);
      expect(parts[1]!.everyone).toBeCloseTo(190 / 350, 10);
      expect(parts[0]!.parties.other).toBeCloseTo(160 / 350, 10);
      expect(parts[0]!.everyone + parts[1]!.everyone).toBeCloseTo(1, 10);
    });

    it("shares Harris's votes by the Democratic legislative votes and Trump's by the Republican ones", () => {
      const one = tallyPresident(placed).get("1")!, two = tallyPresident(placed).get("2")!;
      // The whole precinct P1 adds 350 and 250 to district 1, and P3 adds 100 and 400 to district 2.
      expect(one.votes.democratic).toBeCloseTo(350 + 200 * (100 / 150), 8);
      expect(two.votes.democratic).toBeCloseTo(100 + 200 * (50 / 150), 8);
      expect(one.votes.republican).toBeCloseTo(250 + 220 * (60 / 200), 8);
      expect(two.votes.republican).toBeCloseTo(400 + 220 * (140 / 200), 8);
      expect(one.votes.other + two.votes.other).toBeCloseTo(10 + 5 + 20, 8);
    });

    it("loses none of the precinct's votes between the districts", () => {
      const tallies = tallyPresident(placed);
      expect(tallyTotal(tallies.get("1")!) + tallyTotal(tallies.get("2")!)).toBeCloseTo(610 + 440 + 505, 8);
    });

    it("counts each shared vote by how much of that precinct is the neighbor's", () => {
      const tallies = tallyPresident(placed), one = 200 * (100 / 150) + 220 * (60 / 200) + 20 * (160 / 350), two = 440 - one;
      expect(tallies.get("1")!.mixedVotes).toBeCloseTo(one * (two / 440), 8);
      expect(tallies.get("2")!.mixedVotes).toBeCloseTo(two * (one / 440), 8);
    });

    it("barely counts a precinct where one district has nearly everyone", () => {
      const nearly = unit("P6", sides(480, 480, 40), { "1": sides(384, 384), "2": sides(16, 16) });
      const tallies = tallyPresident(place([whole1, nearly, whole2]));
      expect(tallies.get("1")!.mixedVotes).toBeCloseTo(960 * 0.04, 8);
      expect(tallies.get("2")!.mixedVotes).toBeCloseTo(40 * 0.96, 8);
    });
  });

  describe("a party missing from one part of a split precinct", () => {
    // No Democrat ran in district 2, so Democratic votes cannot be followed there: they follow every vote instead.
    const missing = unit("P4", sides(190, 200, 10), { "1": sides(100, 100), "2": sides(0, 200) });
    const placed = place([whole1, missing, whole2]), parts = placed.placements.filter((placement) => placement.unit === missing);

    it("falls back to all legislative votes for that party, and keeps following the other", () => {
      expect(parts[0]!.parties.democratic).toBeCloseTo(0.5, 10);
      expect(parts[1]!.parties.democratic).toBeCloseTo(0.5, 10);
      expect(parts[0]!.parties.republican).toBeCloseTo(100 / 300, 10);
      expect(parts[1]!.parties.republican).toBeCloseTo(200 / 300, 10);
    });

    it("splits Harris's votes evenly and Trump's by the Republican votes", () => {
      const tallies = tallyPresident(placed);
      expect(tallies.get("1")!.votes.democratic).toBeCloseTo(350 + 190 * 0.5, 8);
      expect(tallies.get("2")!.votes.democratic).toBeCloseTo(100 + 190 * 0.5, 8);
      expect(tallies.get("1")!.votes.republican).toBeCloseTo(250 + 200 * (100 / 300), 8);
    });
  });

  it("shares a ballot question's yes and no votes alike, since it has no party to follow", () => {
    const split = unit("P2", sides(200, 220, 20), { "1": sides(100, 60), "2": sides(50, 140) }, { questions: new Map([["Q", { yes: 100, no: 50 }]]) });
    const whole = unit("P1", sides(350, 250, 10), { "1": sides(300, 200) }, { questions: new Map([["Q", { yes: 10, no: 20 }]]) });
    const tallies = tallyQuestion(place([whole, split, whole2For()]), "Q");
    expect(tallies.get("1")!.votes.yes).toBeCloseTo(10 + 100 * (160 / 350), 8);
    expect(tallies.get("2")!.votes.yes).toBeCloseTo(100 * (190 / 350), 8);
    expect(tallies.get("1")!.votes.no).toBeCloseTo(20 + 50 * (160 / 350), 8);
    expect(tallyQuestion(place([whole, split, whole2For()]), "other question").size).toBe(0);
  });

  it("counts every part as shared when overlapping districts each get the whole precinct", () => {
    const town = unit("Town", sides(60, 40), { "Belknap 1": sides(60, 40), "Belknap 2": sides(30, 20) });
    const { placements } = placePrecincts([town], { office: "lower", districtsFor: (own) => own, turnout: "president", overlapping: true });
    expect(placements.map((placement) => [placement.district, placement.everyone, placement.split])).toEqual([["Belknap 1", 1, false], ["Belknap 2", 1, false]]);
  });

  it("cuts back to the part of a precinct whose races are in the file when far fewer voted than usual", () => {
    // P5 shows 100 legislative votes for 600 voters in district 1, where the usual is about 83 for 100: part of it lies in another district.
    const thin = unit("P5", sides(300, 300), { "1": sides(50, 50) });
    const part = place([whole1, thin, whole2For()]).placements.find((placement) => placement.unit === thin)!;
    expect(part.split).toBe(true);
    expect(part.everyone).toBeLessThan(0.65);
    expect(part.everyone).toBeCloseTo((100 / 600) / (500 / 600), 6);
  });

  it("sets aside a precinct whose district file has no row for it, and one that has no race", () => {
    const lost = unit("Lost", sides(10, 10), {});
    const { placements, unplaced } = placePrecincts([whole1, lost], { office: "lower", districtsFor: (own) => own === lost ? undefined : own, turnout: "president" });
    expect(unplaced).toEqual([lost]);
    expect(placements).toHaveLength(1);
    const none = placePrecincts([whole1, unit("No race", sides(5, 5), {}, { offices: new Map() })], { office: "lower", districtsFor: (own) => own, turnout: "president" });
    expect(none.unplaced).toEqual([]);
    expect(none.placements).toHaveLength(1);
  });

  it("shares the votes of a set-aside precinct among the districts of its county, by the votes each was given", () => {
    const lost = unit("Lost", sides(60, 40), {});
    const placed = placePrecincts([whole1, whole2, lost], { office: "lower", districtsFor: (own) => own === lost ? undefined : own, turnout: "president" });
    const tallies = tallyPresident(placed), one = tallies.get("1")!, two = tallies.get("2")!;
    expect(one.unplacedVotes + two.unplacedVotes).toBeCloseTo(100, 8);
    expect(one.unplacedVotes).toBeCloseTo(100 * (610 / (610 + 505)), 8);
    expect(one.counties.get("A")).toBeCloseTo(610, 8);
  });
});

function whole2For(): PrecinctUnit {
  return unit("P3", sides(100, 400, 5), { "2": sides(80, 330) });
}

describe("PrecinctCollector", () => {
  const row = (patch: Partial<PrecinctRow>): PrecinctRow => ({ county: "A", jurisdiction: "Town", precinct: "1", office: "lower", district: "1", side: "democratic", candidate: "Jane Smith", total: false, votes: 10, ...patch });
  const collect = (rows: readonly PrecinctRow[]) => { const collector = new PrecinctCollector((entry) => `${entry.county}|${entry.precinct}`); for (const entry of rows) collector.add(entry); return collector.units(); };

  it("adds a candidate's voting modes together", () => {
    const units = collect([row({ votes: 30 }), row({ votes: 20 })]);
    expect(units.get("A|1")!.offices.get("lower")!.get("1")).toEqual(sides(50, 0));
  });

  it("takes the total row when it is the larger of the two", () => {
    expect(collect([row({ votes: 30 }), row({ votes: 20 }), row({ votes: 60, total: true })]).get("A|1")!.offices.get("lower")!.get("1")!.democratic).toBe(60);
    expect(collect([row({ votes: 30 }), row({ votes: 20 }), row({ votes: 40, total: true })]).get("A|1")!.offices.get("lower")!.get("1")!.democratic).toBe(50);
  });

  it("leaves out a row with no votes", () => {
    expect(collect([row({ votes: 0 }), row({ votes: -3 })]).size).toBe(0);
  });

  it("reads the presidential vote and ballot questions into their own places", () => {
    const unitOf = collect([row({ office: "president", district: "", votes: 40, side: "republican" }), row({ office: "question", district: "Q", candidate: "YES", side: "other", votes: 7 }), row({ office: "question", district: "Q", candidate: "NO", side: "other", votes: 5 })]).get("A|1")!;
    expect(unitOf.president).toEqual(sides(0, 40));
    expect(unitOf.questions.get("Q")).toEqual({ yes: 7, no: 5 });
    expect(unitOf.offices.size).toBe(0);
  });
});
