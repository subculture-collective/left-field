import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { readSourceLock, upsertSourceLockEntry, writeSourceLock, type SourceLockEntry } from "@/rapid-acquisition/intake/source-lock";
import { BILL_REFS, parseBillRef, parseBillStatus, VOTEVIEW_SOURCES } from "@/rapid-acquisition/member-records";
import { sha } from "@/rapid-acquisition/shared";

/** The Government Publishing Office's own statement of the terms for bill status data, pinned at a commit. */
const GUIDE = {
  id: "govinfo-billstatus-user-guide",
  path: "data/source/congress-record/BILLSTATUS-XML_User_User-Guide.md",
  url: "https://raw.githubusercontent.com/usgpo/bill-status/635c5dcf9d87e45a8d89f8013cf301ceb29110f8/BILLSTATUS-XML_User_User-Guide.md",
};
const REVIEWED = "2026-12-22";

const BILL_RIGHTS = {
  license: "LicenseRef-US-Government-Work",
  licenseEvidence: {
    url: GUIDE.url,
    scope: "dataset",
    reviewedAt: REVIEWED,
    notes: "User guide section 7: there are generally no restrictions on re-use of Bill Status data because U.S. Government works are not subject to copyright protection and are in the public domain (17 U.S.C. 105). Each file carries the same statement.",
    retainedSourceId: GUIDE.id,
  },
} as const;

const VOTEVIEW_RIGHTS = {
  license: "unknown",
  licenseEvidence: {
    url: "https://voteview.com/data",
    scope: "dataset",
    reviewedAt: REVIEWED,
    notes: "No statement grants reuse of the data. The site asks to be cited as 'Voteview: Congressional Roll-Call Votes Database, https://voteview.com/' and provides the data without warranty; the MIT licences on its repositories cover software.",
  },
} as const;

async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`MEMBER_RECORDS_FETCH:${response.status}:${url}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((done) => setTimeout(done, attempt * 2000));
    }
  }
}

async function main(): Promise<void> {
  let lock = readSourceLock();
  const retain = async (source: { id: string; path: string; url: string }, rights: Pick<SourceLockEntry, "license" | "licenseEvidence">, check: (text: string) => void): Promise<void> => {
    const bytes = await download(source.url);
    check(bytes.toString("utf8"));
    await mkdir(dirname(source.path), { recursive: true });
    await writeFile(source.path, bytes);
    lock = upsertSourceLockEntry(lock, { id: source.id, url: source.url, retainedPath: source.path, retainedStatus: "retained", byteSize: bytes.length, sha256: sha(bytes), kind: "official_source", parentIds: [], ...rights });
  };
  await retain(GUIDE, { license: "unknown" }, (text) => {
    if (!text.includes("there are no restrictions on re-use of information in the Bill Status data set")) throw new Error("MEMBER_RECORDS_TERMS_CHANGED");
  });
  for (const source of VOTEVIEW_SOURCES) await retain(source, VOTEVIEW_RIGHTS, (text) => {
    if (!text.startsWith("congress,chamber,")) throw new Error(`MEMBER_RECORDS_VOTEVIEW_HEADER:${source.id}`);
  });
  for (const ref of BILL_REFS) {
    const bill = parseBillRef(ref);
    await retain({ id: bill.sourceId, path: bill.path, url: bill.url }, BILL_RIGHTS, (text) => { parseBillStatus(text, ref); });
  }
  writeSourceLock(lock);
  process.stdout.write(`retained ${BILL_REFS.length} bill files, ${VOTEVIEW_SOURCES.length} VoteView files and the bill status user guide\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : "MEMBER_RECORDS_ACQUISITION_FAILED"}\n`);
  process.exitCode = 1;
});
