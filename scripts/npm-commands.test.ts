// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Where a command can be named and still be used. The dated records in docs/reviews and
// docs/superpowers are left out: a mention there only says a command once existed.
const places = [".github", ".gitea", "deploy", "docs/data", "docs/deployment", "docs/operations", "scripts", "src", "tests", "tools",
  "Makefile", "README.md", "DEVELOPMENT.md", "ARCHITECTURE.md", "docker-compose.yml", "playwright.config.ts", "next.config.ts", "drizzle.config.ts"];

const files = (path: string): string[] =>
  !existsSync(path) ? [] : !statSync(path).isDirectory() ? [path] :
    readdirSync(path).flatMap((name) => (name === "node_modules" ? [] : files(join(path, name))));

// A command with a colon is one word wherever it appears. A plain word such as "build" counts only after npm.
const word = /\w[\w:.-]*/g;
const afterNpm = /\bnpm (?:run(?:-script)? )?(?:--?[a-z-]+ )*(\w[\w:.-]*)/g;
const trim = (text: string) => text.replace(/[.:-]+$/, "");

describe("npm commands", () => {
  it("lists only commands that a workflow, a runbook, a doc or some code uses", () => {
    const scripts: Record<string, string> = JSON.parse(readFileSync("package.json", "utf8")).scripts;
    const used = new Set<string>();
    const read = (text: string) => {
      for (const [found] of text.matchAll(word)) if (trim(found).includes(":")) used.add(trim(found));
      for (const [, name] of text.matchAll(afterNpm)) used.add(trim(name!));
    };
    for (const path of places.flatMap(files)) read(readFileSync(path, "utf8"));
    for (const body of Object.values(scripts)) read(body);

    expect(Object.keys(scripts).filter((name) => !used.has(name))).toEqual([]);
  });
});
