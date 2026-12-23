/**
 * Takes candidates' postal addresses out of the retained New Jersey lists.
 *
 * New Jersey's official candidate and result lists print each candidate's address, sometimes a home address, beside
 * the name. For each list this blanks the Address column of the retained `pdftotext -layout` extract (every other
 * column keeps its place), re-pins the extract in the source lock, and drops the PDF, which cannot be cleaned: the
 * lock keeps the PDF's URL, byte size and SHA-256 as a `nonretained` entry, so the original can be fetched again
 * from the state's public address and checked. `docs/reviews/new-jersey-candidate-address-redaction-v1.json` keeps
 * what each extract was before.
 *
 * Safe to run twice: a clean extract and a dropped PDF are left as they are. `--check` changes nothing and fails when
 * an extract is not clean, a lock entry is out of step, or a PDF is still in the tree. Output has counts and file
 * names only, never a line of the lists.
 *
 *   npx tsx scripts/redact-candidate-addresses.ts [--check]
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addressLeaks, withoutAddresses } from "@/rapid-acquisition/new-jersey-addresses";
import { derivedArtifactEntry, findSourceLockEntry, readSourceLock, upsertSourceLockEntry, writeSourceLock, type SourceLock, type SourceLockEntry } from "@/rapid-acquisition/intake/source-lock";

/** Each list: its PDF's lock id and its layout extract's. */
export const NEW_JERSEY_ADDRESS_LISTS: readonly { readonly pdf: string; readonly extract: string }[] = [
  { pdf: "nj-2022-official-primary-results-us-house-pdf", extract: "nj-2022-official-primary-results-us-house-text" },
  { pdf: "nj-2024-official-primary-results-us-house-pdf", extract: "nj-2024-official-primary-results-us-house-text" },
  { pdf: "nj-2026-official-primary-results-us-house-pdf", extract: "nj-2026-official-primary-results-us-house-text" },
  { pdf: "nj-2026-primary-us-house-pdf", extract: "nj-2026-primary-us-house-pdf-pdftotext-layout" },
  { pdf: "nj-2026-primary-us-senate-pdf", extract: "nj-2026-primary-us-senate-pdf-pdftotext-layout" },
  { pdf: "nj-2023-general-state-senate-pdf", extract: "nj-2023-general-state-senate-pdf-pdftotext-layout" },
  { pdf: "nj-2025-general-assembly-pdf", extract: "nj-2025-general-assembly-pdf-pdftotext-layout" },
  // Made without addresses from the start (state-primary/new-jersey.ts); only checked here.
  { pdf: "nj-2023-primary-state-senate-pdf", extract: "nj-2023-primary-state-senate-pdf-pdftotext-layout" },
  { pdf: "nj-2025-primary-general-assembly-pdf", extract: "nj-2025-primary-general-assembly-pdf-pdftotext-layout" },
  { pdf: "nj-2025-primary-state-senate-pdf", extract: "nj-2025-primary-state-senate-pdf-pdftotext-layout" },
];

export const REDACTION_RECORD_PATH = "docs/reviews/new-jersey-candidate-address-redaction-v1.json";

type RecordEntry = {
  readonly pdfId: string; readonly pdfUrl: string; readonly pdfByteSize: number; readonly pdfSha256: string;
  readonly extractId: string; readonly extractPath: string;
  /** The extract as `pdftotext -layout` wrote it, before the Address column was blanked. Null for a list made without addresses. */
  readonly extractBefore: { readonly byteSize: number; readonly sha256: string } | null;
  readonly extractByteSize: number; readonly extractSha256: string;
  /** Lines of the extract that held address text. */
  readonly addressLines: number;
};
type RedactionRecord = { readonly schema: "new-jersey-candidate-address-redaction-v1"; readonly note: string; readonly lists: readonly RecordEntry[] };

const sha = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
const need = (lock: SourceLock, id: string): SourceLockEntry => findSourceLockEntry(lock, id) ?? (() => { throw new Error(`REDACT_ENTRY_MISSING:${id}`); })();
const fail = (message: string): never => { throw new Error(message); };

function summary(leaks: ReturnType<typeof addressLeaks>): string {
  const counts = new Map<string, number>();
  for (const leak of leaks) counts.set(leak.rule, (counts.get(leak.rule) ?? 0) + 1);
  return [...counts].map(([rule, count]) => `${rule} ${count}`).join(", ");
}

export function readRedactionRecord(root: string): RedactionRecord | null {
  const path = join(root, REDACTION_RECORD_PATH);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as RedactionRecord : null;
}

export function redactCandidateAddresses(root: string, checkOnly: boolean, log: (line: string) => void = () => {}): { problems: string[] } {
  let lock = readSourceLock(root);
  const problems: string[] = [];
  const before = readRedactionRecord(root);
  // First read and clean every extract; nothing is written unless all of them come out free of addresses.
  const plans = NEW_JERSEY_ADDRESS_LISTS.map(({ pdf, extract }) => {
    const pdfEntry = need(lock, pdf), extractEntry = need(lock, extract);
    const extractPath = extractEntry.retainedPath ?? fail(`REDACT_EXTRACT_NOT_RETAINED:${extract}`);
    const original = readFileSync(join(root, extractPath));
    const text = original.toString("utf8"), redacted = withoutAddresses(text), bytes = Buffer.from(redacted);
    const leaks = addressLeaks(redacted);
    if (leaks.length > 0) problems.push(`${extract}: ${leaks.length} lines still look like an address (${summary(leaks)})`);
    // Lines that held address text; page headings the filter also clears are not counted.
    return { pdf, extract, pdfEntry, extractEntry, extractPath, original, bytes, changed: redacted !== text, addressLines: addressLeaks(text).length };
  });
  if (problems.length > 0) return { problems };
  const entries: RecordEntry[] = [];
  for (const plan of plans) {
    const { pdf, extract, pdfEntry, extractEntry, extractPath, original, bytes, changed, addressLines } = plan;
    const kept = before?.lists.find((entry) => entry.extractId === extract);
    const url = `urn:dsa-seats:pdftotext_layout-without-addresses:${pdf}`;
    const lockCurrent = extractEntry.sha256 === sha(bytes) && extractEntry.byteSize === bytes.length && extractEntry.url === url;
    // A dropped PDF has no path in the lock; it sat beside its extract, under the extract's name with `.pdf`.
    const pdfDropped = pdfEntry.retainedStatus === "nonretained" && pdfEntry.retainedPath === null && !existsSync(join(root, extractPath.replace(/(?:-layout)?\.txt$/, ".pdf")));
    if (checkOnly) {
      if (changed) problems.push(`${extract}: the extract still has its Address column`);
      if (!lockCurrent) problems.push(`${extract}: the lock does not pin the extract as it is`);
      if (!pdfDropped) problems.push(`${pdf}: the PDF is still kept`);
    } else {
      if (changed && (original.length !== extractEntry.byteSize || sha(original) !== extractEntry.sha256)) fail(`REDACT_BYTES_MISMATCH:${extract}`);
      if (changed) { writeFileSync(join(root, extractPath), bytes); log(`${extract}: ${addressLines} address lines blanked`); }
      if (!lockCurrent) lock = upsertSourceLockEntry(lock, derivedArtifactEntry({ id: extract, url, retainedPath: extractPath, bytes, kind: extractEntry.kind, parentIds: extractEntry.parentIds }));
      if (pdfEntry.retainedStatus === "retained") {
        const path = pdfEntry.retainedPath ?? fail(`REDACT_PDF_PATH_MISSING:${pdf}`);
        const pdfBytes = readFileSync(join(root, path));
        if (pdfBytes.length !== pdfEntry.byteSize || sha(pdfBytes) !== pdfEntry.sha256) fail(`REDACT_BYTES_MISMATCH:${pdf}`);
        lock = upsertSourceLockEntry(lock, { ...pdfEntry, retainedPath: null, retainedStatus: "nonretained" });
        rmSync(join(root, path));
        log(`${pdf}: pinned by URL, size and hash, PDF removed from the tree`);
      }
    }
    const lockedPdf = need(lock, pdf);
    entries.push({
      pdfId: pdf, pdfUrl: lockedPdf.url, pdfByteSize: lockedPdf.byteSize, pdfSha256: lockedPdf.sha256,
      extractId: extract, extractPath,
      // What the extract was: measured now when this run blanks it, otherwise carried from the record made when it was.
      extractBefore: changed ? { byteSize: original.length, sha256: sha(original) } : kept?.extractBefore ?? null,
      extractByteSize: bytes.length, extractSha256: sha(bytes),
      addressLines: changed ? addressLines : kept?.addressLines ?? 0,
    });
  }
  if (!checkOnly) {
    writeSourceLock(lock, root);
    const record: RedactionRecord = {
      schema: "new-jersey-candidate-address-redaction-v1",
      note: "New Jersey's candidate lists print each candidate's postal address. The retained extracts have that column blanked and the PDFs are not kept; each PDF is locked by URL, size and SHA-256, so the state's public file can be fetched again and compared. `extractBefore` is the extract as pdftotext wrote it, which is what the older receipts hash.",
      lists: entries,
    };
    writeFileSync(join(root, REDACTION_RECORD_PATH), `${JSON.stringify(record, null, 2)}\n`);
  }
  return { problems };
}

if (require.main === module) {
  const checkOnly = process.argv.includes("--check");
  const { problems } = redactCandidateAddresses(process.cwd(), checkOnly, (line) => process.stdout.write(`${line}\n`));
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length > 0) process.exitCode = 1;
  else process.stdout.write(checkOnly ? "New Jersey candidate lists are free of addresses.\n" : "Done.\n");
}
