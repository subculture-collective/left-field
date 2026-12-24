import { describe, expect, it } from "vitest";
import type { PublicPriorityBrief } from "./house-priority-index";
import { lacksPrimaryEvidence, measuredInputs, paginate, parseMinimumInputs, priorityStandings, serviceSentence } from "./priority-index-view";
import { senatePriorityBriefs } from "./senate-priority-index";

const brief = (seatCycleId: string, score: number, drivers: readonly (number | null)[] = [score]): PublicPriorityBrief => ({
  seatCycleId,
  provisionalTargetScore: score,
  scoreDrivers: drivers.map((value, index) => ({ key: `driver_${index}`, label: `Driver ${index}`, score: value, coverage: value === null ? 0 : 1, inferred: false, explanation: "" })),
}) as unknown as PublicPriorityBrief;

describe("priority index view", () => {
  it("counts only inputs that carry a value, including a measured zero", () => {
    expect(measuredInputs(brief("a", 50, [100, 0, null, null]))).toBe(2);
  });

  it("marks state-legislative and Democratic-held House seats whose primary feasibility has no value", () => {
    const seat = (chamber: string, feasibility: number | null, key = "primary_feasibility", qualifyingRoute = "deep_blue") => ({
      chamber, qualifyingRoute, scoreDrivers: [{ key: "blue_baseline", score: 100 }, { key, score: feasibility }],
    }) as unknown as PublicPriorityBrief;
    expect(lacksPrimaryEvidence(seat("state_house", null))).toBe(true);
    expect(lacksPrimaryEvidence(seat("state_senate", null))).toBe(true);
    expect(lacksPrimaryEvidence(seat("state_house", 0))).toBe(false);
    expect(lacksPrimaryEvidence(seat("house", null))).toBe(true);
    expect(lacksPrimaryEvidence(seat("house", null, "primary_feasibility", "republican_fringe_general"))).toBe(false);
    expect(lacksPrimaryEvidence(seat("senate", null))).toBe(false);
    expect(lacksPrimaryEvidence(seat("state_house", null, "local_context"))).toBe(false);
  });

  it("gives tied scores the rank of the first tied seat", () => {
    const standings = priorityStandings([brief("a", 86), brief("b", 86), brief("c", 86.04), brief("d", 85.4), brief("e", 0)]);
    expect(standings.get("a")).toEqual({ rank: 1, tiedWith: 3 });
    expect(standings.get("c")).toEqual({ rank: 1, tiedWith: 3 });
    expect(standings.get("d")).toEqual({ rank: 4, tiedWith: 1 });
    expect(standings.get("e")).toEqual({ rank: 5, tiedWith: 1 });
  });

  it("falls back to the default evidence threshold for unknown values", () => {
    expect(parseMinimumInputs("any")).toBe(1);
    expect(parseMinimumInputs("3")).toBe(3);
    expect(parseMinimumInputs("")).toBe(2);
    expect(parseMinimumInputs("all")).toBe(2);
  });

  it("clamps the requested page and reports the visible range", () => {
    const rows = Array.from({ length: 120 }, (_, index) => index);
    expect(paginate(rows, "")).toMatchObject({ page: 1, pageCount: 3, first: 1, last: 50 });
    expect(paginate(rows, "3")).toMatchObject({ page: 3, first: 101, last: 120 });
    expect(paginate(rows, "99").page).toBe(3);
    expect(paginate([], "2")).toMatchObject({ page: 1, pageCount: 1, first: 0, last: 0 });
  });
});

describe("how long a member of Congress has served", () => {
  const term = (start: string, end: string, district: number | string = 7, stateCode = "NY") => ({ start, end, district, stateCode, currentAtCutoff: false });
  const row = (over: object) => ({ chamber: "house" as const, officialHouseName: "Pat Doe", birthYear: 1970, serviceHistory: [term("2021-01-03", "2023-01-03"), term("2023-01-03", "2025-01-03"), term("2025-01-03", "2027-01-03")], ...over });
  it("counts from the start of the unbroken run", () => {
    expect(serviceSentence(row({}))).toBe("Pat Doe, born in 1970, has been in the U.S. House since January 3, 2021.");
    expect(serviceSentence(row({ serviceHistory: [term("2025-01-03", "2027-01-03"), term("2011-01-03", "2013-01-03")] }))).toBe("Pat Doe, born in 1970, has been in the U.S. House since January 3, 2025. They also served from 2011 to 2013.");
  });
  it("names each district once, in order", () => {
    expect(serviceSentence(row({ serviceHistory: [term("2019-01-03", "2021-01-03", 17), term("2021-01-03", "2023-01-03", 17), term("2023-01-03", "2025-01-03", 8), term("2025-01-03", "2027-01-03", 12)] }))).toContain("Elected from NY-17, then NY-08 and now NY-12.");
    expect(serviceSentence(row({ serviceHistory: [term("2023-01-03", "2025-01-03", 0, "MT"), term("2025-01-03", "2027-01-03", 1, "MT")] }))).toContain("Elected from MT-AL and now MT-01.");
  });
  it("counts a senator from the first term and not the present one", () => {
    const said = (label: string) => serviceSentence(senatePriorityBriefs().find(({ districtLabel }) => districtLabel === label)!);
    expect(said("IA-S3")).toBe("Chuck Grassley, born in 1933, has been in the U.S. Senate since January 5, 1981.");
    expect(said("OH-S3")).toBe("Sherrod Brown, born in 1952, has been in the U.S. Senate since December 15, 2026. They also served from 2007 to 2025.");
  });
  it("leaves a senator's class and a state office alone", () => {
    expect(serviceSentence(row({ chamber: "senate", serviceHistory: [term("2019-01-03", "2025-01-03", "Class 1"), term("2025-01-03", "2031-01-03", "Class 1")] }))).toBe("Pat Doe, born in 1970, has been in the U.S. Senate since January 3, 2019.");
    expect(serviceSentence(row({ chamber: "state_house" }))).toBeNull();
    expect(serviceSentence(row({ serviceHistory: [] }))).toBeNull();
  });
});
