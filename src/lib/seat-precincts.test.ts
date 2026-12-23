import { describe, expect, it } from "vitest";

import type { DistrictPrecinct } from "@/rapid-acquisition/district-precincts";
import type { SideVotes } from "@/rapid-acquisition/precinct-vote-allocation";

import { seatFacts, type SeatFacts } from "./seat-facts";
import { buildPrecinctList, orderPrecincts, precinctLabel, precinctsCsv, precinctsFor, readable } from "./seat-precincts";

const seat = (label: string): SeatFacts => seatFacts().find((row) => row.label === label)!;
const votes = (democratic: number, republican: number, other = 0): SideVotes => ({ democratic, republican, other });
const row = (precinct: string, president: SideVotes, patch: Partial<DistrictPrecinct> = {}): DistrictPrecinct => ({ county: "42043", place: "DAUPHIN", precinct, central: false, split: false, president, race: null, ...patch });
const none: ReadonlyMap<string, string> = new Map();

describe("a precinct's name", () => {
  it.each([
    ["01001", "AUTAUGA", "OLD HOPEWELL CHURCH", "Old Hopewell Church"], ["25017", "MIDDLESEX", "WALTHAM_ward9_precinct2", "Waltham, ward 9, precinct 2"], ["25017", "MIDDLESEX", "BELMONT_ward0_precinct4", "Belmont, precinct 4"],
    ["26161", "WASHTENAW", "ANN ARBOR CITY 1 Ward 5", "Ann Arbor City, ward 5, precinct 1"], ["26125", "OAKLAND", "BERKLEY CITY 3 Ward 0", "Berkley City, precinct 3"], ["36047", "KINGS", "069/52", "AD 52, ED 69"], ["36065", "ONEIDA", "Town of Vienna 2 LD 999", "Town of Vienna 2"],
    ["48157", "FORT BEND", "791006", "Precinct 1006"], ["48309", "MCLENNAN", "1550002", "Precinct 2"], ["17031", "COOK", "7600027.0", "Cook 7600027"], ["35043", "SANDOVAL", "PCT 080", "Precinct 080"], ["55079", "MILWAUKEE", "CITY OF MILWAUKEE WARD 66", "City of Milwaukee Ward 66"], ["49035", "SALT LAKE", "SJD026", "SJD026"], ["42101", "PHILADELPHIA", "38-17", "Ward 38, division 17"],
  ])("%s %s %s", (county, place, precinct, name) => expect(precinctLabel({ county, place, precinct }, none)).toBe(name));
  it("comes from the state or county where the returns give a number", () => {
    expect(precinctLabel({ county: "42001", place: "ADAMS", precinct: "10" })).toBe("Abbottstown");
    expect(precinctLabel({ county: "27001", place: "AITKIN", precinct: "5" })).toBe("Aitkin");
  });
  it("writes ordinals small", () => expect(["SUSQUEHANNA TWP 9TH WARD", "2ND PCT"].map(readable)).toEqual(["Susquehanna Township 9th Ward", "2nd Precinct"]));
  it("keeps initials and Mc names", () => expect(["VFD NO 2 MCCORDS", "W BUCHANAN ED 4", "O'BRIEN"].map(readable)).toEqual(["VFD No 2 McCords", "W Buchanan ED 4", "O'Brien"]));
});

describe("a district's list", () => {
  const list = buildPrecinctList([row("1", votes(100, 40), { race: votes(80, 50) }), row("2", votes(500, 90, 10), { race: votes(450, 100) }), row("3", votes(300, 290), { race: votes(310, 270) }), row("Absentee", votes(100, 20), { central: true, race: votes(100, 20) })]);
  it("puts the most Harris votes first and says how many precincts hold half", () => {
    expect(list.precincts.map(({ published }) => published)).toEqual(["2", "3", "1"]);
    expect(list.half).toBe(1);
    expect(list.precincts.map(({ runningTotal }) => runningTotal)).toEqual([50, 80, 90]);
  });
  it("keeps votes no neighborhood can claim apart, and counts them in the total", () => {
    expect(list.central.map(({ published }) => published)).toEqual(["Absentee"]);
    expect([list.harris, list.votes, Math.round(list.centralShare)]).toEqual([1_000, 1_450, 8]);
  });
  it("compares the seat's Democrats with Harris only where there was a real one", () => {
    expect(list.race).toEqual({ democratic: 940, harris: 1_000, all: true, opposed: true });
    expect(list.precincts.map(({ behind }) => behind)).toEqual([50, -10, 20]);
    const writeIn = buildPrecinctList([row("1", votes(100, 40), { race: votes(4, 100) })]);
    expect([writeIn.race, writeIn.precincts[0]!.behind]).toEqual([null, null]);
  });
  it("says when the state counted something else", () => {
    expect(buildPrecinctList([row("1", votes(100, 40))], 101).stateCount).toBeNull();
    expect(buildPrecinctList([row("1", votes(100, 40))], 110).stateCount).toBe(110);
  });
  it("can be put in other orders and searched", () => {
    const rows = [...list.precincts, ...buildPrecinctList([row("tiny", votes(5, 0))]).precincts];
    expect(orderPrecincts(rows, "behind").map(({ published }) => published)).toEqual(["2", "1", "3", "tiny"]);
    expect(orderPrecincts(rows, "share").map(({ published }) => published)).toEqual(["2", "1", "3", "tiny"]);
    expect(orderPrecincts(rows, "close")[0]!.published).toBe("3");
    expect(orderPrecincts(rows, "harris", "dauphin tiny").map(({ published }) => published)).toEqual(["tiny"]);
  });
  it("downloads every row with the name the county used", () => {
    const lines = precinctsCsv(list).trimEnd().split("\r\n");
    expect(lines).toHaveLength(5);
    expect(lines[0]).toMatch(/^precinct,area,county,precinct_in_file,/);
    expect(lines[4]).toMatch(/,Absentee,no,yes,100,20,0,83\.3,100,20,0,0$/);
  });
});

describe("a seat's precincts", () => {
  it("add up to the vote for president on its page", () => {
    for (const label of ["NY House 57", "MN House 60A", "WI Senate 3"]) { const { list } = precinctsFor(seat(label)); expect(Math.abs(list!.harris - seat(label).president!.harrisVotes!)).toBeLessThan(5); }
  });
  it("are missing for a reason", () => {
    expect(precinctsFor(seat("TX-07")).reason).toMatch(/new U\.S\. House districts/);
    expect(precinctsFor(seatFacts().find(({ stateCode, chamber }) => stateCode === "LA" && chamber === "state_house")!).reason).toMatch(/early votes/);
    expect(precinctsFor(seatFacts().find(({ chamber }) => chamber === "governor")!).reason).toMatch(/votes for this office/);
    for (const row of seatFacts().filter((_, index) => index % 97 === 0)) { const { list, reason } = precinctsFor(row); expect(list === null).toBe(reason !== null); }
  });
});
