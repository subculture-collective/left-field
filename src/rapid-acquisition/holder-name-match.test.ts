import { describe, expect, it } from "vitest";

import { congressHolderName, familyMatches, holderMatches, KNOWN_BALLOT_NAMES, KNOWN_GIVEN_NAMES, KNOWN_NAMESAKES, knownNamesOf, normalizeName, uniqueHolderMatch } from "./holder-name-match";

describe("holder name match", () => {
  it("normalizes to lowercase letters and single spaces", () => {
    // An apostrophe joins a name ("O'Neil", "Dar'shun"); other punctuation separates.
    expect(normalizeName("  Sánchez-O'Neil,  J. ")).toBe("sanchez oneil j");
  });

  it("matches the roster rule across name orders and markers", () => {
    expect(holderMatches({ familyName: "Case", givenName: "Ed" }, "CASE, Ed")).toBe(true);
    expect(holderMatches({ familyName: "Cameron", givenName: "Mike" }, "Mike Cameron (I)")).toBe(true);
    expect(holderMatches({ familyName: "Clyburn", givenName: "James" }, "James E Jim Clyburn")).toBe(true);
    expect(holderMatches({ familyName: "Thompson", givenName: "Bennie" }, "Bennie G. Thompson")).toBe(true);
    expect(holderMatches({ familyName: "Cohen", givenName: "Steve" }, "Justin J. Pearson")).toBe(false);
    expect(holderMatches({ familyName: "Pearson", givenName: "Steve" }, "Justin J. Pearson")).toBe(false);
    expect(holderMatches({ familyName: "", givenName: "Steve" }, "Steve Cohen")).toBe(false);
  });

  it("matches a nickname or initial against the formal ballot name, both ways", () => {
    expect(holderMatches({ familyName: "Bearden", givenName: "Tim" }, "Timothy J. Bearden (I)")).toBe(true);
    expect(holderMatches({ familyName: "Moser", givenName: "Kim" }, "Kimberly Poore MOSER")).toBe(true);
    expect(holderMatches({ familyName: "Goodwin", givenName: "Ed" }, "Edward C. Goodwin")).toBe(true);
    expect(holderMatches({ familyName: "Troy", givenName: "Dan" }, "Daniel P. Troy")).toBe(true);
    expect(holderMatches({ familyName: "Harbison", givenName: "Ed" }, "Edward D Harbison")).toBe(true);
    expect(holderMatches({ familyName: "Harbison", givenName: "Edward" }, "Ed Harbison")).toBe(true);
    expect(holderMatches({ familyName: "Harbison", givenName: "E." }, "Edward D Harbison")).toBe(true);
    // A single-letter prefix is an initial; two letters that are not a prefix are a different name.
    expect(holderMatches({ familyName: "Harbison", givenName: "Al" }, "Edward D Harbison")).toBe(false);
  });

  it("keeps an apostrophe-joined given name whole", () => {
    expect(normalizeName("Dar'shun")).toBe("darshun");
    expect(holderMatches({ familyName: "Kendrick", givenName: "Dar'shun" }, "Darshun Nicole Kendrick (I)")).toBe(true);
  });

  it("takes the source's incumbent marker as identity when the family name matches", () => {
    expect(holderMatches({ familyName: "Jones", givenName: "Nissa" }, "Anissa M. Jones (I)")).toBe(true);
    expect(holderMatches({ familyName: "Campbell", givenName: "Joe" }, "Joseph M. Campbell (I)")).toBe(true);
    expect(holderMatches({ familyName: "Campbell", givenName: "Jim" }, "Joseph M. Campbell")).toBe(false);
    expect(holderMatches({ familyName: "Smith", givenName: "Joe" }, "Joseph M. Campbell (I)")).toBe(false);
  });

  it("matches common nicknames both ways, and the roster's own nickname", () => {
    expect(holderMatches({ familyName: "Campbell", givenName: "Joe" }, "Joseph M. Campbell")).toBe(true);
    expect(holderMatches({ familyName: "Ogles", givenName: "Andrew" }, "Andy Ogles")).toBe(true);
    expect(holderMatches({ familyName: "Rogers", givenName: "Harold" }, "Hal Rogers")).toBe(true);
    expect(holderMatches({ familyName: "Cook", givenName: "Bill" }, "William Cook")).toBe(true);
    expect(holderMatches({ familyName: "Schwanke", givenName: "Becky" }, "Rebecca A. Schwanke")).toBe(true);
    expect(holderMatches({ familyName: "Begich", givenName: "Nicholas" }, "Nick Begich")).toBe(true);
    // New Hampshire's 2026 ballots: "Gerald W. R. Ward" and "Laurence A. Miner" are Gerry Ward and Larry Miner.
    expect(holderMatches({ familyName: "Ward", givenName: "Gerry" }, "Gerald W. R. Ward")).toBe(true);
    expect(holderMatches({ familyName: "Miner", givenName: "Larry" }, "Laurence A. Miner")).toBe(true);
    expect(holderMatches({ familyName: "Paquette", givenName: "Kathi" }, "Kathleen Paquette")).toBe(true);
    // A nickname is not any name: Bill is not Robert.
    expect(holderMatches({ familyName: "Cook", givenName: "Bill" }, "Robert Cook")).toBe(false);
    // The Congress roster records "Charles (Chuck)" and a nickname field.
    expect(holderMatches({ familyName: "Hill", givenName: "J.", nickname: "French" }, "French Hill")).toBe(true);
    expect(holderMatches({ familyName: "Correa", givenName: "J.", nickname: "Lou" }, "Lou Correa")).toBe(true);
    expect(holderMatches({ familyName: "Edwards", givenName: "Charles (Chuck)" }, "Chuck Edwards")).toBe(true);
  });

  it("does not read a comma before a suffix as LAST, First", () => {
    expect(holderMatches({ familyName: "Long", givenName: "Jeff" }, "Jeffrie E. Long, Jr.")).toBe(true);
    expect(holderMatches({ familyName: "Lombardo", givenName: "Joe" }, "LOMBARDO, JOSEPH")).toBe(true);
  });

  it("matches one word of a compound family name only on a full first-name match", () => {
    const holder = { familyName: "Graham Nordone", givenName: "Darline" };
    expect(holderMatches(holder, "Darline Graham")).toBe(true);
    expect(holderMatches(holder, "D. Graham")).toBe(false);
    expect(holderMatches(holder, "Lindsey Graham")).toBe(false);
    // Still a possible match, so the holder is never read as absent from that ballot.
    expect(familyMatches(holder, "Lindsey Graham")).toBe(true);
  });

  it("never matches a known namesake, not even on the family name", () => {
    const harbison = { familyName: "Harbison", givenName: "Ed", ...knownNamesOf("ocd-person/4cf7c975-678b-4e21-9877-6d22d7b37916") };
    expect(holderMatches(harbison, "Edward D Harbison")).toBe(false);
    expect(holderMatches(harbison, "Edward D Harbison (I)")).toBe(false);
    expect(familyMatches(harbison, "Edward D Harbison")).toBe(false);
    expect(holderMatches(harbison, "Ed Harbison")).toBe(true);
    expect(knownNamesOf("ocd-person/unknown")).toEqual({});
    expect(Object.values(KNOWN_NAMESAKES).flat().every((entry) => entry.source.startsWith("https://") && entry.note !== "")).toBe(true);
  });

  it("matches a sourced given name the roster does not carry", () => {
    const corvese = { familyName: "Corvese", givenName: "Doc" };
    expect(holderMatches(corvese, "Arthur J. Corvese")).toBe(false);
    expect(holderMatches({ ...corvese, ...knownNamesOf("ocd-person/6cb1ca03-2ea8-4ee8-9ecb-faa37f4c5966") }, "Arthur J. Corvese")).toBe(true);
    expect(Object.values(KNOWN_GIVEN_NAMES).every((entry) => entry.source.startsWith("https://") && entry.note !== "")).toBe(true);
  });

  it("matches a family name written with and without its spaces", () => {
    // Illinois House 5, New York Assembly 3.
    expect(holderMatches({ familyName: "Du Buclet", givenName: "Kimberly" }, "Kimberly Neely DuBuclet")).toBe(true);
    expect(holderMatches({ familyName: "DeStefano", givenName: "Joe" }, "Joseph P. De Stefano")).toBe(true);
    expect(familyMatches({ familyName: "DeStefano", givenName: "Joe" }, "Mary De Stefano")).toBe(true);
    expect(holderMatches({ familyName: "DeStefano", givenName: "Joe" }, "Mary De Stefano")).toBe(false);
    // The words must be whole: a name that only runs across part of two words is another name, and so is one that
    // needs an initial to complete it.
    expect(familyMatches({ familyName: "Destefan", givenName: "Joe" }, "Joe De Stefano")).toBe(false);
    expect(familyMatches({ familyName: "Vann", givenName: "Joe" }, "Joe Van N. Stone")).toBe(false);
  });

  it("matches the sourced ballot names of holders the roster names differently", () => {
    const known = (id: string, familyName: string, givenName: string) => ({ familyName, givenName, ...knownNamesOf(`ocd-person/${id}`) });
    // Texas House 87, Massachusetts House 10th Suffolk (the primary file misspells the name).
    const dunmoyer = known("5c40c2b0-07c1-4c73-b15b-14d0ef6df40e", "Dunmoyer", "Caroline"), macgregor = known("9f0c5984-accf-45a3-8922-07aa7ade0030", "MacGregor", "Billy");
    expect(holderMatches(dunmoyer, "CAROLINE FAIRLY")).toBe(true);
    expect(familyMatches(dunmoyer, "CAROLINE FAIRLY")).toBe(true);
    expect(holderMatches(dunmoyer, "CAROLINE FAIRLY SMITH")).toBe(false);
    expect(holderMatches({ familyName: "Dunmoyer", givenName: "Caroline" }, "CAROLINE FAIRLY")).toBe(false);
    expect(holderMatches(macgregor, "William MaGgregor")).toBe(true);
    expect(holderMatches(macgregor, "William MacGregor")).toBe(true);
    // Pennsylvania House 50, 190, 49, 127 and 96.
    expect(holderMatches(known("9b9857aa-5fad-4678-a4f9-7e40bc642f64", "Cook", "Bud"), "Donald Cook")).toBe(true);
    expect(holderMatches(known("c3ad9b17-c8f5-450e-9aaa-f002e1414bd5", "Green", "Roni"), "Gwendolyn Green")).toBe(true);
    expect(holderMatches(known("fefff26b-b89a-4400-b633-99e5aa09523b", "Smith-Wade-El", "Izzy"), "Ismail Smith-Wade-El")).toBe(true);
    expect(holderMatches({ familyName: "Guzman", givenName: "Manny" }, "Manuel Guzman Jr")).toBe(true);
    expect(holderMatches({ familyName: "Rivera", givenName: "Nikki" }, "Stephanie Nichole Rivera")).toBe(true);
    expect(Object.values(KNOWN_BALLOT_NAMES).flat().every((entry) => entry.source.startsWith("https://") && entry.note !== "")).toBe(true);
  });

  it("reads a member who goes by a middle name from the Congress roster", () => {
    // CA-46, AR-02, FL-17, FL-18 and NY-01, as the roster records them and as their 2026 ballots print them.
    expect(holderMatches(congressHolderName({ first: "J.", middle: "Luis", last: "Correa" }), "Lou Correa")).toBe(true);
    expect(holderMatches(congressHolderName({ first: "J.", middle: "French", last: "Hill" }), "French Hill")).toBe(true);
    expect(holderMatches(congressHolderName({ first: "W.", middle: "Gregory", last: "Steube" }), "Greg Steube")).toBe(true);
    expect(holderMatches(congressHolderName({ first: "C.", middle: "Scott", last: "Franklin" }), "Scott Franklin")).toBe(true);
    expect(holderMatches(congressHolderName({ first: "Nicolas", middle: "Joseph", last: "LaLota" }), "Nicholas J. Lalota")).toBe(true);
    // A middle name stands in only for a first name kept as a bare initial.
    expect(congressHolderName({ first: "Michael", middle: "Garland", last: "Johnson" })).toEqual({ familyName: "Johnson", givenName: "Michael" });
    expect(holderMatches(congressHolderName({ first: "Michael", middle: "Garland", last: "Johnson" }), "Garland Johnson")).toBe(false);
    expect(congressHolderName({ first: "Charles", nickname: "Chuck", last: "Schumer" })).toEqual({ familyName: "Schumer", givenName: "Charles", nickname: "Chuck" });
  });

  it("tells a family-name match apart from no match at all", () => {
    expect(familyMatches({ familyName: "Campbell", givenName: "Joe" }, "Joseph M. Campbell")).toBe(true);
    expect(familyMatches({ familyName: "Cohen", givenName: "Steve" }, "Justin J. Pearson")).toBe(false);
    expect(familyMatches({ familyName: "", givenName: "Steve" }, "Steve Cohen")).toBe(false);
  });

  it("accepts a holder with no given name on the family name alone", () => {
    expect(holderMatches({ familyName: "Mrvan", givenName: "" }, "Frank J. Mrvan")).toBe(true);
  });

  it("refuses an ambiguous family name", () => {
    const candidates = [{ name: "Ann Jones" }, { name: "Robert Jones" }];
    expect(uniqueHolderMatch({ familyName: "Jones", givenName: "" }, candidates)).toBeNull();
    expect(uniqueHolderMatch({ familyName: "Jones", givenName: "Ann" }, candidates)?.name).toBe("Ann Jones");
    expect(uniqueHolderMatch({ familyName: "Smith", givenName: "Ann" }, candidates)).toBeNull();
  });
});
