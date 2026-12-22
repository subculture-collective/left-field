import { describe, expect, it } from "vitest";

import { buildGovernorScoreV01Projection, readGovernorScoreV01Projection, sittingGovernor, type GovernorSuccession } from "./governor-score-v01";
import { parseExecutiveYaml } from "./openstates-executive";

describe("governor score v0.1", () => {
  it("reads the Open States executive YAML subset and skips nested detail", () => {
    const person = parseExecutiveYaml(["id: ocd-person/abc", "name: Jane Doe", "given_name: Jane", "family_name: Doe", "party:", "- name: Democratic-Farmer-Labor", "roles:", "- start_date: '2023-01-02'", "  end_date: '2027-01-04'", "  type: governor", "  jurisdiction: ocd-jurisdiction/country:us/state:mn/government", "offices:", "- classification: capitol", "  address: 1 Capitol", "ids:", "  twitter: jane", "sources:", "- url: https://example.org"].join("\n"), "test");
    expect(person).toMatchObject({ id: "ocd-person/abc", name: "Jane Doe", parties: ["Democratic-Farmer-Labor"] });
    expect(person.roles).toEqual([{ type: "governor", startDate: "2023-01-02", endDate: "2027-01-04", jurisdiction: "ocd-jurisdiction/country:us/state:mn/government" }]);
  });

  it("closes over fifty governors with the 2026 cycle and reads back through the lock", () => {
    const value = buildGovernorScoreV01Projection();
    // 36 governorships were on the 2026 ballot; a seat leaves this count when its new term starts.
    expect(value.summary.seats).toBe(50);
    expect(value.summary.upIn2026).toBeLessThanOrEqual(36);
    expect(value.summary.democraticCaucus + value.summary.republicanCaucus).toBe(50);
    // Minnesota's Democrats run as the Democratic-Farmer-Labor Party and caucus with the national one.
    const minnesota = value.rows.find((row) => row.stateCode === "MN")!;
    expect(["Democratic-Farmer-Labor", "Republican"]).toContain(minnesota.incumbentParty);
    expect(minnesota.caucus).toBe(minnesota.incumbentParty === "Republican" ? "Republican" : "Democratic");
    expect(value.rows.every((row) => row.drivers.every((driver) => driver.key !== "cash_vulnerability" || driver.score === null))).toBe(true);
    expect(readGovernorScoreV01Projection().packageSha256).toBe(value.packageSha256);
  });

  it("names a governor when Open States lags an inauguration", () => {
    const person = (name: string, startDate: string, endDate: string) => parseExecutiveYaml([`id: ocd-person/${name}`, `name: ${name}`, "party:", "- name: Republican", "roles:", `- start_date: '${startDate}'`, `  end_date: '${endDate}'`, "  type: governor", "  jurisdiction: ocd-jurisdiction/country:us/state:ak/government"].join("\n"), name);
    const old = person("old", "2022-12-05", "2026-12-07"), incoming = person("incoming", "2026-12-07", "2030-12-02");
    const declared: GovernorSuccession[] = [{ stateCode: "AK", name: "Declared", party: "Democratic", openStatesId: "ocd-person/declared", startDate: "2026-12-07", endDate: "2030-12-02", sourceId: "canvass" }];
    const on = (people: Parameters<typeof sittingGovernor>[0], date: string, successions: GovernorSuccession[] = []) => { const { person: holder, holderBasis } = sittingGovernor(people, "AK", date, successions); return [holder.name, holderBasis]; };
    expect(on([old], "2026-12-07", declared)).toEqual(["old", undefined]);
    expect(on([old], "2026-12-11", declared)).toEqual(["Declared", "certified_general_successor"]);
    expect(on([old], "2026-12-11")).toEqual(["old", "term_ended_successor_not_listed"]);
    expect(on([old, incoming], "2026-12-07")).toEqual(["incoming", undefined]);
    expect(on([old, incoming], "2026-12-11", declared)).toEqual(["incoming", undefined]);
    expect(() => on([old], "2027-02-01")).toThrow("GOVERNOR_NOT_UNIQUE:AK:0");
  });
});
