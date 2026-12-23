import { describe, expect, it } from "vitest";

import { matchByVotes, parsePrecinctNames, precinctNamesText, readPrecinctNames } from "./precinct-names";

describe("precinct names", () => {
  it("are taken only from a count that is one precinct's alone in both files", () => {
    const ours = [{ county: "42001", precinct: "10", harris: 150, trump: 350 }, { county: "42001", precinct: "20", harris: 80, trump: 90 }, { county: "42001", precinct: "30", harris: 80, trump: 90 }, { county: "42003", precinct: "10", harris: 150, trump: 350 }, { county: "42001", precinct: "40", harris: 0, trump: 0 }];
    const theirs = [{ county: "42001", name: "Abbottstown", harris: 150, trump: 350 }, { county: "42001", name: "Arendtsville", harris: 80, trump: 90 }, { county: "42003", name: "Aleppo", harris: 151, trump: 350 }, { county: "42001", name: "Empty", harris: 0, trump: 0 }];
    expect(matchByVotes(ours, theirs)).toEqual([{ county: "42001", precinct: "10", name: "Abbottstown" }]);
  });
  it("come back as they were written", () => {
    const text = precinctNamesText([{ county: "27001", precinct: "10", name: "AITKIN TWP" }, { county: "27001", precinct: "5", name: "AITKIN" }]);
    expect([...parsePrecinctNames(text)]).toEqual([["27001|5", "AITKIN"], ["27001|10", "AITKIN TWP"]]);
    expect(() => precinctNamesText([{ county: "27001", precinct: "5", name: "A" }, { county: "27001", precinct: "5", name: "B" }])).toThrow("DUPLICATE");
    expect(() => parsePrecinctNames("COUNTY|PRECINCT|NAME\n27001|5\n")).toThrow("ROW");
  });
  it("cover Minnesota and nearly all of Pennsylvania", () => {
    const names = [...readPrecinctNames().keys()];
    expect(names.filter((key) => key.startsWith("27")).length).toBeGreaterThan(4_000);
    expect(names.filter((key) => key.startsWith("42")).length).toBeGreaterThan(8_700);
  });
});
