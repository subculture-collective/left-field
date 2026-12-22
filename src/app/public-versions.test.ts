import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import release from "../../data/metadata/priority-index-release.json";

// The outcomes page reports the index as it was frozen before the 2026 general election.
const FROZEN_SNAPSHOT = /outcomes/;

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]);
const publicText = [...files("src/app"), ...files("src/components"), ...files("public/brand"), "README.md"]
  .filter((path) => /\.(tsx|svg|md|txt)$/.test(path) && !/\.test\./.test(path) && !FROZEN_SNAPSHOT.test(path));
const read = (path: string) => readFileSync(path, "utf8");

describe("public text", () => {
  it("names no index model version but the live one", () => {
    const stale = publicText.flatMap((path) => (read(path).match(/\bv[1-9]\d*\.\d+\b/gi) ?? [])
      .filter((version) => version.toLowerCase() !== release.modelVersion).map((version) => `${path}: ${version}`));
    expect(stale).toEqual([]);
  });

  it("explains the live House layer on the Method page", () => {
    expect(read("src/app/methodology/page.tsx")).toContain(`use House layer ${release.chambers.house.modelVersion}`);
  });

  it("prints no totals in the images, which are not rebuilt with a release", () => {
    const labels = [...read("public/brand/left-field-hero.svg").matchAll(/aria-label="([^"]*)"/g)].map((match) => match[1]!);
    const alts = ["src/app/opengraph-image.alt.txt", "src/app/twitter-image.alt.txt"].map(read);
    const banner = [read("README.md"), read("src/app/about/page.tsx")].map((text) => text.match(/(?:!\[|alt=")(Left Field[^\]"]*)/)![1]!);
    expect([...labels, ...alts, ...banner].filter((text) => /\d|seats scored/i.test(text))).toEqual([]);
  });
});
