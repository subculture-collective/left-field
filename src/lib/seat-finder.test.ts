import { describe, expect, it } from "vitest";

import { ballotQuestion } from "@/rapid-acquisition/ballot-questions";

import { signedShare } from "./congress-record";
import {
  BALLOT_CHOICES, BILL_CHOICES, findSeats, GENERAL_CHOICES, ISSUE_CHOICES, MONEY_CHOICES, parseSeatQuery, PARTY_CHOICES, PEOPLE_CHOICES, PRESIDENT_CHOICES, PRIMARY_CHOICES, SCORED_CHOICES, SEAT_PRESETS, seatQuerySearch, seatsCsv, SHARE_STEPS, SIGNED_CHOICES, SORT_CHOICES, SUPPORT_STEPS, VOTES_CHOICES,
  type FoundSeat, type SeatQuery,
} from "./seat-finder";
import { seatFacts, type SeatAnswer, type SeatContest, type SeatFacts, type SeatGeneral, type SeatPeople } from "./seat-facts";

const NONE: SeatQuery = { q: "", state: "", area: "", chamber: "", party: "", next: "", primary: "", general: "", president: "", issue: "", support: null, people: "", share: null, bill: "", signed: "", ballot: "", money: "", votes: "", scored: "", sort: "rank" };
const query = (patch: Partial<SeatQuery>): SeatQuery => ({ ...NONE, ...patch });
const params = (search: string): Record<string, string> => Object.fromEntries(new URLSearchParams(search));

const contest = (patch: Partial<SeatContest> = {}): SeatContest => ({ kind: "party_primary", year: 2026, date: "2026-06-23", contested: true, share: 55, lead: 1_000, holderVotes: 5_500, totalVotes: 10_000, won: true, places: 1, holderReason: null, ...patch });
const general = (patch: Partial<SeatGeneral> = {}): SeatGeneral => ({ ...contest({ kind: "general", date: "2024-11-05", year: 2024, share: 60 }), democraticMargin: 20, democrats: 1, republicans: 1, democraticVotes: 60_000, note: null, winner: null, page: null, ...patch });
const people = (patch: Partial<SeatPeople> = {}): SeatPeople => ({ adultCitizens: 500_000, renters: 40, rentBurdened: 50, under30: 20, college: 40, poverty: 12, transit: 5, black: 10, hispanic: 20, asian: 5, white: 60, medianIncome: 70_000, ...patch });
const seat = (id: string, patch: Partial<SeatFacts> = {}): SeatFacts => ({
  id, label: id, stateCode: "NY", chamber: "house", holder: `Holder of ${id}`, party: "Democratic", nextElection: 2028, score: null, rank: null, unscoredReason: "Not scored.", general: null, generalReason: "No general.", primary: null, primaryReason: "No primary.",
  president: null, presidentReason: "No figure.", people: null, peopleReason: "No people.", ...patch,
});
const president = (margin: number): SeatFacts["president"] => ({ margin, quality: "published", harrisVotes: null, trumpVotes: null });
const answer = (id: string, share: number): SeatAnswer => ({ question: ballotQuestion(id), share, statewideShare: 50, votes: 1_000, quality: "measured" });
const ids = (found: readonly FoundSeat[]): string[] => found.map((row) => row.seat.id);

describe("parseSeatQuery", () => {
  it("starts from every control off", () => {
    expect(parseSeatQuery({})).toEqual(NONE);
  });

  it("keeps every value a control offers", () => {
    expect(parseSeatQuery({ q: "ocasio", state: "NY", chamber: "state_house", party: "D", next: "2028", primary: "under50", general: "within5", president: "harris30", issue: "MO-2024-a", support: "55", people: "renters", share: "30", bill: "medicare-for-all", signed: "no", ballot: "open", money: "small5", votes: "third", scored: "yes", sort: "issue" })).toEqual(
      { q: "ocasio", state: "NY", area: "", chamber: "state_house", party: "D", next: "2028", primary: "under50", general: "within5", president: "harris30", issue: "MO-2024-a", support: 55, people: "renters", share: 30, bill: "medicare-for-all", signed: "no", ballot: "open", money: "small5", votes: "third", scored: "yes", sort: "issue" });
    for (const key of Object.keys(PARTY_CHOICES)) expect(parseSeatQuery({ party: key }).party).toBe(key);
    for (const key of Object.keys(PRIMARY_CHOICES)) expect(parseSeatQuery({ primary: key }).primary).toBe(key);
    for (const key of Object.keys(GENERAL_CHOICES)) expect(parseSeatQuery({ general: key }).general).toBe(key);
    for (const key of Object.keys(PRESIDENT_CHOICES)) expect(parseSeatQuery({ president: key }).president).toBe(key);
    for (const key of Object.keys(SCORED_CHOICES)) expect(parseSeatQuery({ scored: key }).scored).toBe(key);
    for (const key of Object.keys(BALLOT_CHOICES)) expect(parseSeatQuery({ ballot: key }).ballot).toBe(key);
    for (const key of Object.keys(MONEY_CHOICES)) expect(parseSeatQuery({ money: key }).money).toBe(key);
    for (const key of Object.keys(VOTES_CHOICES)) expect(parseSeatQuery({ votes: key }).votes).toBe(key);
    for (const key of Object.keys(ISSUE_CHOICES)) expect(parseSeatQuery({ issue: key }).issue).toBe(key);
    for (const key of Object.keys(PEOPLE_CHOICES)) expect(parseSeatQuery({ people: key }).people).toBe(key);
    for (const key of Object.keys(BILL_CHOICES)) expect(parseSeatQuery({ bill: key }).bill).toBe(key);
    for (const key of Object.keys(SIGNED_CHOICES)) expect(parseSeatQuery({ bill: "medicare-for-all", signed: key }).signed).toBe(key);
  });

  it("takes a single question as well as a topic for the issue", () => {
    expect(parseSeatQuery({ issue: "abortion" }).issue).toBe("abortion");
    expect(parseSeatQuery({ issue: "MO-2024-a" }).issue).toBe("MO-2024-a");
    expect(parseSeatQuery({ issue: "mo-2024-a" }).issue).toBe("");
  });

  it("drops a value no control offers, so an old link shows more seats and never fails", () => {
    expect(parseSeatQuery({ state: "ny", chamber: "mayor", party: "Z", next: "3028", primary: "never", general: "x", president: "y", issue: "nonsense", people: "height", scored: "maybe", sort: "bogus" })).toEqual(NONE);
    expect(parseSeatQuery({ state: "NYC", next: "20x8" })).toMatchObject({ state: "", next: "" });
    expect(parseSeatQuery({ state: "N" }).state).toBe("");
  });

  it("does not take a name from the object's own prototype", () => {
    expect(parseSeatQuery({ party: "constructor", primary: "toString", issue: "__proto__", sort: "hasOwnProperty", chamber: "valueOf" })).toEqual(NONE);
  });

  it("takes a support or share only on one of its steps, and only with the choice it belongs to", () => {
    for (const step of SUPPORT_STEPS) expect(parseSeatQuery({ issue: "abortion", support: String(step) }).support).toBe(step);
    for (const step of SHARE_STEPS) expect(parseSeatQuery({ people: "renters", share: String(step) }).share).toBe(step);
    expect(parseSeatQuery({ issue: "abortion", support: "57" }).support).toBeNull();
    expect(parseSeatQuery({ people: "renters", share: "55" }).share).toBeNull();
    expect(parseSeatQuery({ support: "55" }).support).toBeNull();
    expect(parseSeatQuery({ share: "30" }).share).toBeNull();
    expect(parseSeatQuery({ issue: "nonsense", support: "55" }).support).toBeNull();
  });

  it("sorts by an issue or a group only when one is chosen", () => {
    expect(parseSeatQuery({ sort: "issue" }).sort).toBe("rank");
    expect(parseSeatQuery({ sort: "people" }).sort).toBe("rank");
    expect(parseSeatQuery({ sort: "people", people: "college" }).sort).toBe("people");
    expect(parseSeatQuery({ sort: "name" }).sort).toBe("name");
    for (const key of Object.keys(SORT_CHOICES).filter((name) => !["area", "issue", "people"].includes(name))) expect(parseSeatQuery({ sort: key }).sort).toBe(key);
  });

  it("trims the search text, cuts it at 80 characters and ignores a repeated parameter", () => {
    expect(parseSeatQuery({ q: "  ocasio  " }).q).toBe("ocasio");
    expect(parseSeatQuery({ q: "x".repeat(200) }).q).toHaveLength(80);
    expect(parseSeatQuery({ state: ["NY", "CA"], q: ["a", "b"] })).toEqual(NONE);
  });
});

describe("seatQuerySearch", () => {
  const full = query({ q: "ohio", state: "OH", chamber: "state_house", party: "D", next: "2028", primary: "under50", general: "within5", president: "harris30", issue: "MO-2024-a", support: 55, people: "renters", share: 30, bill: "medicare-for-all", signed: "no", scored: "yes", sort: "issue" });

  it("is empty when every choice is at its default", () => {
    expect(seatQuerySearch({})).toBe("");
    expect(seatQuerySearch(NONE)).toBe("");
    expect(seatQuerySearch({ sort: "rank", q: "", support: null })).toBe("");
  });

  it("writes only what was chosen", () => {
    expect(seatQuerySearch({ state: "NY", party: "D" })).toBe("?state=NY&party=D");
    expect(seatQuerySearch({ sort: "name" })).toBe("?sort=name");
  });

  it("writes the page after the second", () => {
    expect(seatQuerySearch({ state: "NY" }, 1)).toBe("?state=NY");
    expect(seatQuerySearch({ state: "NY" }, 3)).toBe("?state=NY&page=3");
    expect(seatQuerySearch({}, 2)).toBe("?page=2");
  });

  it("round-trips through the address", () => {
    expect(parseSeatQuery(params(seatQuerySearch(full)))).toEqual(full);
    expect(seatQuerySearch(parseSeatQuery(params(seatQuerySearch(full))))).toBe(seatQuerySearch(full));
    expect(parseSeatQuery(params(seatQuerySearch({ q: "O'Neil & Sons, 50%" })))).toMatchObject({ q: "O'Neil & Sons, 50%" });
  });

  it("keeps the chosen places, and sorts by them only when there are some", () => {
    expect(parseSeatQuery({ area: "C36047,C36081,C00000", sort: "area" })).toEqual(query({ area: "C36047,C36081", sort: "area" }));
    expect(parseSeatQuery({ area: "nowhere", sort: "area" })).toEqual(NONE);
    expect(parseSeatQuery(params(seatQuerySearch({ area: "C36047,H3614", party: "D" })))).toEqual(query({ area: "C36047,H3614", party: "D" }));
  });

  it("round-trips every choice of every control", () => {
    for (const [field, choices] of [["party", PARTY_CHOICES], ["primary", PRIMARY_CHOICES], ["general", GENERAL_CHOICES], ["president", PRESIDENT_CHOICES], ["scored", SCORED_CHOICES]] as const)
      for (const key of Object.keys(choices)) expect(parseSeatQuery(params(seatQuerySearch({ [field]: key })))[field], `${field}=${key}`).toBe(key);
  });
});

describe("findSeats", () => {
  const everyone = [
    seat("NY-14", { holder: "Alexandria Ocasio-Cortez", rank: 2, score: 80, unscoredReason: null, president: president(40), primary: contest({ share: 52, totalVotes: 35_000 }), general: general({ democraticMargin: 30 }), people: people({ renters: 60, college: 50 }) }),
    seat("TX-01", { stateCode: "TX", holder: "Pat Redd", party: "Republican", rank: 1, score: 90, unscoredReason: null, president: president(-30), primary: contest({ contested: false, share: null, totalVotes: null }), general: general({ democrats: 0, democraticMargin: null, democraticVotes: null }), people: people({ renters: 30, college: 30 }) }),
    seat("OH-5", { stateCode: "OH", chamber: "state_house", holder: "Dana Green", rank: 4, president: president(8), primary: contest({ share: 58, won: true, totalVotes: 4_000 }), general: general({ democraticMargin: 3 }), people: people({ renters: 45, college: null }) }),
    seat("IL-7", { stateCode: "IL", chamber: "state_senate", holder: "Lee Stone", party: "Republican", nextElection: 2030, president: president(12), primary: contest({ share: 45, won: false, totalVotes: 12_000 }), general: general({ republicans: 0, democraticMargin: null }), people: people({ renters: 55 }) }),
    seat("NE-3", { stateCode: "NE", chamber: "state_house", holder: "Sam Open", party: "Other", nextElection: null, rank: 3, score: 50, unscoredReason: null }),
  ];
  const find = (patch: Partial<SeatQuery>, answers: (seat: SeatFacts) => readonly SeatAnswer[] = () => []) => ids(findSeats(everyone, query(patch), answers));

  it("returns every seat for an empty query", () => {
    expect(find({}).sort()).toEqual(["IL-7", "NE-3", "NY-14", "OH-5", "TX-01"]);
  });

  it("searches the seat's label and holder, ignoring case", () => {
    expect(find({ q: "ocasio" })).toEqual(["NY-14"]);
    expect(find({ q: "TX-" })).toEqual(["TX-01"]);
    // Words can come in any order.
    expect(find({ q: "oh-5 dana" })).toEqual(["OH-5"]);
    expect(find({ q: "GREEN" })).toEqual(["OH-5"]);
    expect(find({ q: "dana oh-5" })).toEqual(["OH-5"]);
    expect(find({ q: "nobody" })).toEqual([]);
  });

  it("filters by state, office, next election and party", () => {
    expect(find({ state: "OH" })).toEqual(["OH-5"]);
    expect(find({ chamber: "state_house" }).sort()).toEqual(["NE-3", "OH-5"]);
    expect(find({ next: "2030" })).toEqual(["IL-7"]);
    expect(find({ next: "2028" }).sort()).toEqual(["NY-14", "OH-5", "TX-01"]);
    expect(find({ party: "D" }).sort()).toEqual(["NY-14", "OH-5"]);
    expect(find({ party: "R" }).sort()).toEqual(["IL-7", "TX-01"]);
    expect(find({ party: "O" })).toEqual(["NE-3"]);
  });

  it("filters by how the holder's primary went", () => {
    expect(find({ primary: "under55" })).toEqual(["NY-14"]);
    expect(find({ primary: "under60" }).sort()).toEqual(["NY-14", "OH-5"]);
    expect(find({ primary: "under50" })).toEqual([]);
    // A holder who lost with 45% did not win under 50%.
    expect(find({ primary: "lost" })).toEqual(["IL-7"]);
    expect(find({ primary: "contested" }).sort()).toEqual(["IL-7", "NY-14", "OH-5"]);
    expect(find({ primary: "unopposed" })).toEqual(["TX-01"]);
    expect(find({ primary: "none" })).toEqual(["NE-3"]);
  });

  it("counts a share as a two-way result only in a contested party primary with one place", () => {
    const rows = [
      seat("A", { primary: contest({ kind: "all_party_primary", share: 40, places: 2 }) }), seat("B", { primary: contest({ contested: false, share: 40 }) }), seat("C", { primary: contest({ share: 40, places: 2 }) }), seat("D", { primary: contest({ share: 40 }) }),
    ];
    expect(ids(findSeats(rows, query({ primary: "under50" }), () => []))).toEqual(["D"]);
  });

  it("filters by the last general election", () => {
    expect(find({ general: "no_democrat" })).toEqual(["TX-01"]);
    expect(find({ general: "no_republican" })).toEqual(["IL-7"]);
    expect(find({ general: "within5" })).toEqual(["OH-5"]);
    expect(find({ general: "within10" })).toEqual(["OH-5"]);
    expect(find({ general: "none" })).toEqual(["NE-3"]);
  });

  it("needs a margin between the parties to call an election close", () => {
    const rows = [seat("A", { general: general({ democraticMargin: null, democrats: 0 }) }), seat("C", { general: general({ democraticMargin: 1 }) }), seat("D", { general: general({ democraticMargin: -6 }) })];
    expect(ids(findSeats(rows, query({ general: "within5" }), () => []))).toEqual(["C"]);
    expect(ids(findSeats(rows, query({ general: "within10" }), () => [])).sort()).toEqual(["C", "D"]);
    // No real seat carries a margin from a race only one party entered.
    expect(seatFacts().filter((row) => row.general && row.general.democraticMargin !== null && !(row.general.democrats! > 0 && row.general.republicans! > 0)).map((row) => row.label)).toEqual([]);
  });

  it("finds holders who won a primary by few votes, and not one who led it and lost the runoff", () => {
    const primary = (patch: Partial<SeatContest>) => ({ primary: contest(patch) });
    const rows = [seat("Won by 35", primary({ lead: 35 })), seat("Won by 1,500", primary({ lead: 1_500 })), seat("Lost the runoff", primary({ lead: 3, won: false })), seat("Behind", primary({ lead: -40, won: false })), seat("Two places", primary({ lead: 20, places: 2 })), seat("Top two", primary({ lead: 20, kind: "all_party_primary" })), seat("None")];
    expect(ids(findSeats(rows, query({ primary: "by500" }), () => []))).toEqual(["Won by 35"]);
    expect(ids(findSeats(rows, query({ primary: "by2000", sort: "primary_lead" }), () => []))).toEqual(["Won by 35", "Won by 1,500"]);
    expect(ids(findSeats(rows, query({ sort: "primary_lead" }), () => [])).slice(0, 2)).toEqual(["Won by 35", "Won by 1,500"]);
  });

  it("finds a state's seats by its name, from the start of the name", () => {
    const rows = [seat("KS-01", { stateCode: "KS" }), seat("AR-01", { stateCode: "AR" }), seat("NY-14"), seat("NM-01", { stateCode: "NM" }), seat("OH-01", { stateCode: "OH", holder: "Kansas Smith" })];
    const search = (q: string) => ids(findSeats(rows, query({ q }), () => [])).sort();
    expect(search("kansas")).toEqual(["KS-01", "OH-01"]);
    expect(search("New")).toEqual(["NM-01", "NY-14"]);
  });

  it("orders by the coming election and puts a year already held last", () => {
    const rows = [seat("2030", { nextElection: 2030 }), seat("2020", { nextElection: 2020 }), seat("2028")];
    expect(ids(findSeats(rows, query({ sort: "next" }), () => []))).toEqual(["2028", "2030", "2020"]);
  });

  it("filters by the 2024 presidential vote", () => {
    expect(find({ president: "harris" }).sort()).toEqual(["IL-7", "NY-14", "OH-5"]);
    expect(find({ president: "harris10" }).sort()).toEqual(["IL-7", "NY-14"]);
    expect(find({ president: "harris30" })).toEqual(["NY-14"]);
    expect(find({ president: "trump" })).toEqual(["TX-01"]);
    expect(find({ president: "within5" })).toEqual([]);
    expect(find({ president: "none" })).toEqual(["NE-3"]);
  });

  it("finds a seat carried by the other party", () => {
    // IL-7 is Republican-held and Harris carried it by 12; a Democrat in a Trump district would count too.
    expect(find({ president: "crossed" })).toEqual(["IL-7"]);
    const rows = [seat("D-in-Trump", { president: president(-5) }), seat("R-in-Trump", { party: "Republican", president: president(-5) }), seat("Other", { party: "Other", president: president(-5) })];
    expect(ids(findSeats(rows, query({ president: "crossed" }), () => []))).toEqual(["D-in-Trump"]);
  });

  it("filters by whether the seat is scored", () => {
    expect(find({ scored: "yes" }).sort()).toEqual(["NE-3", "NY-14", "TX-01"]);
    expect(find({ scored: "no" }).sort()).toEqual(["IL-7", "OH-5"]);
  });

  it("filters by the share of a group, and leaves out a seat with no figure for it", () => {
    expect(find({ people: "renters", share: 50 }).sort()).toEqual(["IL-7", "NY-14"]);
    expect(find({ people: "renters", share: 5 }).sort()).toEqual(["IL-7", "NY-14", "OH-5", "TX-01"]);
    expect(find({ people: "college", share: 5 }).sort()).toEqual(["IL-7", "NY-14", "TX-01"]);
    expect(find({ people: "renters" }).sort()).toEqual(["IL-7", "NY-14", "OH-5", "TX-01"]);
  });

  it("combines filters", () => {
    expect(find({ party: "D", president: "harris", primary: "contested" }).sort()).toEqual(["NY-14", "OH-5"]);
    expect(find({ party: "D", state: "OH", president: "trump" })).toEqual([]);
  });

  describe("on an issue", () => {
    const abortionRight = answer("MO-2024-3", 60), moWages = answer("MO-2024-a", 40), azRight = answer("AZ-2024-139", 66);
    const rows = [seat("X"), seat("Y"), seat("Z"), seat("W")];
    const answers = (row: SeatFacts): readonly SeatAnswer[] => ({ X: [abortionRight, moWages], Y: [answer("MO-2024-3", 52), azRight], Z: [moWages], W: [] } as Record<string, readonly SeatAnswer[]>)[row.id] ?? [];
    const found = (patch: Partial<SeatQuery>): FoundSeat[] => findSeats(rows, query(patch), answers);

    it("keeps the seats that answered a question on the topic, with their strongest answer", () => {
      const byTopic = found({ issue: "abortion" });
      expect(ids(byTopic).sort()).toEqual(["X", "Y"]);
      expect(byTopic.find((row) => row.seat.id === "X")!.answer).toBe(abortionRight);
      expect(byTopic.find((row) => row.seat.id === "Y")!.answer).toBe(azRight);
    });

    it("keeps the seats that answered one question, whatever else is on its topic", () => {
      const byQuestion = found({ issue: "MO-2024-a" });
      expect(ids(byQuestion).sort()).toEqual(["X", "Z"]);
      expect(byQuestion.map((row) => row.answer!.question.id)).toEqual(["MO-2024-a", "MO-2024-a"]);
      expect(ids(found({ issue: "wages" })).sort()).toEqual(["X", "Z"]);
      expect(found({ issue: "MO-2024-a" }).every((row) => row.answer!.question.topic === "wages")).toBe(true);
    });

    it("does not take a topic for a question or a question for another one", () => {
      expect(ids(found({ issue: "MO-2024-3" })).sort()).toEqual(["X", "Y"]);
      expect(found({ issue: "MO-2024-3" }).find((row) => row.seat.id === "Y")!.answer!.share).toBe(52);
      expect(found({ issue: "AZ-2024-139" }).map((row) => row.seat.id)).toEqual(["Y"]);
    });

    it("keeps only seats at or above the support chosen", () => {
      expect(ids(found({ issue: "abortion", support: 60 })).sort()).toEqual(["X", "Y"]);
      expect(ids(found({ issue: "abortion", support: 65 }))).toEqual(["Y"]);
      expect(ids(found({ issue: "MO-2024-a", support: 50 }))).toEqual([]);
      expect(ids(found({ issue: "MO-2024-a", support: 40 })).sort()).toEqual(["X", "Z"]);
    });

    it("shows no answer when no issue is chosen", () => {
      expect(found({}).every((row) => row.answer === null)).toBe(true);
    });

    it("sorts by the strongest support first", () => {
      expect(ids(found({ issue: "abortion", sort: "issue" }))).toEqual(["Y", "X"]);
    });
  });

  describe("sorted", () => {
    it("puts the best priority rank first and the seats with none last", () => {
      expect(find({ sort: "rank" })).toEqual(["TX-01", "NY-14", "NE-3", "OH-5", "IL-7"]);
    });

    it("puts the lowest primary share first and the seats with no two-way share last", () => {
      expect(find({ sort: "primary_share" }).slice(0, 3)).toEqual(["IL-7", "NY-14", "OH-5"]);
      expect(find({ sort: "primary_share" }).slice(3).sort()).toEqual(["NE-3", "TX-01"]);
    });

    it("puts the fewest primary votes first", () => {
      expect(find({ sort: "primary_votes" }).slice(0, 3)).toEqual(["OH-5", "IL-7", "NY-14"]);
    });

    it("puts the closest general election first by the size of the margin, not its sign", () => {
      const rows = [seat("far", { general: general({ democraticMargin: -40 }) }), seat("close", { general: general({ democraticMargin: -2 }) }), seat("mid", { general: general({ democraticMargin: 15 }) }), seat("none")];
      expect(ids(findSeats(rows, query({ sort: "general_close" }), () => []))).toEqual(["close", "mid", "far", "none"]);
    });

    it("puts Harris's largest lead first and the seats with no figure last", () => {
      expect(find({ sort: "harris" })).toEqual(["NY-14", "IL-7", "OH-5", "TX-01", "NE-3"]);
    });

    it("puts the closest presidential result first", () => {
      expect(find({ sort: "president_close" })).toEqual(["OH-5", "IL-7", "TX-01", "NY-14", "NE-3"]);
    });

    it("puts the largest share of a group first and the seats with no figure last", () => {
      expect(find({ people: "college", sort: "people", share: 5 })).toEqual(["NY-14", "IL-7", "TX-01"]);
      expect(find({ people: "renters", sort: "people" })).toEqual(["NY-14", "IL-7", "OH-5", "TX-01"]);
    });

    it("keeps a seat with no value last, whichever way the list runs, and puts those in name order", () => {
      expect(find({ sort: "general_close" })).toEqual(["OH-5", "NY-14", "IL-7", "NE-3", "TX-01"]);
      expect(find({ sort: "primary_votes" })).toEqual(["OH-5", "IL-7", "NY-14", "NE-3", "TX-01"]);
    });

    it("sorts by name with the numbers in order, and breaks a tie by name", () => {
      const rows = ["NY-10", "NY-2", "NY-1", "CA-12"].map((label) => seat(label, { rank: 1 }));
      expect(ids(findSeats(rows, query({ sort: "name" }), () => []))).toEqual(["CA-12", "NY-1", "NY-2", "NY-10"]);
      expect(ids(findSeats(rows, query({ sort: "rank" }), () => []))).toEqual(["CA-12", "NY-1", "NY-2", "NY-10"]);
    });
  });
});

describe("seats with voters in a place", () => {
  const found = findSeats(seatFacts(), query({ area: "C36047", party: "D", chamber: "state_senate", sort: "area" }));

  it("keeps only districts that reach it, most people first", () => {
    expect(found.length).toBeGreaterThan(5);
    expect(found.every(({ seat: { label }, area }) => label.startsWith("NY Senate") && area !== null)).toBe(true);
    expect(found.map(({ area }) => area!.people)).toEqual(found.map(({ area }) => area!.people).sort((left, right) => right - left));
  });

  it("writes both shares to the file", () => {
    const [header, first] = seatsCsv(found.slice(0, 1), { version: "v9.9", publishedAt: "2026-12-23" }).split("\r\n").map((line) => line.split(","));
    const cell = (name: string): number => Number(first![header!.indexOf(name)]);
    expect(cell("percent_of_area_in_district")).toBeCloseTo(found[0]!.area!.ofRegion, 0);
    expect(cell("percent_of_district_in_area")).toBeCloseTo(found[0]!.area!.ofDistrict, 0);
  });
});

describe("seatsCsv", () => {
  const RELEASE = { version: "v9.9", publishedAt: "2026-12-23" };
  /** A minimal reader of the file the page writes, to check that every row has as many cells as the header. */
  function read(text: string): string[][] {
    const rows: string[][] = [[]];
    let cell = "", quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const character = text[index]!;
      if (quoted) { if (character === '"' && text[index + 1] === '"') { cell += '"'; index += 1; } else if (character === '"') quoted = false; else cell += character; }
      else if (character === '"') quoted = true;
      else if (character === ",") { rows.at(-1)!.push(cell); cell = ""; }
      else if (character === "\r") continue;
      else if (character === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
      else cell += character;
    }
    if (cell || rows.at(-1)!.length) rows.at(-1)!.push(cell);
    return rows.filter((row) => row.length > 0);
  }
  const row = (patch: Partial<SeatFacts>, answerFor: SeatAnswer | null = null): FoundSeat => ({ seat: seat("NY-14", { label: "NY-14", ...patch }), answer: answerFor, area: null, bill: null });
  const cells = (found: FoundSeat): Record<string, string> => { const [header, values] = read(seatsCsv([found], RELEASE)); return Object.fromEntries(header!.map((name, index) => [name, values![index]!])); };

  it("is a header and a row for each seat, with CRLF line ends", () => {
    const file = seatsCsv([row({}), row({ id: "TX-01" })], RELEASE);
    expect(file.endsWith("\r\n")).toBe(true);
    expect(file.split("\r\n")).toHaveLength(4);
    expect(file.startsWith("seat_id,seat,state,office,holder,holder_party,next_election,")).toBe(true);
    expect(seatsCsv([], RELEASE)).toBe(`${seatsCsv([], RELEASE).split("\r\n")[0]}\r\n`);
  });

  it("has a cell under every column in every row", () => {
    const rows = read(seatsCsv([row({ holder: 'Q, "the" Third' }), row({ primary: contest(), general: general(), president: president(10), people: people() }, answer("MO-2024-3", 60))], RELEASE));
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((cellsOfRow) => cellsOfRow.length)).size).toBe(1);
    expect(new Set(rows[0]).size).toBe(rows[0]!.length);
  });

  it("names a group column after its key", () => {
    const [header] = read(seatsCsv([], RELEASE));
    expect(header).toEqual(expect.arrayContaining(["percent_renters", "percent_rent_burdened", "percent_under_30", "percent_college", "percent_white"]));
  });

  it("writes a missing value as an empty cell and says why it is missing", () => {
    const empty = cells(row({ primaryReason: "No 2026 primary is retained.", presidentReason: "Redrawn after 2024." }));
    expect(empty).toMatchObject({ seat_id: "NY-14", primary_date: "", primary_holder_share: "", primary_missing_because: "No 2026 primary is retained.", president_2024_harris_margin: "", president_2024_missing_because: "Redrawn after 2024.", priority_score: "", percent_renters: "" });
  });

  it("writes numbers as they are and a seat's facts under their columns", () => {
    const full = cells(row({ score: 71.4, rank: 3, president: president(-12.5), primary: contest({ share: 51.2, won: false }), general: general({ democrats: 2, won: true }), people: people({ renters: 41.5 }) }, answer("MO-2024-3", 60)));
    expect(full).toMatchObject({ priority_score: "71.4", priority_rank: "3", president_2024_harris_margin: "-12.5", president_2024_basis: "published", primary_holder_share: "51.2", primary_holder_won: "no", primary_contested: "yes", general_democrats: "2", general_holder_won: "yes", percent_renters: "41.5", office: "U.S. House", issue_question: "Amendment 3 (2024)", issue_share: "60", issue_statewide_share: "50" });
  });

  it("quotes text that has a comma, a quote or a line break", () => {
    const text = seatsCsv([row({ holder: 'Q, "the" Third\nof Ohio' })], RELEASE);
    expect(text).toContain('"Q, ""the"" Third\nof Ohio"');
    expect(cells(row({ holder: 'Q, "the" Third\nof Ohio' })).holder).toBe('Q, "the" Third\nof Ohio');
  });

  it("keeps a spreadsheet from running text that starts like a formula", () => {
    for (const text of ["=SUM(A1)", "+1", "-1+1", "@cmd", "\tx", "\rx"]) {
      expect(cells(row({ holder: text })).holder, JSON.stringify(text)).toBe(`'${text}`);
    }
    expect(seatsCsv([row({ holder: "=HYPERLINK(\"http://x\",\"y\")" })], RELEASE)).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(cells(row({ holder: "Ocasio-Cortez" })).holder).toBe("Ocasio-Cortez");
    expect(cells(row({ holder: "A=B" })).holder).toBe("A=B");
  });

  it("names the release its scores come from in every row", () => {
    expect(cells(row({}))).toMatchObject({ priority_model: "v9.9", priority_published: "2026-12-23" });
  });

  it("does not change a negative number into text", () => {
    expect(seatsCsv([row({ president: president(-12.5) })], RELEASE)).toContain(",-12.5,");
  });
});

describe("SEAT_PRESETS", () => {
  it("has a title and a reason for each", () => {
    expect(SEAT_PRESETS.length).toBeGreaterThan(0);
    for (const preset of SEAT_PRESETS) { expect(preset.title.length).toBeGreaterThan(5); expect(preset.why.length).toBeGreaterThan(5); }
    expect(new Set(SEAT_PRESETS.map((preset) => preset.title)).size).toBe(SEAT_PRESETS.length);
  });

  it("parses back to itself through the address", () => {
    for (const preset of SEAT_PRESETS) {
      const search = seatQuerySearch(preset.query), parsed = parseSeatQuery(params(search));
      expect(parsed, preset.title).toEqual({ ...NONE, ...preset.query });
      expect(seatQuerySearch(parsed), preset.title).toBe(search);
    }
  });

  it("finds at least one real seat", () => {
    const seats = seatFacts();
    for (const preset of SEAT_PRESETS) expect(findSeats(seats, parseSeatQuery(params(seatQuerySearch(preset.query)))).length, preset.title).toBeGreaterThan(0);
  });
});

describe("the filters for who is on the ballot and who pays the member", () => {
  const found = (patch: Partial<SeatQuery>) => findSeats(seatFacts(), query(patch)).map((row) => row.seat);

  it("keeps an open seat apart from one a special election fills", () => {
    const open = new Set(found({ ballot: "open" }).map(({ id }) => id)), special = found({ ballot: "special" });
    expect(open.size).toBeGreaterThan(100);
    expect(special.length).toBeGreaterThan(0);
    expect(special.filter(({ id }) => open.has(id))).toEqual([]);
  });

  it("matches only members of Congress by their money, and no one twice across opposite choices", () => {
    for (const key of Object.keys(MONEY_CHOICES)) expect(found({ money: key }).every(({ chamber }) => chamber === "house" || chamber === "senate"), key).toBe(true);
    const some = new Set(found({ money: "aipac" }).map(({ id }) => id));
    expect(found({ money: "no_aipac" }).filter(({ id }) => some.has(id))).toEqual([]);
    expect(found({ money: "aipac_million" }).every(({ id }) => some.has(id))).toBe(true);
  });

  it("matches only Democrats in Congress by how they voted where the party split", () => {
    for (const key of Object.keys(VOTES_CHOICES)) {
      const seats = found({ votes: key });
      expect(seats.length, key).toBeGreaterThan(0);
      expect(seats.every(({ chamber, party }) => (chamber === "house" || chamber === "senate") && party !== "Republican"), key).toBe(true);
    }
    const third = new Set(found({ votes: "third" }).map(({ id }) => id));
    expect(found({ votes: "half" }).every(({ id }) => third.has(id))).toBe(true);
    expect(found({ votes: "never" }).filter(({ id }) => third.has(id))).toEqual([]);
  });
});

describe("the bill filter", () => {
  it("keeps a bill it knows, and a signature only with a bill", () => {
    expect(parseSeatQuery(params("bill=medicare-for-all&signed=no"))).toMatchObject({ bill: "medicare-for-all", signed: "no" });
    expect(parseSeatQuery(params("bill=nothing&signed=no"))).toMatchObject({ bill: "", signed: "" });
    expect(parseSeatQuery(params("signed=yes"))).toMatchObject({ bill: "", signed: "" });
  });

  it("splits the members a bill was open to into those who signed and those who did not", () => {
    const seats = seatFacts(), list = (signed: SeatQuery["signed"]) => findSeats(seats, query({ bill: "medicare-for-all", signed }));
    const all = list(""), yes = list("yes"), no = list("no");
    expect(all.length).toBe(yes.length + no.length);
    expect(all.length).toBeGreaterThan(500);
    expect(new Set(all.map(({ seat: { chamber } }) => chamber))).toEqual(new Set(["house", "senate"]));
    expect(yes.every(({ bill }) => bill?.signed === "yes" && /^\d{4}-\d\d-\d\d$/.test(bill.since!))).toBe(true);
    expect(no.every(({ bill }) => bill?.signed === "no" && bill.since === null)).toBe(true);
  });

  it("puts the members who signed the least first, and offices without a record last", () => {
    const rows = findSeats(seatFacts(), query({ state: "NY", sort: "signed" })), marks = rows.map(({ seat: row }) => signedShare(row)), known = marks.filter((mark): mark is number => mark !== null);
    expect(marks.slice(0, known.length)).toEqual([...known].sort((left, right) => left - right));
    expect(marks.slice(known.length).every((mark) => mark === null)).toBe(true);
  });
});
