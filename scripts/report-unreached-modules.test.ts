// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { findUnreached } from "./report-unreached-modules";

let root = "";
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("unreached module report", () => {
  it("follows the app, workflow commands and runbook commands, and does not count tests", () => {
    root = mkdtempSync(join(tmpdir(), "unreached-"));
    const files: Record<string, string> = {
      "package.json": JSON.stringify({ scripts: { job: "tsx scripts/job.ts", manual: "tsx scripts/manual.ts", forgotten: "tsx scripts/forgotten.ts" } }),
      "src/app/page.tsx": 'import { a } from "@/lib/a";\n',
      "src/lib/a.ts": 'import packageJson from "../../package.json";\n',
      ".github/workflows/x.yml": "run: npm run job -- --probe\n",
      "docs/operations/runbook.md": "Run `npm run manual`.\n",
      "scripts/job.ts": 'import "../src/lib/b";\nspawn("node", ["./scripts/spawned.mjs"]);\n',
      "scripts/spawned.mjs": "",
      "scripts/manual.ts": "",
      "scripts/forgotten.ts": "one\ntwo\n",
      "src/lib/b.ts": "",
      "src/lib/dead.ts": "",
      "src/lib/dead.test.ts": 'import "./dead";\n',
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    expect(findUnreached(root)).toEqual([{ path: "scripts/forgotten.ts", lines: 2 }, { path: "src/lib/dead.ts", lines: 0 }]);
  });
});
