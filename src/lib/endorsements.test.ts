import { describe, expect, it } from "vitest";

import { backingRecords, CONTESTED, ENDORSED_RACES, ENDORSED_YEARS, endorsementQuerySearch, endorsementsCsv, endorsementsFor, ENDORSER_RECORDS, ENDORSERS, FIELDS, findEndorsements, leftBackers, parseEndorsementQuery, splits, unionBackers, UNIONS_WITH_THE_LEFT, WINNING_CHALLENGERS } from "./endorsements";
import { outsideRace, outsideRaces } from "./outside-money";
import { seatFacts } from "./seat-facts";

const race = (year: number, state: string, district: string) => ENDORSED_RACES.find(({ id }) => id === `${year}-${state}${district}`)!;

describe("endorsements in House Democratic primaries", () => {
  it("counts the same primaries as the outside money page, with the same winners", () => {
    expect(CONTESTED).toBe(outsideRaces().length);
    for (const one of ENDORSED_RACES) {
      const money = outsideRace(one.year, one.stateCode, one.seat)!;
      expect(money.running, one.id).toBe(one.running); expect(money.held, one.id).toBe(one.held);
      if (money.candidates[0]) expect(money.candidates[0].name, one.id).toBe(one.candidates[0]!.name);
    }
  });
  it("knows every endorser it names, and links web addresses only", () => {
    for (const one of ENDORSED_RACES) {
      expect(one.page).toMatch(/^https:\/\/en\.wikipedia\.org\/w\/index\.php\?title=[^&]+&oldid=\d+$/);
      for (const { backers } of one.candidates) for (const { endorser, source } of backers) { expect(endorser.field in FIELDS).toBe(true); expect(source ?? "https://").toMatch(/^https?:\/\//); }
    }
    expect(ENDORSER_RECORDS.filter(({ open, against, member }) => open.backed + against.backed + member.backed === 0)).toEqual([]);
  });
  it("reads three primaries people know", () => {
    const [winner, beaten] = race(2024, "NY", "16").candidates;
    expect(winner).toMatchObject({ name: "George Latimer", standing: "against", won: true }); expect(winner!.backers.some(({ endorser }) => endorser.id === "aipac")).toBe(true);
    expect(beaten).toMatchObject({ name: "Jamaal Bowman", standing: "member" }); expect(leftBackers(beaten!).map(({ endorser }) => endorser.id)).toEqual(expect.arrayContaining(["dsa", "justice-democrats", "wfp"]));
    expect(leftBackers(race(2018, "NY", "14").candidates[0]!).map(({ endorser }) => endorser.id)).toEqual(expect.arrayContaining(["dsa", "justice-democrats"]));
    expect(unionBackers(race(2020, "IL", "03").candidates[0]!).some(({ endorser }) => endorser.id === "seiu")).toBe(true);
  });
  it("keeps a group and the one named after it apart", () => {
    for (const { candidates } of ENDORSED_RACES) for (const { backers } of candidates) for (const { endorser, source } of backers) if (endorser.id === "aipac") expect(source ?? "").not.toContain("trackaipac");
  });
});

describe("what the endorsements say", () => {
  it("puts every candidate in one kind of backing", () => {
    const all = (["open", "against", "member"] as const).flatMap((standing) => Object.values(backingRecords(standing)));
    expect(all.reduce((sum, { backed }) => sum + backed, 0)).toBe(ENDORSED_RACES.reduce((sum, { candidates }) => sum + candidates.length, 0));
    expect(all.reduce((sum, { won }) => sum + won, 0)).toBe(ENDORSED_RACES.length);
  });
  // The page says this in words, so it has to stay true when the lists are read again.
  it("finds the left doing better with a union in every election year, and against members", () => {
    for (const { year } of ENDORSED_YEARS) {
      const people = ENDORSED_RACES.filter((one) => one.year === year).flatMap(({ candidates }) => candidates).filter((person) => person.standing === "open" && leftBackers(person).length > 0), rate = (rows: typeof people) => rows.filter(({ won }) => won).length / rows.length;
      expect(rate(people.filter((person) => unionBackers(person).length > 0)), String(year)).toBeGreaterThan(rate(people.filter((person) => unionBackers(person).length === 0)));
    }
    const { both, left } = backingRecords("against");
    expect(both.won / both.backed).toBeGreaterThan(4 * (left.won / left.backed));
    expect(backingRecords("against").none.won).toBe(0);
  });
  it("counts a split only where the two sides shared nobody", () => {
    const rows = splits();
    expect(rows.filter(({ held }) => !held).map(({ names }) => names[1])).toEqual(["unions", "AIPAC and its allies", "the New Democrats"]);
    expect(rows.every(({ primaries, first, second }) => first + second <= primaries)).toBe(true);
  });
  it("names everyone who beat a sitting Democrat", () => {
    expect(WINNING_CHALLENGERS).toHaveLength(14);
    expect(WINNING_CHALLENGERS[0]!.race.year).toBe(2026);
    expect(WINNING_CHALLENGERS.find(({ race: { id } }) => id === "2026-NY13")).toMatchObject({ winner: { name: "Darializa Avila Chevalier" }, beaten: { name: "Adriano Espaillat" } });
  });
  it("lists unions by how often they stood with the left", () => {
    expect(UNIONS_WITH_THE_LEFT[0]!.endorser.name).toBe("AFL-CIO");
    for (const { open, against, all } of UNIONS_WITH_THE_LEFT) expect(open.backed + against.backed).toBeLessThanOrEqual(all);
  });
});

describe("the list", () => {
  it("filters by state, year, endorser and kind, and ignores what it does not know", () => {
    const query = parseEndorsementQuery({ state: "mi", year: "2026", by: "dsa", kind: "against" });
    expect(findEndorsements(query).map(({ id }) => id)).toEqual(["2026-MI12", "2026-MI13"]);
    expect(endorsementQuerySearch(query)).toBe("?state=MI&year=2026&by=dsa&kind=against");
    expect(parseEndorsementQuery({ state: "ZZ", year: "1999", by: "nobody", kind: ["open"] })).toEqual({ state: "", year: "", by: "", kind: "" });
    expect(findEndorsements(parseEndorsementQuery({}))).toHaveLength(ENDORSED_RACES.length);
  });
  it("writes one row for each endorsement", () => {
    const one = [race(2026, "CO", "01")], rows = endorsementsCsv(one).trim().split("\n");
    expect(rows).toHaveLength(1 + one[0]!.candidates.reduce((sum, { backers }) => sum + backers.length, 0));
    expect(rows[1]).toContain("Melat Kiros");
  });
  it("finds a seat's own primary", () => {
    const seat = (label: string) => seatFacts().find((row) => row.label === label)!;
    expect(endorsementsFor(seat("CO-01"))).toMatchObject({ id: "2026-CO01" });
    expect(endorsementsFor(seatFacts().find(({ chamber }) => chamber === "senate")!)).toBeUndefined();
  });
  it("lists each endorser once", () => expect(new Set([...ENDORSERS.values()].map(({ name }) => name)).size).toBe(ENDORSERS.size));
});
