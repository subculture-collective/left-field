import { describe, expect, it } from "vitest";

import {
  BASE_STEPS, candidateCounts, defaultCandidates, defaultsFor, FIELD_RULES, PLAN_FIELDS, planFor, planGrid, planNumber, parseOverrides, planWarnings, STARTING, targetShare, TURNOUT_STEPS, VOTERS_PER_HOUSEHOLD,
  type PlanSeat, type PlanValues, type TargetShare,
} from "./campaign-math";

// Powers of two in the rates keep every division exact, so the numbers below are the ones worked out by hand.
const values: PlanValues = { turnout: 10_000, share: 50, base: 20, field: 60, convert: 25, vote: 50, doors: 16, doorAnswer: 25, calls: 32, callAnswer: 12.5, byDoor: 50, weeks: 10, shift: 2, households: 5_000, pieces: 4, pieceCost: 0.5, staff: 2, staffCost: 5_000, months: 5, other: 10_000, gift: 50 };

const seat = (patch: Partial<PlanSeat> = {}): PlanSeat => ({ id: "seat_test", label: "Test seat", office: "U.S. House", holder: "Holder", party: "Democratic", nextElection: 2028, race: "primary", turnout: { primary: [], general: [] }, generalBase: null, runoffShare: null, advance: 1, shared: [], ...patch });
const targets: readonly TargetShare[] = [{ advance: 1, candidates: 3, contests: 40, share: 38.4, medianLast: 52 }, { advance: 2, candidates: 4, contests: 12, share: 31.2, medianLast: 27 }];

describe("planFor", () => {
  it("works a whole plan out from the votes to win down to the donations", () => {
    expect(planFor(values)).toEqual({
      votesToWin: 5_001, baseVotes: 2_000, votesToFind: 3_001, fieldVotes: 1_801, supportersToFind: 3_602, conversations: 14_408, doorConversations: 7_204, callConversations: 7_204, doorsToKnock: 28_816, callsToMake: 57_632,
      hours: 3_602, shifts: 1_801, shiftsPerWeek: 181, mailCost: 10_000, staffCost: 50_000, total: 70_000, raisePerWeek: 7_000, donations: 1_400,
    });
  });

  it("needs one vote more than the share of the votes expected", () => {
    expect(planFor({ ...values, turnout: 10_000, share: 50 }).votesToWin).toBe(5_001);
    expect(planFor({ ...values, turnout: 10_001, share: 50 }).votesToWin).toBe(5_001);
    expect(planFor({ ...values, turnout: 1_999, share: 33.4 }).votesToWin).toBe(668);
  });

  it("finds no votes, and nothing negative, when the starting votes already reach the share", () => {
    for (const base of [51, 55, 100]) {
      const plan = planFor({ ...values, base });
      expect(plan.votesToFind).toBe(0);
      for (const [name, value] of Object.entries(plan)) if (name !== "baseVotes" && name !== "votesToWin") expect(value, name).toBeGreaterThanOrEqual(0);
      expect(plan).toMatchObject({ fieldVotes: 0, conversations: 0, doorsToKnock: 0, callsToMake: 0, hours: 0, shifts: 0, shiftsPerWeek: 0 });
    }
  });

  it("still needs the one vote past half when the starting votes only equal the share", () => {
    expect(planFor({ ...values, base: 50 })).toMatchObject({ baseVotes: 5_000, votesToWin: 5_001, votesToFind: 1 });
  });

  it("charges for mail and organizers even when no votes are left to find", () => {
    expect(planFor({ ...values, base: 60 })).toMatchObject({ mailCost: 10_000, staffCost: 50_000, total: 70_000 });
  });
});

describe("planWarnings", () => {
  const warn = (patch: Partial<PlanValues>): string[] => { const next = { ...values, ...patch }; return planWarnings(next, planFor(next)); };

  it("warns when the plan needs more conversations than there are voters", () => {
    expect(warn({})).toEqual([expect.stringMatching(/^This needs more conversations than there are expected voters\./)]);
  });

  it("warns, less sharply, when it needs a conversation with more than half the voters", () => {
    // 9,608 conversations for 10,000 voters.
    expect(warn({ field: 40 })).toEqual([expect.stringMatching(/^This needs a conversation with more than half of the expected voters\./)]);
  });

  it("warns when the starting votes alone reach the share, and says nothing about conversations then", () => {
    expect(warn({ base: 51 })).toEqual([expect.stringMatching(/^You start with enough votes to win\./)]);
    // Exactly half of the votes is one short of winning.
    expect(warn({ base: 50 })).toEqual([]);
    expect(warn({ base: 80, share: 50 })).toHaveLength(1);
  });

  it("is quiet about a plan that can be carried out", () => {
    expect(warn({ field: 10 })).toEqual([]);
  });
});

describe("planGrid", () => {
  it("is three turnouts by three starting supports, with the middle cell the plan itself", () => {
    const grid = planGrid(values);
    expect(grid).toHaveLength(3);
    expect(grid.map((row) => row.turnout)).toEqual(TURNOUT_STEPS.map((step) => 10_000 * (1 + step / 100)));
    for (const row of grid) expect(row.cells.map((cell) => cell.base)).toEqual(BASE_STEPS.map((step) => 20 + step));
    expect(grid[1]!.cells[1]!.plan).toEqual(planFor(values));
  });

  it("moves each cell by its own turnout and base", () => {
    const grid = planGrid(values);
    expect(grid[0]!.cells[0]!.plan).toEqual(planFor({ ...values, turnout: 7_500, base: 10 }));
    expect(grid[2]!.cells[2]!.plan).toEqual(planFor({ ...values, turnout: 12_500, base: 30 }));
    expect(grid[0]!.cells[0]!.plan.votesToFind).toBeGreaterThan(grid[0]!.cells[2]!.plan.votesToFind);
  });

  it("keeps the starting support between 0 and 100 and turnout above 0", () => {
    expect(planGrid({ ...values, base: 5 })[1]!.cells.map((cell) => cell.base)).toEqual([0, 5, 15]);
    expect(planGrid({ ...values, base: 95 })[1]!.cells.map((cell) => cell.base)).toEqual([85, 95, 100]);
    expect(planGrid({ ...values, turnout: 1 })[0]!.turnout).toBe(1);
  });
});

describe("typed values", () => {
  it("reads commas, dollar signs, percent signs and spaces", () => {
    expect(planNumber("turnout", "1,250,000")).toBe(1_250_000);
    expect(planNumber("other", " $25,000 ")).toBe(25_000);
    expect(planNumber("share", "52.5%")).toBe(52.5);
    expect(planNumber("pieceCost", "$0.85")).toBe(0.85);
  });

  it("gives nothing for text that is not a number", () => {
    for (const text of ["", "   ", "abc", "12abc", "$", "Infinity", "1.2.3"]) expect(planNumber("turnout", text), JSON.stringify(text)).toBeUndefined();
  });

  it("clamps to the field's own limits", () => {
    expect(planNumber("weeks", "500")).toBe(FIELD_RULES.weeks.max);
    expect(planNumber("weeks", "0")).toBe(FIELD_RULES.weeks.min);
    expect(planNumber("gift", "-5")).toBe(1);
    expect(planNumber("byDoor", "-5")).toBe(0);
    expect(planNumber("share", "0")).toBe(0.1);
    expect(planNumber("share", "250%")).toBe(100);
    expect(planNumber("turnout", "99,000,000")).toBe(40_000_000);
  });

  it("collects the usable values from an address and ignores the rest", () => {
    expect(parseOverrides({ turnout: "1,200", share: "55%", other: "$9,000", weeks: "500", gift: "x", doors: ["20", "30"], seat: "seat_house_ny_14_current", vote: undefined, calls: "" })).toEqual({ turnout: 1_200, share: 55, other: 9_000, weeks: 104 });
    expect(parseOverrides({})).toEqual({});
  });

  it("only ever reads a field the plan has", () => {
    expect(Object.keys(parseOverrides(Object.fromEntries([...PLAN_FIELDS, "unknown"].map((name) => [name, "5"]))))).toEqual(expect.arrayContaining([...PLAN_FIELDS].filter((field) => FIELD_RULES[field].min <= 5)));
    expect(parseOverrides({ unknown: "5", __proto__: "5" } as never)).toEqual({});
  });
});

describe("candidates", () => {
  it("offers two to six candidates when one nominee goes on", () => {
    expect(candidateCounts(null)).toEqual([2, 3, 4, 5, 6]);
    expect(candidateCounts(seat())).toEqual([2, 3, 4, 5, 6]);
    expect(defaultCandidates(null)).toBe(2);
  });

  it("starts above the number who go on when the primary sends two", () => {
    expect(candidateCounts(seat({ advance: 2 }))).toEqual([3, 4, 5, 6]);
    expect(defaultCandidates(seat({ advance: 2 }))).toBe(3);
  });
});

describe("targetShare", () => {
  it("is half plus one in a general election", () => {
    expect(targetShare("general", 5, targets, seat())).toMatchObject({ value: 50, label: "Half, plus one vote" });
  });

  it("is half plus one for a primary against one opponent", () => {
    expect(targetShare("primary", 2, targets, null)).toMatchObject({ value: 50, label: "Half, plus one vote" });
  });

  it("reads the retained share for the number of candidates", () => {
    const evidence = targetShare("primary", 3, targets, null);
    expect(evidence).toMatchObject({ value: 38.4, label: "38.4%" });
    expect(evidence.source).toContain("nine of ten Democratic primaries with 3 candidates in 2026");
    expect(evidence.source).toContain("(40 primaries)");
    expect(evidence.source).toContain("The median winner took 52%.");
  });

  it("reads the row for an all-party primary that sends two on", () => {
    const evidence = targetShare("primary", 4, targets, seat({ advance: 2 }));
    expect(evidence.value).toBe(31.2);
    expect(evidence.source).toContain("The median candidate in place 2 took 27%.");
  });

  it("falls back to the share nobody else can beat when no results are retained", () => {
    const one = targetShare("primary", 4, targets, null), two = targetShare("primary", 5, targets, seat({ advance: 2 }));
    expect(one.value).toBe(50);
    expect(one.source).toContain("top spot");
    expect(one.source).toContain("Left Field has no results");
    expect(two.value).toBe(33.4);
    expect(two.source).toContain("top 2");
  });

  it("says six or more for the largest field", () => {
    const six: TargetShare[] = [{ advance: 1, candidates: 6, contests: 9, share: 29.9, medianLast: 40 }];
    expect(targetShare("primary", 6, six, null).source).toContain("with six or more candidates");
  });

  it("holds to half in a state that runs off when nobody passes half", () => {
    expect(targetShare("primary", 3, targets, seat({ runoffShare: 50 }))).toMatchObject({ value: 50, source: "This state holds a runoff when nobody passes half." });
  });

  it("raises the share to a state's runoff line when that is higher than the retained one", () => {
    expect(targetShare("primary", 3, targets, seat({ runoffShare: 40 }))).toMatchObject({ value: 40, label: "40%", source: "Below this share the state can hold a runoff." });
    expect(targetShare("primary", 3, targets, seat({ runoffShare: 35 })).value).toBe(38.4);
  });
});

describe("defaultsFor", () => {
  it("starts from the seat's own count, share and mail list", () => {
    const retained = seat({ turnout: { primary: [{ value: 16_000, label: "Last primary", source: "" }], general: [] } }), defaults = defaultsFor("primary", 2, targets, retained);
    expect(defaults).toMatchObject({ ...STARTING.primary, turnout: 16_000, share: 50, households: 10_000 });
  });

  it("starts a general election from the seat's own party votes", () => {
    const retained = seat({ turnout: { primary: [], general: [{ value: 320_000, label: "Last general", source: "" }] }, generalBase: { value: 38.5, label: "Harris", source: "" } });
    expect(defaultsFor("general", 2, targets, retained)).toMatchObject({ turnout: 320_000, share: 50, base: 38.5, households: 200_000, ...{ convert: STARTING.general.convert } });
  });

  it("keeps the race's own base when the seat has none", () => {
    expect(defaultsFor("general", 2, targets, seat()).base).toBe(STARTING.general.base);
    expect(defaultsFor("primary", 2, targets, seat({ generalBase: { value: 38.5, label: "Harris", source: "" } })).base).toBe(STARTING.primary.base);
  });

  it("uses a typed turnout before any retained count", () => {
    const retained = seat({ turnout: { primary: [{ value: 16_000, label: "Last primary", source: "" }], general: [] } });
    expect(defaultsFor("primary", 2, targets, retained, 4_000)).toMatchObject({ turnout: 4_000, households: Math.round(4_000 / VOTERS_PER_HOUSEHOLD) });
  });

  it("fills in 20,000 voters when there is neither a seat nor a count", () => {
    expect(defaultsFor("primary", 3, targets, null)).toMatchObject({ turnout: 20_000, share: 38.4, households: 12_500 });
  });
});
