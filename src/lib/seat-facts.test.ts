import { describe, expect, it } from "vitest";

import { housePriorityBriefs } from "./house-priority-index";
import { getDefaultPriorityRepository } from "./priority-index-store";
import { holderPartyName, parseMinimumInputs } from "./priority-index-view";

const briefs = () => getDefaultPriorityRepository().getBriefs();

describe("one fact per seat on every page", () => {
  it("states no dollar figure in a House district summary, so the finance block is the only one", () => {
    expect(housePriorityBriefs().filter((row) => row.districtSummary.includes("$")).map((row) => row.districtLabel)).toEqual([]);
    const il08 = housePriorityBriefs().find((row) => row.districtLabel === "IL-08")!;
    expect(il08.districtSummary).toContain("IL-08 recorded a D+6.9 presidential margin in 2024.");
    expect(il08.scoreDrivers.some((driver) => driver.explanation.includes("release aggregate") && driver.explanation.includes("replacing"))).toBe(false);
  });

  it("states one cash amount in each House cash explanation", () => {
    const doubled = housePriorityBriefs().filter((row) => row.scoreDrivers.some((driver) => driver.key === "cash_vulnerability" && /replacing the \$/.test(driver.explanation)));
    expect(doubled).toEqual([]);
  });

  it("labels the two independent senators with the party they caucus with", () => {
    const independents = briefs().filter((row) => row.chamber === "senate" && row.independent);
    expect(independents.map((row) => [row.stateCode, holderPartyName(row)]).sort()).toEqual([
      ["ME", "Independent (caucuses with Democrats)"],
      ["VT", "Independent (caucuses with Democrats)"],
    ]);
    const vt = independents.find((row) => row.stateCode === "VT")!;
    expect(vt.seatCycleId).toBe("seat_senate_vt_1_current");
    // Grouping and colour still follow the caucus.
    expect(vt.incumbentParty).toBe("Democratic");
  });

  it("only applies Evidence filter values the control offers", () => {
    expect(["any", "2", "3", "1", "4", "9"].map(parseMinimumInputs)).toEqual([1, 2, 3, 2, 2, 2]);
  });
});
