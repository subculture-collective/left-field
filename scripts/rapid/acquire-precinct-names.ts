import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";

import { DISTRICT_PRECINCTS, parsePrecincts, type PrecinctRecord } from "@/rapid-acquisition/district-precincts";
import { derivedArtifactEntry, readRetainedSource, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { matchByVotes, parsePrecinctNames, PRECINCT_NAMES, precinctNamesText, type PrecinctName } from "@/rapid-acquisition/precinct-names";

/** Names for the precincts Minnesota and Pennsylvania return only by number. The election is over, so both files are pinned. */
const MINNESOTA = { url: "https://electionresultsfiles.sos.mn.gov/20241105/PrctTbl.txt", sha256: "9d673f20b538340a827c438e312aae059acd364e7a8e7b6f476bf56602cc185e" };
const PENNSYLVANIA = { url: "https://raw.githubusercontent.com/openelections/openelections-data-pa/72141da1bcf7d2778095a90399197a5e32e8f08b/2024/20241105__pa__general__precinct.csv", sha256: "70c574bd0c441205fb81040d8b4c833ff96558992c7be0650509a7c7ce3d4308" };

const fail = (code: string): never => { throw new Error(`PRECINCT_NAMES_ACQUIRE_${code}`); };
async function pinned({ url, sha256 }: Readonly<{ url: string; sha256: string }>): Promise<{ bytes: Buffer; download: { url: string; byteSize: number; sha256: string } }> {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) fail(`FETCH:${response.status}:${url}`);
  const bytes = Buffer.from(await response.arrayBuffer()), found = createHash("sha256").update(bytes).digest("hex");
  if (found !== sha256) fail(`HASH:${url}:${found}`);
  return { bytes, download: { url, byteSize: bytes.length, sha256 } };
}
function cells(line: string): string[] {
  const out: string[] = []; let cell = "", quoted = false;
  for (const character of line) { if (character === '"') quoted = !quoted; else if (character === "," && !quoted) { out.push(cell); cell = ""; } else cell += character; }
  return [...out, cell];
}

/** County 1 is Aitkin, whose federal number is 27001; county 2 is 27003, and so on. */
function minnesota(text: string, records: readonly PrecinctRecord[]): PrecinctName[] {
  const names = new Map(text.split(/\r?\n/).filter(Boolean).map((line) => { const [county, precinct, name] = line.split(";"); return [`27${String(Number(county) * 2 - 1).padStart(3, "0")}|${Number(precinct)}`, name!.trim()]; }));
  return records.flatMap(({ county, precinct }) => { const name = names.get(`${county}|${Number(precinct)}`); return name ? [{ county, precinct, name }] : []; });
}
function pennsylvania(text: string, records: readonly PrecinctRecord[]): PrecinctName[] {
  const counties = new Map(records.map(({ county, place }) => [place.toUpperCase(), county])), counts = new Map<string, { county: string; name: string; harris: number; trump: number }>();
  const [header, ...lines] = text.split(/\r?\n/), column = Object.fromEntries(cells(header!).map((name, index) => [name, index]));
  for (const line of lines) {
    const row = cells(line), county = counties.get((row[column.county!] ?? "").toUpperCase()), name = (row[column.precinct!] ?? "").trim(), candidate = (row[column.candidate!] ?? "").toUpperCase(), votes = Number((row[column.votes!] ?? "").replace(/,/g, ""));
    if (!county || !name || !/^president/i.test(row[column.office!] ?? "") || !Number.isInteger(votes)) continue;
    const count = counts.get(`${county}|${name}`) ?? { county, name, harris: 0, trump: 0 };
    if (candidate.includes("HARRIS")) count.harris += votes; else if (candidate.includes("TRUMP")) count.trump += votes;
    counts.set(`${county}|${name}`, count);
  }
  return matchByVotes(records.map(({ county, precinct, president }) => ({ county, precinct, harris: president.democratic, trump: president.republican })), [...counts.values()]);
}

async function main() {
  let lock = readSourceLock();
  const recordsOf = (stateCode: string): PrecinctRecord[] => parsePrecincts(gunzipSync(readRetainedSource(lock, DISTRICT_PRECINCTS.id(stateCode)).bytes).toString("utf8"));
  const mnFile = await pinned(MINNESOTA), paFile = await pinned(PENNSYLVANIA), mn = recordsOf("MN"), pa = recordsOf("PA");
  const mnNames = minnesota(mnFile.bytes.toString("utf8"), mn), paNames = pennsylvania(paFile.bytes.toString("utf8"), pa), text = precinctNamesText([...mnNames, ...paNames]);
  parsePrecinctNames(text);
  if (mnNames.length < mn.length * 0.98 || paNames.length < pa.length * 0.95) fail(`FEW:${mnNames.length}/${mn.length}:${paNames.length}/${pa.length}`);
  mkdirSync(PRECINCT_NAMES.directory, { recursive: true });
  const save = (id: string, file: string, bytes: Buffer, kind: string, url: string, parentIds: readonly string[]) => {
    writeFileSync(`${PRECINCT_NAMES.directory}/${file}`, bytes);
    lock = upsertSourceLockEntry(lock, derivedArtifactEntry({ id, url, retainedPath: `${PRECINCT_NAMES.directory}/${file}`, bytes, kind, parentIds }));
  };
  save(PRECINCT_NAMES.manifestId, "upstream-manifest.json", Buffer.from(`${JSON.stringify({ schema: "precinct-names-2024-manifest-v1", downloads: [mnFile.download, paFile.download] })}\n`), "source_manifest", `urn:dsa-seats:${PRECINCT_NAMES.manifestId}`, []);
  save(PRECINCT_NAMES.rowsId, "names.psv.gz", gzipSync(Buffer.from(text), { level: 9 }), "derived_extract", MINNESOTA.url, [PRECINCT_NAMES.manifestId, DISTRICT_PRECINCTS.id("MN"), DISTRICT_PRECINCTS.id("PA")]);
  writeSourceLock(lock);
  process.stdout.write(`Minnesota ${mnNames.length} of ${mn.length} precincts named, Pennsylvania ${paNames.length} of ${pa.length}\n`);
}

if (require.main === module) main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : "PRECINCT_NAMES_ACQUIRE_FAILED"}\n`); process.exitCode = 1; });
