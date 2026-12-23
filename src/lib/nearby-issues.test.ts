import { describe, expect, it } from "vitest";

import { NEARBY_GROUPS, nearbyIssues, type NearbyRows } from "./nearby-issues";
import { seatFactsFor, type SeatFacts } from "./seat-facts";

const base = seatFactsFor("seat_state_ny_lower_57_1")!;
const seat = (margin: number, patch: Partial<SeatFacts> = {}): SeatFacts => ({ ...base, stateCode: "WI", president: { ...base.president!, margin }, ...patch });
const alike = (margin: number, shares: readonly number[]) => shares.map((share) => ({ margin, share }));
const rows = (entries: Readonly<Record<string, ReturnType<typeof alike>>>): NearbyRows => new Map(Object.entries(entries));

describe("nearbyIssues", () => {
  const three = rows({ "AZ-2024-139": alike(2, [55, 60, 65, 70, 49]), "CO-2024-79": alike(-2, [52, 54, 56, 58, 60, 62]), "MO-2024-3": alike(0, [51, 52, 53, 54, 55]) });
  it("counts the districts with a majority and gives each state's middle district", () => {
    const [abortion] = nearbyIssues(seat(0), three, []);
    expect(abortion).toMatchObject({ id: "abortion", within: 5, districts: 16, won: 15 });
    expect(abortion!.states.map((state) => [state.question.stateCode, state.median])).toEqual([["AZ", 60], ["CO", 57], ["MO", 53]]);
  });
  it("widens once, then says nothing rather than compare unlike places", () => {
    expect(nearbyIssues(seat(8), three, [])[0]?.within).toBe(10);
    expect(nearbyIssues(seat(30), three, [])).toEqual([]);
  });
  it("needs three other states, so a seat's own state never counts", () => { expect(nearbyIssues(seat(0, { stateCode: "MO" }), three, [])).toEqual([]); });
  it("leaves out statewide offices and seats without a presidential figure", () => {
    expect(nearbyIssues(seat(0, { chamber: "governor" }), three, [])).toEqual([]);
    expect(nearbyIssues(seat(0, { president: null }), three, [])).toEqual([]);
  });
  it("skips a question the seat's own voters answered", () => {
    const missouri = seatFactsFor("seat_state_mo_lower_102_1")!;
    expect(nearbyIssues(missouri).map((issue) => issue.id)).not.toContain("abortion");
  });
  it("names only questions that are retained", () => { expect(NEARBY_GROUPS.flatMap((group) => group.questions)).toHaveLength(19); expect(() => nearbyIssues(base)).not.toThrow(); });
});
