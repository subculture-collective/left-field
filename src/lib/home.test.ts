import { describe, expect, it } from "vitest";

import { closingNext, homeFindings } from "./home";

describe("closingNext", () => {
  const now = new Date("2026-12-23T18:00:00Z"), next = closingNext(now, 6);

  it("puts special, city and state deadlines in one list, the soonest first", () => {
    expect(next).toHaveLength(6);
    expect(next[0]).toMatchObject({ name: "Texas House 93", date: "2026-12-30", days: 7, href: "/special-elections#tx-lower-93" });
    expect(next.map(({ date }) => date)).toEqual([...next.map(({ date }) => date)].sort());
    expect(new Set(next.map(({ href }) => href.split(/[?#]/)[0]))).toEqual(new Set(["/special-elections", "/cities", "/calendar"]));
  });
  it("keeps one state's races on one day together", () => {
    expect(next.find(({ name }) => name.startsWith("Louisiana"))).toMatchObject({ name: "Louisiana, 6 seats", what: "Special elections", date: "2027-01-07" });
  });
  it("drops a day once it has passed", () => {
    expect(closingNext(new Date("2026-12-31T18:00:00Z"), 6).map(({ name }) => name)).not.toContain("Texas House 93");
    expect(closingNext(new Date("2026-12-31T18:00:00Z"), 100).every(({ days }) => days >= 0)).toBe(true);
  });
});

describe("homeFindings", () => {
  it("gives one full sentence and a page for each number", () => {
    const findings = homeFindings();
    expect(findings.map(({ href }) => href.split(/[?#]/)[0])).toEqual(["/challengers", "/endorsements", "/outside-money", "/member-money", "/find", "/congress", "/open-seats", "/new-members", "/issues"]);
    for (const { figure, says } of findings) {
      expect(figure).toMatch(/\d/);
      expect(says).toMatch(/\.$/);
      expect(`${figure} ${says}`).not.toMatch(/undefined|null|NaN|\$0 million/);
    }
  });
});
