import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";

import { unzipSync } from "fflate";

import { derivedArtifactEntry, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { parseElectionReport, parseUnionElections, UNION_ELECTIONS, unionElectionsText, type UnionElection } from "@/rapid-acquisition/union-elections";

/**
 * Collects every union election in the NLRB's reports from fiscal year 2021
 * (October 2020) on. A finished year has one workbook; the current one has a
 * workbook a month, so its page is always read again.
 */
const CACHE = process.env.UNION_ELECTIONS_CACHE ?? join(homedir(), ".cache/left-field/union-elections");
const FIRST_YEAR = 2021, SITE = "https://www.nlrb.gov";
/** The Board's count and the rows it lists differ by at most this many in any one report. */
const MOST_APART = 2;

const fail = (code: string): never => { throw new Error(`UNION_ELECTIONS_ACQUIRE_${code}`); };
const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function fetched(url: string): Promise<Buffer> {
  // The site drops connections when asked quickly, so each file is tried several times.
  for (let attempt = 1; ; attempt++) {
    try { const response = await fetch(url, { signal: AbortSignal.timeout(60_000) }); if (response.ok) return Buffer.from(await response.arrayBuffer()); if (attempt === 6 || response.status === 404) fail(`FETCH:${response.status}:${url}`); }
    catch (error) { if (attempt === 6 || (error instanceof Error && error.message.startsWith("UNION_ELECTIONS"))) throw error; }
    await wait(attempt * 5_000);
  }
}
async function cached(name: string, url: string): Promise<Buffer> {
  const file = join(CACHE, name);
  if (existsSync(file)) return readFile(file);
  const bytes = await fetched(url);
  await writeFile(file, bytes); await wait(1_500);
  return bytes;
}
const sheetNameOf = (bytes: Buffer): string => /<sheet\b[^>]*\bname="([^"]+)"/.exec(Buffer.from(unzipSync(bytes, { filter: ({ name }) => name === "xl/workbook.xml" })["xl/workbook.xml"] ?? fail("WORKBOOK")).toString("utf8"))?.[1] ?? fail("SHEET");

async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(UNION_ELECTIONS.directory, { recursive: true });
  const now = new Date(), thisYear = now.getUTCFullYear() + (now.getUTCMonth() >= 9 ? 1 : 0), rows: UnionElection[] = [], downloads: { url: string; byteSize: number; sha256: string; elections: number; stated: number }[] = [];
  for (let year = FIRST_YEAR; year <= thisYear; year++) {
    const url = `${SITE}/reports/agency-performance-report/election-reports/election-reports-fy-${year}`;
    let page: string;
    // The Board keeps adding months to last year's page until the new year has one of its own.
    try { page = (year >= thisYear - 1 && !process.env.UNION_ELECTIONS_CACHE ? await fetched(url) : await cached(`fy-${year}.html`, url)).toString("utf8"); }
    catch (error) { if (year === thisYear && error instanceof Error && error.message.includes("FETCH:404")) continue; throw error; }
    const links = [...new Set([...page.matchAll(/href="([^"]+\.xlsx)"/g)].map((match) => match[1]!))], whole = links.filter((link) => /total/i.test(basename(link)));
    if (links.length === 0) fail(`YEAR_EMPTY:${year}`);
    for (const link of whole.length === 1 ? whole : links) {
      const from = new URL(link, SITE).href, bytes = await cached(`${year}-${basename(link)}`, from), report = parseElectionReport(bytes, sheetNameOf(bytes));
      if (Math.abs(report.elections.length - report.stated) > MOST_APART) fail(`COUNT:${from}:${report.elections.length}:${report.stated}`);
      rows.push(...report.elections);
      downloads.push({ url: from, byteSize: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), elections: report.elections.length, stated: report.stated });
    }
  }
  const text = unionElectionsText(rows);
  parseUnionElections(text);
  let lock = readSourceLock();
  const save = async (id: string, file: string, bytes: Buffer, kind: string, parentIds: readonly string[]) => {
    await writeFile(`${UNION_ELECTIONS.directory}/${file}`, bytes);
    lock = upsertSourceLockEntry(lock, derivedArtifactEntry({ id, url: kind === "source_manifest" ? `urn:dsa-seats:${id}` : UNION_ELECTIONS.page, retainedPath: `${UNION_ELECTIONS.directory}/${file}`, bytes, kind, parentIds }));
  };
  await save(UNION_ELECTIONS.manifestId, "upstream-manifest.json", Buffer.from(`${JSON.stringify({ schema: "nlrb-election-reports-manifest-v1", downloads: downloads.sort((left, right) => left.url.localeCompare(right.url)) })}\n`), "source_manifest", []);
  await save(UNION_ELECTIONS.rowsId, "elections.psv.gz", gzipSync(Buffer.from(text), { level: 9 }), "derived_extract", [UNION_ELECTIONS.manifestId]);
  writeSourceLock(lock);
  process.stdout.write(`${rows.length} elections in ${downloads.length} reports, ${rows.filter(({ won }) => won).length} won by a union; the Board counts ${downloads.reduce((sum, { stated }) => sum + stated, 0)}\n`);
}

if (require.main === module) main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : "UNION_ELECTIONS_ACQUIRE_FAILED"}\n`); process.exitCode = 1; });
