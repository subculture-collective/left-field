import { describe, expect, it } from "vitest";
import { loadSourceFiles, sourcePublisher, summarizeSourceFiles } from "./source-files";

describe("source files by publisher", () => {
  it("names the repository on GitHub and the original site behind an archived copy", () => {
    expect(sourcePublisher("https://raw.githubusercontent.com/openelections/openelections-data-pa/master/2024/x.csv")).toEqual({ name: "github.com/openelections/openelections-data-pa", url: "https://github.com/openelections/openelections-data-pa" });
    expect(sourcePublisher("https://web.archive.org/web/20250101000000id_/https://www.sos.state.example/results.csv")).toEqual({ name: "sos.state.example", url: "https://www.sos.state.example/" });
    // Some archive addresses carry one slash after the scheme.
    expect(sourcePublisher("https://web.archive.org/web/2025/http:/elections.example/a.pdf").name).toBe("elections.example");
    expect(sourcePublisher("https://www.fec.gov/files/x.zip")).toEqual({ name: "fec.gov", url: "https://www.fec.gov/" });
  });

  it("counts published files apart from the ones made here", () => {
    const summary = summarizeSourceFiles([
      { url: "https://www.fec.gov/a.zip", byteSize: 10, retainedStatus: "retained" },
      { url: "https://www.fec.gov/b.zip", byteSize: 5, retainedStatus: "nonretained" },
      { url: "https://a.example/c.csv", byteSize: 1, retainedStatus: "retained" },
      { url: null, byteSize: 99, retainedStatus: "retained" },
    ]);
    expect(summary).toMatchObject({ files: 3, bytes: 16, derived: 1, notKept: 1 });
    expect(summary.publishers.map((row) => [row.name, row.files, row.bytes])).toEqual([["fec.gov", 2, 15], ["a.example", 1, 1]]);
  });

  it("covers every file in the lock", () => {
    const summary = loadSourceFiles();
    expect(summary.publishers.reduce((sum, row) => sum + row.files, 0)).toBe(summary.files);
    expect(summary.files).toBeGreaterThan(3_000);
    expect(summary.publishers.some((row) => row.name.includes("archive.org"))).toBe(false);
  });
});
