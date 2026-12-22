import { cp, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { loadRapidExpansionStatus } from "./rapid-expansion-status";
import { loadRapidHousePrimaryCoverage } from "./rapid-house-primary-coverage";
import { loadRapidLocalContextCoverage } from "./rapid-local-context-coverage";

const loaders = [loadRapidExpansionStatus, loadRapidHousePrimaryCoverage, loadRapidLocalContextCoverage];
let directory: string | undefined;
afterAll(async () => { if (directory) await rm(directory, { recursive: true, force: true }); });

describe("status data is read once per process", () => {
  it("retries a failed read and then reads no files again", async () => {
    directory = await mkdtemp(join(tmpdir(), "left-field-once-"));
    for (const load of loaders) expect(await load(directory)).toBeNull();

    await cp("data", join(directory, "data"), { recursive: true });
    const first = [];
    for (const load of loaders) first.push(await load(directory));
    expect(first.every((value) => value !== null)).toBe(true);

    // With the files gone, the same answers can only come from memory.
    await rename(join(directory, "data"), join(directory, "moved"));
    for (const [index, load] of loaders.entries()) expect(await load(directory)).toBe(first[index]);
  }, 60_000);
});
