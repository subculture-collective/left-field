import { describe, expect, it } from "vitest";

import { CAST_WORDS, castOn, enoughVotes, KEY_VOTES, LEFT_MEMBERS, membersVotes, setsTheLeft, VOTE_TOPICS, voteFindings, votePeers, votePeersOf, votesForSeat, VOTES_THROUGH } from "./key-votes";
import { findVotes, parseVoteQuery, VOTE_SEATS, VOTE_SORTS, votesCsv, voteQuerySearch } from "./key-votes-view";
import { parseDelimited } from "./polling/csv";
import { seatFacts } from "./seat-facts";

const of = (label: string) => votesForSeat(seatFacts().find((seat) => seat.label === label)!)!;
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

describe("the votes Left Field follows", () => {
  it("lists each vote once, with a date, a subject and an official record", () => {
    expect(new Set(KEY_VOTES.map(({ id }) => id)).size).toBe(KEY_VOTES.length);
    for (const vote of KEY_VOTES) {
      expect(vote.topic in VOTE_TOPICS, vote.id).toBe(true);
      expect(vote.date <= VOTES_THROUGH, vote.id).toBe(true);
      expect(vote.url, vote.id).toMatch(vote.chamber === "house" ? /^https:\/\/clerk\.house\.gov\// : /^https:\/\/www\.senate\.gov\//);
      expect(vote.did, vote.id).toMatch(/^A yes vote /);
      expect(sum([...vote.counts.D, ...vote.counts.R, ...vote.counts.O]), vote.id).toBeLessThanOrEqual(vote.chamber === "house" ? 440 : 100);
    }
  });
  it("only keeps votes where some Democrats broke ranks, or a few Republicans did", () => {
    for (const { id, of: party, left, counts } of KEY_VOTES) {
      const [yes, no] = counts[party], withLeft = left === "y" ? yes : no;
      if (party === "D") expect(Math.min(yes, no) / (yes + no), id).toBeGreaterThan(0.02);
      else expect(withLeft / (yes + no), id).toBeLessThan(0.25);
    }
  });
  it("finds the members who define the left together on every vote", () => {
    for (const chamber of ["house", "senate"] as const) {
      const rows = membersVotes().filter(({ seat }) => seat.chamber === chamber && LEFT_MEMBERS[chamber].some((name) => name.split(" ").pop() === seat.holder.split(" ").pop() && name.slice(0, 3) === seat.holder.slice(0, 3)));
      expect(rows.length, chamber).toBe(LEFT_MEMBERS[chamber].length);
      expect(rows.map(({ against }) => against), chamber).toEqual(rows.map(() => 0));
    }
  });
});

describe("how a member voted", () => {
  it("covers every sitting member with a side, one row a seat", () => {
    const rows = membersVotes();
    expect(rows.length).toBeGreaterThan(500);
    expect(new Set(rows.map(({ seat }) => seat.id)).size).toBe(rows.length);
    for (const row of rows) {
      expect(row.counted, row.seat.label).toBe(row.list.filter(({ cast }) => cast === "y" || cast === "n").length);
      expect(row.against, row.seat.label).toBeLessThanOrEqual(row.counted);
      expect(row.crossed, row.seat.label).toBeLessThanOrEqual(row.partyVotes);
      expect(row.list.every(({ cast }) => cast in CAST_WORDS)).toBe(true);
    }
  });
  it("matches votes on the public record", () => {
    // Clerk roll calls: Ocasio-Cortez voted no on the Laken Riley Act and the GENIUS Act.
    expect(castOn(of("NY-14"), "h-laken")!.cast).toBe("n");
    expect(castOn(of("NY-14"), "h-crypto")!.cast).toBe("n");
    // Fetterman sponsored the Senate's Laken Riley Act and voted for it.
    expect(castOn(membersVotes().find(({ seat }) => seat.holder.includes("Fetterman"))!, "s-laken")!.cast).toBe("y");
  });
  it("counts Senate independents with the Democrats and gives a House independent no side", () => {
    expect(membersVotes().find(({ seat }) => seat.holder.includes("Sanders"))!.side).toBe("D");
    expect(seatFacts().filter(({ chamber, party }) => chamber === "house" && party === "Other").map(votesForSeat).every((row) => row === undefined)).toBe(true);
  });
  it("has nothing for a seat outside Congress", () => {
    expect(votesForSeat(seatFacts().find(({ chamber }) => chamber === "state_house")!)).toBeUndefined();
  });
  it("puts each member beside the middle one of the same party and chamber", () => {
    expect(votePeers().map(({ name }) => name)).toEqual(["House Democrats", "Senate Democrats", "House Republicans", "Senate Republicans"]);
    expect(votePeersOf(of("NY-14")).name).toBe("House Democrats");
    for (const { against, votes, members } of votePeers()) { expect(members).toBeGreaterThan(40); expect(against).toBeLessThanOrEqual(votes); }
  });
  it("says it in a sentence, and says nothing about someone with too few votes", () => {
    expect(voteFindings(of("NY-14"))).toEqual([expect.stringMatching(/^Alexandria Ocasio-Cortez is one of the seven House members whose votes are what Left Field calls the left’s side; the middle House Democrat went against it on \d+ of \d+\.$/)]);
    expect(voteFindings(of("WA-07")).join(" ")).toMatch(/took the left’s side on all|voted against the left’s side on/);
    expect(membersVotes().filter(({ seat }) => setsTheLeft(seat)).length).toBe(LEFT_MEMBERS.house.length + LEFT_MEMBERS.senate.length);
    expect(voteFindings(of("TX-28")).join(" ")).toMatch(/voted against the left’s side on \d+ of \d+ .* sided with most Republicans on \d+%/);
    expect(voteFindings(undefined)).toEqual([]);
    for (const row of membersVotes().filter((one) => !enoughVotes(one))) expect(voteFindings(row)).toEqual([]);
  });
});

describe("the list of members", () => {
  it("drops choices it does not know, and a side without a vote", () => {
    expect(parseVoteQuery({ party: "X", chamber: "moon", state: "ZZ", seats: "none", vote: "no-vote", side: "with", sort: "best" })).toEqual({ party: "D", chamber: "", state: "", seats: "", vote: "", side: "", sort: "" });
    expect(parseVoteQuery({ vote: "s-iran", side: "with", party: "D", chamber: "house" })).toMatchObject({ vote: "s-iran", side: "with", party: "R", chamber: "senate" });
  });
  it("reads its own addresses back", () => {
    for (const search of ["", "?party=R&chamber=senate", "?vote=h-israel-aid&side=against&seats=harris30", "?state=NY&sort=crossed"]) {
      const query = parseVoteQuery(Object.fromEntries(new URLSearchParams(search)));
      expect(parseVoteQuery(Object.fromEntries(new URLSearchParams(voteQuerySearch(query))))).toEqual(query);
    }
  });
  it("splits the members on one vote into those with the left, against it and neither", () => {
    const all = findVotes(parseVoteQuery({ vote: "h-israel-aid" })), sides = (["with", "against", "none"] as const).map((side) => findVotes(parseVoteQuery({ vote: "h-israel-aid", side })).length);
    expect(sum(sides)).toBe(all.length);
    expect(all.every(({ side, seat }) => side === "D" && seat.chamber === "house")).toBe(true);
  });
  it("puts the most against the left first, and offers seats of every kind", () => {
    const shares = findVotes(parseVoteQuery({})).filter(({ counted }) => counted > 0).map(({ against, counted }) => against / counted);
    expect(shares).toEqual([...shares].sort((left, right) => right - left));
    for (const seats of Object.keys(VOTE_SEATS)) expect(findVotes(parseVoteQuery({ seats })).length, seats).toBeGreaterThan(0);
    for (const sort of Object.keys(VOTE_SORTS)) expect(findVotes(parseVoteQuery({ sort })).length, sort).toBe(shares.length + findVotes(parseVoteQuery({})).filter(({ counted }) => counted === 0).length);
  });
  it("downloads one column for each vote of the party and chamber chosen", () => {
    const query = parseVoteQuery({ party: "R", chamber: "senate" }), [header, ...rows] = parseDelimited(votesCsv(findVotes(query), query));
    expect(header!.length - 10).toBe(KEY_VOTES.filter(({ of: party, chamber }) => party === "R" && chamber === "senate").length);
    expect(rows).toHaveLength(findVotes(query).length);
    expect(rows.every((row) => row.length === header!.length)).toBe(true);
  });
});
