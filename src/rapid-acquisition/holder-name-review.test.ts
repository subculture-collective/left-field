import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { knownNamesOf, type HolderName } from "./holder-name-match";
import { buildHolderNameReview, closenessOf, editDistance, formatHolderNameNote, HOLDER_NAME_REVIEW_PATH, holderNameReviewJson, reviewBallot } from "./holder-name-review";

const ballot = (names: readonly string[], winners: readonly string[] = names.slice(0, 1)) => ({ contestId: "ga:primary", electionDate: "2026-05-19", candidates: names.map((name) => ({ name, party: "Democratic" })), winners });
const who = (holder: HolderName, personId = "p") => ({ personId, holderName: `${holder.givenName} ${holder.familyName}`, seat: "GA Senate 15", party: "Democratic", holder });

describe("holders the ballots could not match", () => {
  it("says nothing about a holder the ballot names once", () => {
    expect(reviewBallot(who({ familyName: "Harbison", givenName: "Ed" }), ballot(["Edward D Harbison", "Teddy Reese"]))).toBeNull();
  });

  it("lists a holder on no ballot with the closest names, and asks nobody to look when none is close", () => {
    const row = reviewBallot(who({ familyName: "Rhett", givenName: "Michael" }), ballot(["Teddy Reese", "Ana Ortiz", "Lee Whitfield"]));
    expect(row).toMatchObject({ reason: "on_no_ballot", contestId: "ga:primary" });
    expect(row?.closest).toHaveLength(2);
    expect(row).not.toHaveProperty("review");
  });

  it("asks somebody to look at a shared, respelled or married name", () => {
    expect(reviewBallot(who({ familyName: "AuCoin", givenName: "Mo" }), ballot(["Ana Ortiz", "Maureen AuCoin"]))?.review).toEqual({ name: "Maureen AuCoin", closeness: "same_family_name" });
    expect(reviewBallot(who({ familyName: "Connolly", givenName: "Marilyn" }), ballot(["Marilyn Connoly"]))?.review?.closeness).toBe("family_name_spelled_differently");
    expect(reviewBallot(who({ familyName: "Jones", givenName: "Rachel" }), ballot(["Rachel Keshel"]))?.review?.closeness).toBe("winner_shares_first_name");
    // Only the winner, only in the holder's party, and only on the first name itself.
    const holder = { familyName: "Jones", givenName: "Rachel" };
    expect(closenessOf(holder, "Democratic", { name: "Rachel Keshel", party: "Democratic" }, false)).toBeNull();
    expect(closenessOf(holder, "Democratic", { name: "Rachel Keshel", party: "Republican" }, true)).toBeNull();
    expect(closenessOf(holder, "Democratic", { name: "Ana Rachel Keshel", party: "Democratic" }, true)).toBeNull();
  });

  it("stops asking once a reviewed entry says who the name is, and asks again without it", () => {
    // Ed Harbison did not run in 2026; his son Edward did.
    const personId = "ocd-person/4cf7c975-678b-4e21-9877-6d22d7b37916", holder = { familyName: "Harbison", givenName: "Ted" };
    expect(reviewBallot(who({ ...holder, ...knownNamesOf(personId) }, personId), ballot(["Teddy Reese", "Edward D Harbison"]))).not.toHaveProperty("review");
    expect(reviewBallot(who({ familyName: "Harbison", givenName: "Al" }, personId), ballot(["Teddy Reese", "Edward D Harbison"]))?.review?.name).toBe("Edward D Harbison");
  });

  it("asks when two names on one ballot fit", () => {
    expect(reviewBallot(who({ familyName: "Sullivan", givenName: "Dan" }), ballot(["Dan Sullivan", "Dan S. Sullivan"]))).toMatchObject({ reason: "several_names", closest: ["Dan Sullivan", "Dan S. Sullivan"] });
  });

  it("counts edits between names", () => {
    expect([editDistance("connolly", "connoly"), editDistance("macgregor", "maggregor"), editDistance("", "ab")]).toEqual([1, 1, 2]);
  });

  it("names each open one in the review note", () => {
    const open = reviewBallot(who({ familyName: "AuCoin", givenName: "Mo" }), ballot(["Maureen AuCoin"]))!;
    expect(formatHolderNameNote([open]).join("\n")).toContain("- GA Senate 15: Mo AuCoin, or \"Maureen AuCoin\" on the ballot of 2026-05-19? (same family name; `p`)");
    expect(formatHolderNameNote([]).join("\n")).toContain("None is close enough");
  });

  it("has nobody left to look up, and the retained list is current", () => {
    const rows = buildHolderNameReview();
    // A name listed here needs a sourced entry in holder-names-reviewed.json; see docs/data/outcome-ledger.md.
    expect(rows.filter((row) => row.review).map((row) => `${row.seat}: ${row.holderName}, or "${row.review!.name}"? ${row.personId}`)).toEqual([]);
    expect(readFileSync(HOLDER_NAME_REVIEW_PATH, "utf8")).toBe(holderNameReviewJson(rows));
  }, 60_000);
});
