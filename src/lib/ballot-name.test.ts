import { describe, expect, it } from "vitest";

import { ballotName } from "./ballot-name";

describe("ballotName", () => {
  it.each([
    ["JANE O'NEIL-MCCAY III", "Jane O'Neil-McCay III"], ["R. J. DOE JR.", "R. J. Doe Jr."], ["MCKINNEY, DONAVAN", "Donavan McKinney"], ["HAROLD V. DUTTON, JR", "Harold V. Dutton, Jr"], ["Darrell C. Odom Sr.", "Darrell C. Odom Sr."],
    ["Barrett, Tom", "Tom Barrett"], ["Cook, Sr., Paul John", "Paul John Cook Sr."], ["RICHARDS, Herbert (Tim)", "Herbert (Tim) Richards"], ["McCormick, CJ", "CJ McCormick"], ["Hall, Carolyn", "Carolyn Hall"],
    ["Sierra Mcneil", "Sierra McNeil"], ["Mckayla Smith", "Mckayla Smith"], ["Mckayla Mcdonald Jr.", "Mckayla McDonald Jr."], ["Phara Souffrant Forrest", "Phara Souffrant Forrest"], ["Mack \"Dutch\" Guest IV", "Mack \"Dutch\" Guest IV"], ["Ce-Ce Gerlach", "Ce-Ce Gerlach"],
  ])("%s", (printed, readable) => { expect(ballotName(printed)).toBe(readable); });
});
