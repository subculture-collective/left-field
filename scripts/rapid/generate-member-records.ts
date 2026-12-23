import { readFileSync, writeFileSync } from "node:fs";

import { derivedArtifactEntry, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { buildMemberRecords, MEMBER_RECORDS, memberRecordInputs, readMemberRecords } from "@/rapid-acquisition/member-records";
import { congressLegislatorsIdFor, readRefreshInputs } from "@/rapid-acquisition/refresh-inputs";

function main(): void {
  const args = process.argv.slice(2);
  if (args.some((argument) => argument !== "--check")) throw new Error("MEMBER_RECORDS_ARGUMENT_INVALID");
  const check = args.includes("--check"), root = process.cwd(), lock = readSourceLock(root);
  // A check rebuilds from the roster the package records, so a newer weekly roster does not fail it.
  const rosterSourceId = check ? readMemberRecords(root, lock).rosterSourceId : congressLegislatorsIdFor(readRefreshInputs(root, lock));
  const records = buildMemberRecords(memberRecordInputs(rosterSourceId, root, lock));
  const bytes = Buffer.from(`${JSON.stringify(records)}\n`);
  if (check) {
    if (!readFileSync(MEMBER_RECORDS.path).equals(bytes)) throw new Error("MEMBER_RECORDS_OUT_OF_DATE");
  } else {
    writeFileSync(MEMBER_RECORDS.path, bytes);
    writeSourceLock(upsertSourceLockEntry(lock, derivedArtifactEntry({ id: MEMBER_RECORDS.id, url: MEMBER_RECORDS.url, retainedPath: MEMBER_RECORDS.path, bytes, kind: "derived_artifact", parentIds: [rosterSourceId, ...MEMBER_RECORDS.parentIds] })), root);
  }
  process.stdout.write(`${JSON.stringify({ ...records.summary, rosterSourceId, packageSha256: records.packageSha256 })}\n`);
}

try { main(); } catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "MEMBER_RECORDS_GENERATION_FAILED"}\n`);
  process.exitCode = 1;
}
