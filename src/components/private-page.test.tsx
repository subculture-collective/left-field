import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PRIVATE_TOOL_PATHS } from "./private-page";

const files = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(directory, entry.name)) : /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [join(directory, entry.name)] : []);

describe("pages the visit tracker must not see", () => {
  it.each([...PRIVATE_TOOL_PATHS, "/priorities/[id]/brief", "/priorities/[id]/goals"])("%s turns the tracker off before it loads", (path) => {
    expect(readFileSync(join("src/app", path, "page.tsx"), "utf8")).toContain("<PrivatePage />");
  });
  it("are never opened by an in-app link", () => {
    const inApp = files("src").flatMap((file) => (readFileSync(file, "utf8").match(/<Link\b[^>]*>/g) ?? []).filter((tag) => [...PRIVATE_TOOL_PATHS, "/brief`", "}/goals"].some((path) => tag.includes(path))).map((tag) => `${file}: ${tag}`));
    expect(inApp).toEqual([]);
  });
});
