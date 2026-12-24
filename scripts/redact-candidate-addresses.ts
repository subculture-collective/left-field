/**
 * Takes candidates' addresses, phone numbers and emails out of the retained candidate lists.
 *
 * New Jersey's official candidate and result lists print each candidate's address, sometimes a home address, beside
 * the name. For each list this blanks the Address column of the retained `pdftotext -layout` extract (every other
 * column keeps its place), re-pins the extract in the source lock, and drops the PDF, which cannot be cleaned: the
 * lock keeps the PDF's URL, byte size and SHA-256 as a `nonretained` entry, so the original can be fetched again
 * from the state's public address and checked. `docs/reviews/new-jersey-candidate-address-redaction-v1.json` keeps
 * what each extract was before.
 *
 * The lists in CONTACT_LISTS (North Carolina, South Dakota, Florida, Oklahoma, Louisiana, Colorado and others) get the
 * same treatment through the filters in `src/rapid-acquisition/candidate-contacts.ts`, each of which keeps the file's own
 * format. A list that is not a PDF is kept only as a filtered copy under the without-addresses id and path
 * (`parsedSourceId`, `parsedSourcePath`); its original becomes a `nonretained` entry and leaves the tree.
 * `docs/reviews/candidate-contact-redaction-v1.json` keeps the sizes and hashes before and after, and how many records
 * and values each list had.
 *
 * Safe to run twice: a clean file and a dropped original are left as they are. `--check` changes nothing and fails when
 * a list is not clean (an address, phone or email is back), a lock entry is out of step, or an original is still in the
 * tree. Output has counts and file names only, never a line of the lists.
 *
 *   npx tsx scripts/redact-candidate-addresses.ts [--check]
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { COLORADO_ABSTRACT, CONNECTICUT_LOOKUP, DELAWARE_CANDIDATES, emailLeaks, FLORIDA_LIST, KENTUCKY_FILINGS, LOUISIANA_CANDIDATES, NORTH_CAROLINA_LISTING, OKLAHOMA_BOOK, listText, phoneLeaks, SOUTH_DAKOTA_LIST, VIRGINIA_FEDERAL_LIST, type ContactFilter, type ContactLeak } from "@/rapid-acquisition/candidate-contacts";
import { addressLeaks, withoutAddresses } from "@/rapid-acquisition/new-jersey-addresses";
import { STATE_GENERAL_ADAPTERS } from "@/rapid-acquisition/state-general";
import { parsedSourceId, parsedSourcePath, type StateGeneralSource } from "@/rapid-acquisition/state-legislative-general-results";
import { STATE_PRIMARY_ADAPTERS } from "@/rapid-acquisition/state-primary";
import { EARLIER_STATE_PRIMARY_ADAPTERS } from "@/rapid-acquisition/state-primary-results-earlier";
import { withoutAddressesUrl } from "./rapid/state-returns";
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

// --- The other lists --------------------------------------------------------------------------------------------------

/** What a list's filter is checked with, beyond its own rules: emails (and phone numbers) are looked for anywhere in the file. */
export const CONTACT_LISTS: readonly { readonly id: string; readonly filter: ContactFilter; readonly anywhere: readonly ("email" | "phone")[] }[] = [
  { id: "nc-2026-primary-candidate-listing-csv", filter: NORTH_CAROLINA_LISTING, anywhere: ["email", "phone"] },
  { id: "sd-2026-primary-candidate-list-csv", filter: SOUTH_DAKOTA_LIST, anywhere: ["email", "phone"] },
  { id: "fl-2026-general-candidate-list-txt", filter: FLORIDA_LIST, anywhere: ["email", "phone"] },
  // The book also prints the State Election Board's own address and phone number, which stay.
  { id: "ok-2026-candidate-list-book-pdf", filter: OKLAHOMA_BOOK, anywhere: ["email"] },
  { id: "fl-2024-general-candidate-list-txt", filter: FLORIDA_LIST, anywhere: ["email", "phone"] },
  { id: "ok-2024-candidate-list-book-pdf", filter: OKLAHOMA_BOOK, anywhere: ["email"] },
  { id: "la-2023-october-candidates-csv", filter: LOUISIANA_CANDIDATES, anywhere: ["email", "phone"] },
  { id: "co-2024-primary-biennial-abstract-pdf", filter: COLORADO_ABSTRACT, anywhere: ["email", "phone"] },
  { id: "de-2026-general-filed-candidates-html", filter: DELAWARE_CANDIDATES, anywhere: ["email", "phone"] },
  { id: "ky-2026-primary-us-house-candidate-filings-html", filter: KENTUCKY_FILINGS, anywhere: ["email", "phone"] },
  { id: "ky-2026-primary-state-senate-candidate-filings-html", filter: KENTUCKY_FILINGS, anywhere: ["email", "phone"] },
  { id: "ky-2026-primary-state-house-candidate-filings-html", filter: KENTUCKY_FILINGS, anywhere: ["email", "phone"] },
  { id: "ct-2026-general-ballot-candidates-json", filter: CONNECTICUT_LOOKUP, anywhere: ["email", "phone"] },
  { id: "ct-2026-general-ems-lookup-json", filter: CONNECTICUT_LOOKUP, anywhere: ["email", "phone"] },
  // A workbook is compressed, so its filter looks for emails and phone numbers inside the archive itself.
  { id: "va-2026-general-federal-candidate-list-xlsx", filter: VIRGINIA_FEDERAL_LIST, anywhere: [] },
];

/** Every source an adapter declares with a `withoutAddresses` filter, here or in New Jersey's list. */
export function filteredSources(): readonly StateGeneralSource[] {
  const sources = [...STATE_PRIMARY_ADAPTERS, ...EARLIER_STATE_PRIMARY_ADAPTERS, ...STATE_GENERAL_ADAPTERS].flatMap((adapter) => adapter.sources).filter((source) => source.withoutAddresses);
  // One list can serve a primary and a general.
  return [...new Map(sources.map((source) => [source.id, source])).values()];
}

export const CONTACT_RECORD_PATH = "docs/reviews/candidate-contact-redaction-v1.json";

type ContactRecordEntry = {
  readonly sourceId: string; readonly sourceUrl: string; readonly sourceKind: "pdf" | "file";
  /** The list as the publisher serves it: still pinned in the lock by size and hash, no longer in the tree. */
  readonly sourceByteSize: number; readonly sourceSha256: string;
  readonly copyId: string; readonly copyPath: string; readonly copyByteSize: number; readonly copySha256: string;
  /** The text that was in the tree before the filter ran: the PDF's `pdftotext -layout` extract, or the list itself. */
  readonly before: { readonly byteSize: number; readonly sha256: string } | null;
  /** What the filter took out: the records that held a value, and the values by kind. */
  readonly removed: { readonly records: number; readonly values: Readonly<Record<string, number>> };
};
type ContactRecord = { readonly schema: "candidate-contact-redaction-v1"; readonly note: string; readonly lists: readonly ContactRecordEntry[] };

export function readContactRecord(root: string): ContactRecord | null {
  const path = join(root, CONTACT_RECORD_PATH);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as ContactRecord : null;
}

function tally(leaks: readonly ContactLeak[]): { records: number; values: Record<string, number> } {
  const values: Record<string, number> = {};
  for (const leak of leaks) values[leak.rule] = (values[leak.rule] ?? 0) + 1;
  return { records: new Set(leaks.map((leak) => leak.line)).size, values: Object.fromEntries(Object.entries(values).sort(([left], [right]) => left.localeCompare(right))) };
}

function merged(earlier: { records: number; values: Readonly<Record<string, number>> }, now: { records: number; values: Readonly<Record<string, number>> }): { records: number; values: Record<string, number> } {
  const values: Record<string, number> = { ...earlier.values };
  for (const [rule, count] of Object.entries(now.values)) values[rule] = (values[rule] ?? 0) + count;
  return { records: Math.max(earlier.records, now.records), values: Object.fromEntries(Object.entries(values).sort(([left], [right]) => left.localeCompare(right))) };
}

/** Every value still in the text: the filter's own rules, then emails (and phones) anywhere in the file. */
function allLeaks(list: (typeof CONTACT_LISTS)[number], text: string): ContactLeak[] {
  return [...list.filter.leaks(text), ...(list.anywhere.includes("email") ? emailLeaks(text) : []), ...(list.anywhere.includes("phone") ? phoneLeaks(text) : [])];
}

export function redactCandidateContacts(root: string, checkOnly: boolean, log: (line: string) => void = () => {}): { problems: string[] } {
  let lock = readSourceLock(root);
  const problems: string[] = [];
  const before = readContactRecord(root);
  const sources = filteredSources();
  for (const source of sources) {
    const njList = NEW_JERSEY_ADDRESS_LISTS.some((list) => list.pdf === source.id);
    if (!njList && !CONTACT_LISTS.some((list) => list.id === source.id)) problems.push(`${source.id}: declares withoutAddresses but no list here checks it`);
  }
  // First read and clean every list; nothing is written unless all of them come out free of values.
  const plans = CONTACT_LISTS.map((list) => {
    const source = sources.find((candidate) => candidate.id === list.id) ?? fail(`REDACT_SOURCE_NOT_FILTERED:${list.id}`);
    const isPdf = source.pdfLayoutExtract === true, copyId = parsedSourceId(source), copyPath = parsedSourcePath(source);
    const sourceEntry = need(lock, source.id), copyEntry = findSourceLockEntry(lock, copyId);
    // Where the text is now: a PDF's extract always sits at the copy path; another list is its own file until it is dropped.
    const sourceStillKept = sourceEntry.retainedStatus === "retained";
    const currentPath = isPdf || !sourceStillKept ? copyPath : sourceEntry.retainedPath ?? fail(`REDACT_PATH_MISSING:${source.id}`);
    if (!existsSync(join(root, currentPath))) { problems.push(`${source.id}: ${currentPath} is missing`); return null; }
    const original = readFileSync(join(root, currentPath));
    const { text, encoding } = listText(original, source.binary), blanked = list.filter.blank(text), bytes = Buffer.from(blanked, encoding);
    const leaks = allLeaks(list, blanked);
    if (leaks.length > 0) problems.push(`${source.id}: ${leaks.length} values are still in the copy (${Object.entries(tally(leaks).values).map(([rule, count]) => `${rule} ${count}`).join(", ")})`);
    return { source, isPdf, copyId, copyPath, sourceEntry, copyEntry, sourceStillKept, original, bytes, changed: blanked !== text, removed: tally(list.filter.leaks(text)) };
  });
  if (problems.length > 0 || plans.some((plan) => plan === null)) return { problems };
  const entries: ContactRecordEntry[] = [];
  for (const plan of plans) {
    const { source, isPdf, copyId, copyPath, sourceEntry, copyEntry, sourceStillKept, original, bytes, changed, removed } = plan!;
    const kept = before?.lists.find((entry) => entry.sourceId === source.id);
    const url = withoutAddressesUrl(source);
    // A copy filtered again because its filter grew keeps the record of the original text and adds what this run took out.
    const refiltered = changed && !sourceStillKept && !isPdf;
    const lockCurrent = copyEntry !== undefined && copyEntry.sha256 === sha(bytes) && copyEntry.byteSize === bytes.length && copyEntry.url === url && copyEntry.retainedStatus === "retained" && copyEntry.retainedPath === copyPath && copyEntry.parentIds.join() === source.id;
    if (checkOnly) {
      if (changed) problems.push(`${source.id}: the copy still holds values the filter takes out`);
      if (!lockCurrent) problems.push(`${source.id}: the lock does not pin the copy as it is`);
      if (sourceStillKept || existsSync(join(root, source.path))) problems.push(`${source.id}: the ${isPdf ? "PDF" : "original"} is still kept`);
    } else {
      // What is on disk now must be what the lock pins: the list itself while it is kept, otherwise its filtered copy (a filter that grew).
      const pin = isPdf || !sourceStillKept ? copyEntry : sourceEntry;
      if (changed && pin && (original.length !== pin.byteSize || sha(original) !== pin.sha256)) fail(`REDACT_BYTES_MISMATCH:${copyId}`);
      if (changed || !existsSync(join(root, copyPath))) { mkdirSync(dirname(join(root, copyPath)), { recursive: true }); writeFileSync(join(root, copyPath), bytes); log(`${copyId}: ${removed.records} records, ${Object.values(removed.values).reduce((sum, count) => sum + count, 0)} values blanked`); }
      if (!lockCurrent) lock = upsertSourceLockEntry(lock, derivedArtifactEntry({ id: copyId, url, retainedPath: copyPath, bytes, kind: "derived_extract", parentIds: [source.id] }));
      if (sourceStillKept) {
        const path = sourceEntry.retainedPath ?? fail(`REDACT_PATH_MISSING:${source.id}`);
        const kept = readFileSync(join(root, path));
        if (kept.length !== sourceEntry.byteSize || sha(kept) !== sourceEntry.sha256) fail(`REDACT_BYTES_MISMATCH:${source.id}`);
        lock = upsertSourceLockEntry(lock, { ...sourceEntry, retainedPath: null, retainedStatus: "nonretained" });
        if (path !== copyPath) rmSync(join(root, path));
        log(`${source.id}: pinned by URL, size and hash, ${isPdf ? "PDF" : "file"} removed from the tree`);
      }
    }
    const lockedSource = need(lock, source.id);
    entries.push({
      sourceId: source.id, sourceUrl: lockedSource.url.replace(/#post:[\s\S]*$/, ""), sourceKind: isPdf ? "pdf" : "file",
      sourceByteSize: lockedSource.byteSize, sourceSha256: lockedSource.sha256,
      copyId, copyPath, copyByteSize: bytes.length, copySha256: sha(bytes),
      // What the text was: measured now when this run filters it, otherwise carried from the record made when it was.
      before: changed && !(refiltered && kept) ? { byteSize: original.length, sha256: sha(original) } : kept?.before ?? null,
      removed: !changed ? kept?.removed ?? { records: 0, values: {} } : refiltered && kept ? merged(kept.removed, removed) : removed,
    });
  }
  if (!checkOnly && problems.length === 0) {
    writeSourceLock(lock, root);
    const record: ContactRecord = {
      schema: "candidate-contact-redaction-v1",
      note: "These official candidate lists print each candidate's address, phone number or email. The repository keeps each list only as a copy with those values blanked and the format left as it was; the original is pinned in the source lock by URL, size and SHA-256, so the publisher's file can be fetched again and compared. `before` is the text that was in the tree before the filter ran, which is what the lock pinned until then. `removed` counts the records that held a value and the values by kind.",
      lists: entries,
    };
    writeFileSync(join(root, CONTACT_RECORD_PATH), `${JSON.stringify(record, null, 2)}\n`);
  }
  return { problems };
}

if (require.main === module) {
  const checkOnly = process.argv.includes("--check");
  const log = (line: string) => process.stdout.write(`${line}\n`);
  const problems = [...redactCandidateAddresses(process.cwd(), checkOnly, log).problems, ...redactCandidateContacts(process.cwd(), checkOnly, log).problems];
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length > 0) process.exitCode = 1;
  else process.stdout.write(checkOnly ? "Candidate lists are free of addresses, phone numbers and emails.\n" : "Done.\n");
}
