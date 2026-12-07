/**
 * Freeze a Priority Index snapshot once.
 *
 *   npm run rapid:freeze-pre-election
 *   npm run rapid:freeze-pre-election -- --id priority-index-pre-primary-2028-v1 --date 2028-02-18
 *
 * Without options it freezes priority-index-pre-election-2026-v1 as before: from
 * the pinned v1.17 projections, dated by its release. `--id` names another
 * snapshot the library knows (PRE_ELECTION_SNAPSHOT_SPECS) and `--date` the day
 * it is frozen for; the date is required there, may not be in the future, and
 * may not precede the live release. The snapshot is pinned with the
 * projections and release as parents. Refuses to run when the lock already
 * carries the id or the file already exists: the snapshot is the fixed point
 * the outcome ledger compares against, and a second freeze would move it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { derivedArtifactEntry, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { buildPreElectionSnapshot, planPreElectionFreeze, PRE_ELECTION_SNAPSHOT_2026 } from "@/rapid-acquisition/pre-election-snapshot-2026";
import { sha } from "@/rapid-acquisition/shared";

const args = process.argv.slice(2);
const option = (name: string): string | undefined => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : undefined; };
const root = process.cwd();
const lock = readSourceLock(root);
const { spec, frozenOn } = planPreElectionFreeze({ id: option("id") ?? PRE_ELECTION_SNAPSHOT_2026.id, date: option("date"), today: new Date().toISOString().slice(0, 10), root, lock });
const value = buildPreElectionSnapshot(spec.id, frozenOn, root, lock);
const bytes = Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
mkdirSync(dirname(join(root, spec.path)), { recursive: true });
writeFileSync(join(root, spec.path), bytes, { flag: "wx" });
writeSourceLock(upsertSourceLockEntry(lock, derivedArtifactEntry({ id: spec.id, url: spec.url, retainedPath: spec.path, bytes, kind: "derived_artifact", parentIds: [...spec.parentIds] })), root);
process.stdout.write(`${spec.id}: ${value.summary.seats} seats (${value.summary.scored} scored) from ${value.modelVersion} published ${value.publishedAt}, frozen on ${frozenOn}; ${bytes.length} bytes; sha256 ${sha(bytes)}; package ${value.packageSha256}\n`);
