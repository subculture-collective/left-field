import { readFile, writeFile } from "node:fs/promises";

import { buildDistrictProfiles, DISTRICT_PROFILES, matchRosterSeats, readDistrictProfileInputs } from "@/rapid-acquisition/district-profiles";
import { derivedArtifactEntry, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";

/** Writes the district profiles package and its lock entry; `--check` only verifies both. */
async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args[0] !== undefined && args[0] !== "--check")) throw new Error("Usage: generate-district-profiles.ts [--check]");
  const lock = readSourceLock();
  const inputs = readDistrictProfileInputs(process.cwd(), lock);
  const value = buildDistrictProfiles(inputs);
  const bytes = Buffer.from(`${JSON.stringify(value)}\n`);
  const next = upsertSourceLockEntry(lock, derivedArtifactEntry({ id: DISTRICT_PROFILES.id, url: DISTRICT_PROFILES.url, retainedPath: DISTRICT_PROFILES.path, bytes, kind: "derived_artifact", parentIds: DISTRICT_PROFILES.parentIds }));
  if (args[0] === "--check") {
    if (!(await readFile(DISTRICT_PROFILES.path)).equals(bytes) || JSON.stringify(next) !== JSON.stringify(lock)) throw new Error(`District profiles are stale: ${DISTRICT_PROFILES.path}`);
  } else {
    await writeFile(DISTRICT_PROFILES.path, bytes);
    writeSourceLock(next);
  }
  const match = matchRosterSeats(value.rows, inputs.seats);
  for (const state of match.states) process.stdout.write(`${state.stateCode} ${state.matched}/${state.seats}\n`);
  process.stdout.write(`${JSON.stringify({ path: DISTRICT_PROFILES.path, bytes: bytes.length, ...value.summary })}\n`);
}

if (require.main === module) main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.message : "DISTRICT_PROFILES_GENERATION_FAILED"}\n`); process.exitCode = 1; });
