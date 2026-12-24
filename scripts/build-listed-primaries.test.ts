import { describe, expect, it } from "vitest";

import file from "@/rapid-acquisition/listed-primaries.json";

import { boxes, listedWinners } from "./build-listed-primaries";

describe("a results table on Wikipedia", () => {
  it("reads names, counts, winners and write-ins", () => {
    const text = `{{Election box begin no change
|title=Coos 1 Democratic primary<br>2 to be nominated
}}
{{Election box winning candidate with party link no change
|party=Democratic Party (United States)
|candidate=[[Ann Able (politician)|Ann Able]] (incumbent)<ref name="a">{{cite web|title=x}}</ref>
|votes=1,414
|percentage=80%
}}
{{Election box candidate with party link no change|party=Democratic Party (US)|candidate='''Bo Baker''' (write-in)|votes=96|percentage=5%}}
{{Election box write-in with party link no change
|votes=13
}}
{{Election box total no change
|votes=1,523
}}
{{Election box end}}
`;
    expect(boxes(text)).toEqual([{ title: "Coos 1 Democratic primary\n2 to be nominated", lines: [{ name: "Ann Able", votes: 1414, winner: true }, { name: "Bo Baker", votes: 96, winner: false }], writeIns: 13, total: 1523 }]);
  });
});

describe("the state's list of winners", () => {
  it("gives names by district and nothing else on the line", () => {
    const row = (name: string): string => `${name.padEnd(24)}Sometown              1 Example Way                 Sometown, NH 00000      DEM`;
    const text = ["PRIMARY ELECTION WINNERS - 09/08/2026", `${"Candidate Name".padEnd(24)}Domicile              Candidate Address`, "GOVERNOR", row("GIL GREEN"), "STATE SENATOR", "District 1", row("CY COLE"), "STATE REPRESENTATIVE", "BELKNAP", "District 1", row("ANN ABLE"), "\f", `${"Candidate Name".padEnd(24)}Domicile              Candidate Address`, "District 2", row("BO BAKER, JR."), row("DI DOE"), `${"".padEnd(46)}BOX 305`, "SHERIFF", row("ED EAST")].join("\n");
    expect([...listedWinners(text)]).toEqual([["state_upper|1", ["CY COLE"]], ["state_lower|Belknap 1", ["ANN ABLE"]], ["state_lower|Belknap 2", ["BO BAKER, JR.", "DI DOE"]]]);
  });
});

describe("the primaries on file", () => {
  it("never nominate more people than there are seats, and name a fixed revision", () => {
    expect(file.primaries.length).toBe(208);
    expect(file.pages.every(({ url, revision }) => url.endsWith(`oldid=${revision}`))).toBe(true);
    for (const { district, seats, candidates, revision } of file.primaries) {
      expect(candidates.filter(({ winner }) => winner).length, district).toBeLessThanOrEqual(seats);
      expect(file.pages.some((page) => page.revision === revision), district).toBe(true);
      expect(new Set(candidates.map(({ name }) => name)).size, district).toBe(candidates.length);
    }
  });
});
