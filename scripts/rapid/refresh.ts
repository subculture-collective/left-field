/**
 * Refresh the dated inputs the Senate and state-legislative layers read.
 *
 *   npm run rapid:refresh                 retain today's FEC candidate summary and Open States rosters, pin them, rewrite the refresh pointer
 *   npm run rapid:refresh -- --date 2026-10-01   use an explicit snapshot date for the retained paths and pointer
 *   npm run rapid:refresh -- --skip-download     only re-point at files already retained for the date
 *   npm run rapid:refresh -- --cycle 2028        switch the FEC files to another two-year cycle
 *
 * The FEC cycle stays on the one the current pointer names until --cycle moves
 * it. It does not follow the calendar: the 2028 bulk files can lag January 1,
 * and the House and Senate layers filter on the 2026 election year, so moving
 * cycles is a model change, not a weekly refresh. The next cycle's candidate
 * master is retained beside it from the day the FEC publishes one, because
 * someone who registers after New Year is only in that file; the pages that
 * list who has registered read both, and no score does.
 *
 * Downloads are HTTPS only, written under data/source/rapid/, and pinned with
 * their public URL. Nothing is overwritten: a snapshot that already exists for
 * the date is verified against the lock instead of fetched again.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import { derivedArtifactEntry, findSourceLockEntry, readSourceLock, upsertSourceLockEntry, writeSourceLock, type SourceLock } from "@/rapid-acquisition/intake/source-lock";
import { FEDERAL_CASH_HOLD, readRefreshInputs, REFRESH_INPUTS, serializeRefreshInputs, type RefreshInputs } from "@/rapid-acquisition/refresh-inputs";
import { sha } from "@/rapid-acquisition/shared";
import { US_STATE_CODES } from "@/rapid-acquisition/us-states";

const args = process.argv.slice(2);
const option = (name: string): string | undefined => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : undefined; };
const flag = (name: string): boolean => args.includes(`--${name}`);
const today = new Date().toISOString().slice(0, 10);
const date = option("date") ?? today;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`REFRESH_DATE_INVALID:${date}`);
const stamp = date.replace(/-/g, "");
const cycleOption = option("cycle");
if (cycleOption !== undefined && !/^20\d\d$/.test(cycleOption)) throw new Error(`REFRESH_CYCLE_INVALID:${cycleOption}`);
if (cycleOption !== undefined && Number(cycleOption) % 2 !== 0) throw new Error(`REFRESH_CYCLE_NOT_EVEN:${cycleOption}`);
const out = (line: string) => process.stdout.write(`${line}\n`);

async function download(url: string): Promise<Buffer> {
  if (!url.startsWith("https://")) throw new Error(`REFRESH_URL_NOT_HTTPS:${url}`);
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`REFRESH_DOWNLOAD_FAILED:${response.status}:${url}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Whether the publisher has the file yet. Anything but a plain yes or no stops the refresh. */
async function published(url: string): Promise<boolean> {
  const response = await fetch(url, { method: "HEAD", redirect: "follow" });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`REFRESH_CHECK_FAILED:${response.status}:${url}`);
  return true;
}

async function retain(lock: SourceLock, id: string, path: string, url: string): Promise<SourceLock> {
  const existing = findSourceLockEntry(lock, id);
  if (existsSync(path)) {
    const bytes = readFileSync(path);
    if (existing && (existing.sha256 !== sha(bytes) || existing.byteSize !== bytes.length)) throw new Error(`REFRESH_EXISTING_MISMATCH:${id}`);
    out(`${id}: already retained (${bytes.length} bytes)`);
    return existing ? lock : upsertSourceLockEntry(lock, derivedArtifactEntry({ id, url, retainedPath: path, bytes, kind: "source", parentIds: [] }));
  }
  if (flag("skip-download")) throw new Error(`REFRESH_MISSING_FOR_DATE:${id}`);
  const bytes = await download(url);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  out(`${id}: retained ${bytes.length} bytes sha256 ${sha(bytes)}`);
  return upsertSourceLockEntry(lock, derivedArtifactEntry({ id, url, retainedPath: path, bytes, kind: "source", parentIds: [] }));
}

/**
 * The Open States executive files on main. Git lists them, not the GitHub API: anonymous API calls share a limit of
 * 60 an hour per address, which other jobs on a hosted runner's address use up.
 */
function listExecutiveFiles(): string[] {
  const directory = mkdtempSync(join(tmpdir(), "openstates-people-"));
  try {
    execFileSync("git", ["clone", "--quiet", "--depth", "1", "--filter=blob:none", "--no-checkout", "--branch", "main", "https://github.com/openstates/people.git", directory], { stdio: ["ignore", "ignore", "inherit"] });
    return execFileSync("git", ["-C", directory, "ls-tree", "-r", "-z", "--name-only", "HEAD", "data/"], { encoding: "utf8", maxBuffer: 64 << 20 })
      .split("\0").filter((path) => /^data\/[a-z]{2}\/executive\/[^/]+\.yml$/.test(path));
  } finally { rmSync(directory, { recursive: true, force: true }); }
}

async function main(): Promise<void> {
  let lock = readSourceLock();
  const cycle = cycleOption !== undefined ? Number(cycleOption) : readRefreshInputs(process.cwd(), lock).fecCandidateSummaryCycle;
  const yy = String(cycle).slice(2);
  const fecId = `fec-candidate-summary-${cycle}-${stamp}`;
  lock = await retain(lock, fecId, `data/source/rapid/fec/candidate-summary-${cycle}-${stamp}.zip`, `https://www.fec.gov/files/bulk-downloads/${cycle}/weball${yy}.zip`);
  const masterId = `fec-candidate-master-${cycle}-${stamp}`;
  lock = await retain(lock, masterId, `data/source/rapid/fec/candidate-master-${cycle}-${stamp}.zip`, `https://www.fec.gov/files/bulk-downloads/${cycle}/cn${yy}.zip`);
  const next = cycle + 2, nextPath = `data/source/rapid/fec/candidate-master-${next}-${stamp}.zip`, nextUrl = `https://www.fec.gov/files/bulk-downloads/${next}/cn${String(next).slice(2)}.zip`;
  if (existsSync(nextPath) || (!flag("skip-download") && await published(nextUrl))) lock = await retain(lock, `fec-candidate-master-${next}-${stamp}`, nextPath, nextUrl);
  else out(`fec-candidate-master-${next}: not published yet`);
  // Congress roster (CC0): the Senate layer reads members, terms and FEC ids from it.
  const congressId = `congress-legislators-current-${stamp}`;
  lock = await retain(lock, congressId, `data/source/rapid/congress/legislators-current-${stamp}.json`, "https://unitedstates.github.io/congress-legislators/legislators-current.json");
  const rosterIds: string[] = [];
  for (const code of Object.values(US_STATE_CODES).map((value) => value.toLowerCase()).sort()) {
    const id = `openstates-people-${code}-${stamp}`;
    lock = await retain(lock, id, `data/source/rapid/state-legislative-roster/${stamp}/${code}.csv`, `https://data.openstates.org/people/current/${code}.csv`);
    rosterIds.push(id);
  }
  // Open States executive rosters: one YAML per statewide officer (CC0).
  const executiveIds: string[] = [];
  const executiveFiles = listExecutiveFiles();
  for (const code of Object.values(US_STATE_CODES).map((value) => value.toLowerCase()).sort()) {
    const files = executiveFiles.filter((path) => path.startsWith(`data/${code}/`)).map((path) => basename(path)).sort((left, right) => left.localeCompare(right));
    if (files.length === 0) throw new Error(`REFRESH_EXECUTIVE_LISTING_EMPTY:${code}`);
    for (const name of files) {
      const uuid = name.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.yml$/)?.[1] ?? name.replace(/\.yml$/, "");
      const id = `openstates-executive-${code}-${uuid}-${stamp}`;
      lock = await retain(lock, id, `data/source/rapid/state-executives/${stamp}/${code}/${name}`, `https://raw.githubusercontent.com/openstates/people/main/data/${code}/executive/${encodeURIComponent(name)}`);
      executiveIds.push(id);
    }
  }
  const inputs: RefreshInputs = { schema: "refresh-inputs-v1", version: 1, snapshotDate: date, fecCandidateSummaryId: fecId, fecCandidateSummaryCycle: cycle, fecCandidateMasterId: masterId, stateLegislativeRosterIds: rosterIds, stateExecutiveIds: executiveIds.sort(), congressLegislatorsId: congressId };
  const bytes = Buffer.from(serializeRefreshInputs(inputs));
  writeFileSync(REFRESH_INPUTS.path, bytes);
  lock = upsertSourceLockEntry(lock, derivedArtifactEntry({ id: REFRESH_INPUTS.id, url: `urn:dsa-seats:refresh-inputs:v1`, retainedPath: REFRESH_INPUTS.path, bytes, kind: "editorial_ledger", parentIds: [] }));
  writeSourceLock(lock);
  out(`refresh pointer now ${date}: ${fecId}, ${masterId}, ${congressId}, ${rosterIds.length} rosters, ${executiveIds.length} executive files. Next: npm run rapid:publish -- --bump`);
  out(`House and Senate cash stay on ${FEDERAL_CASH_HOLD.fecCandidateSummaryId} until the 120th Congress is scored (#48); ${fecId} is retained but not applied to them.`);
}

main().catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`); process.exit(1); });
