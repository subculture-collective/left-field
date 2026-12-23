import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { gzipSync } from "node:zlib";

import { unzipSync } from "fflate";

import {
  ACS_BASE_URL, ACS_YEAR, EXTRACT_DIRECTORY, extractColumns, GEOGRAPHY_EXTRACT_ID, LAND_AREA_EXTRACT_ID, TABLE_LINES, tableExtractId, UPSTREAM_MANIFEST_ID,
} from "@/rapid-acquisition/district-profiles";
import { derivedArtifactEntry, readRetainedSource, readSourceLock, upsertSourceLockEntry, writeSourceLock, type SourceLock } from "@/rapid-acquisition/intake/source-lock";

/**
 * Downloads the ACS 5-year table files (no API key) and the Census district
 * areas into a cache outside the repository, and retains only the rows for
 * states, congressional districts and legislative districts and only the
 * columns the district profiles read. The manifest records each download's
 * size and SHA-256.
 */
const CACHE = join(homedir(), ".cache/left-field-night/acs");
const TIGER_BASE_URL = "https://www2.census.gov/geo/tiger/TIGER2026";
const GEOGRAPHY_URL = `${ACS_BASE_URL}/documentation/Geos${ACS_YEAR}5YR.txt`;
/** The retained 2025 cartographic files still carry the 2024 session lines. */
const VINTAGE_AREA_IDS = ["census-cb2025-sldu-500k", "census-cb2025-sldl-500k"] as const;
const SUMMARY_LEVELS = ["040", "500", "610", "620"];

interface Download { readonly url: string; readonly byteSize: number; readonly sha256: string }
const downloads: Download[] = [];
const fail = (code: string): never => { throw new Error(`DISTRICT_PROFILES_ACQUIRE_${code}`); };

async function cached(url: string): Promise<string> {
  const path = join(CACHE, basename(new URL(url).pathname));
  if (!existsSync(path)) {
    const response = await fetch(url);
    if (!response.ok || !response.body) fail(`FETCH:${response.status}:${url}`);
    await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(`${path}.part`));
    await rename(`${path}.part`, path);
  }
  const digest = createHash("sha256");
  let byteSize = 0;
  for await (const chunk of createReadStream(path)) { digest.update(chunk as Buffer); byteSize += (chunk as Buffer).length; }
  downloads.push({ url, byteSize, sha256: digest.digest("hex") });
  return path;
}

const lines = (path: string, encoding: BufferEncoding = "utf8") => createInterface({ input: createReadStream(path, { encoding }), crlfDelay: Infinity });

/** GEO_ID to the geography line for every state, congressional and legislative district outside Puerto Rico. */
async function geography(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let index: Record<string, number> | null = null;
  // The file is Latin-1; the four district levels need it decoded as such.
  for await (const line of lines(await cached(GEOGRAPHY_URL), "latin1")) {
    const cells = line.split("|");
    if (!index) {
      index = Object.fromEntries(cells.map((name, position) => [name, position]));
      for (const name of ["SUMLEVEL", "COMPONENT", "STUSAB", "GEO_ID", "NAME"]) if (index[name] === undefined) fail(`GEOGRAPHY_COLUMN:${name}`);
      continue;
    }
    const level = cells[index.SUMLEVEL!]!, state = cells[index.STUSAB!]!, geoid = cells[index.GEO_ID!]!;
    if (!SUMMARY_LEVELS.includes(level) || cells[index.COMPONENT!] !== "00" || state === "PR") continue;
    if (out.has(geoid)) fail(`GEOGRAPHY_DUPLICATE:${geoid}`);
    out.set(geoid, [geoid, level, state, cells[index.NAME!]!].join("|"));
  }
  return out;
}

async function tableExtract(table: string, geoids: ReadonlySet<string>): Promise<{ url: string; text: string }> {
  const url = `${ACS_BASE_URL}/data/5YRData/acsdt5y${ACS_YEAR}-${table}.dat`;
  const wanted = ["GEO_ID", ...extractColumns(table)];
  let positions: number[] | null = null;
  const out = new Map<string, string>();
  for await (const line of lines(await cached(url))) {
    const cells = line.split("|");
    if (!positions) { positions = wanted.map((name) => cells.indexOf(name)); if (positions.some((at) => at < 0)) fail(`COLUMN:${table}`); continue; }
    if (geoids.has(cells[positions[0]!]!)) out.set(cells[positions[0]!]!, positions.map((at) => cells[at]!).join("|"));
  }
  if (out.size !== geoids.size) fail(`ROWS:${table}:${out.size}:${geoids.size}`);
  return { url, text: `${[wanted.join("|"), ...[...geoids].sort().map((geoid) => out.get(geoid)!)].join("\n")}\n` };
}

/**
 * Chamber and district code ("610|01012") to land area in square meters, from a
 * shapefile archive's attribute table. The fully qualified GEOID carries the
 * session year inside it, so the two vintages are joined without it.
 */
const areaKey = (geoid: string): string => `${geoid.slice(0, 3)}|${geoid.slice(geoid.indexOf("US") + 2)}`;

function landAreas(zip: Buffer): Map<string, number> {
  const files = unzipSync(zip, { filter: (file) => file.name.endsWith(".dbf") });
  const data = Buffer.from(Object.values(files)[0] ?? fail("DBF_MISSING"));
  const records = data.readUInt32LE(4), headerLength = data.readUInt16LE(8), recordLength = data.readUInt16LE(10);
  const fields = new Map<string, { offset: number; length: number }>();
  for (let at = 32, offset = 1; data[at] !== 13; at += 32) {
    const length = data[at + 16]!;
    fields.set(data.toString("latin1", at, at + 11).replace(/\0.*$/, ""), { offset, length });
    offset += length;
  }
  const geoidField = fields.get("GEOIDFQ") ?? fail("DBF_GEOID"), areaField = fields.get("ALAND") ?? fail("DBF_ALAND");
  const out = new Map<string, number>();
  for (let record = 0; record < records; record++) {
    const read = (field: { offset: number; length: number }) => data.toString("latin1", headerLength + record * recordLength + field.offset, headerLength + record * recordLength + field.offset + field.length).trim();
    out.set(areaKey(read(geoidField)), Number(read(areaField)));
  }
  return out;
}

async function landAreaExtract(lock: SourceLock, geographies: ReadonlyMap<string, string>): Promise<string> {
  const vintage = new Map(VINTAGE_AREA_IDS.flatMap((id) => [...landAreas(readRetainedSource(lock, id).bytes)]));
  const current = new Map<string, number>();
  for (const level of ["SLDU", "SLDL"] as const) {
    const listing = await (await fetch(`${TIGER_BASE_URL}/${level}/`)).text();
    const names = [...new Set(listing.match(new RegExp(`tl_2026_\\d{2}_${level.toLowerCase()}\\.zip`, "g")) ?? fail(`LISTING:${level}`))].filter((name) => !name.includes("_72_")).sort();
    for (const name of names) for (const [geoid, area] of landAreas(await readFile(await cached(`${TIGER_BASE_URL}/${level}/${name}`)))) current.set(geoid, area);
  }
  const rows = [...geographies].filter(([, line]) => ["610", "620"].includes(line.split("|")[1]!) && !/ not defined[ ,(]/.test(line)).map(([geoid]) => geoid).sort()
    .map((geoid) => [geoid, vintage.get(areaKey(geoid)) ?? fail(`AREA_2024_MISSING:${geoid}`), current.get(areaKey(geoid)) ?? fail(`AREA_2026_MISSING:${geoid}`)].join("|"));
  return `${["GEO_ID|ALAND_2024_LINES|ALAND_2026_LINES", ...rows].join("\n")}\n`;
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(EXTRACT_DIRECTORY, { recursive: true });
  let lock = readSourceLock();
  const retain = (id: string, file: string, url: string, bytes: Buffer, kind: string, parentIds: readonly string[]) => {
    lock = upsertSourceLockEntry(lock, derivedArtifactEntry({ id, url, retainedPath: `${EXTRACT_DIRECTORY}/${file}`, bytes, kind, parentIds }));
  };
  const save = async (id: string, file: string, url: string, text: string, parentIds: readonly string[] = []) => {
    const bytes = gzipSync(Buffer.from(text), { level: 9 });
    await writeFile(`${EXTRACT_DIRECTORY}/${file}`, bytes);
    retain(id, file, url, bytes, "derived_extract", [UPSTREAM_MANIFEST_ID, ...parentIds]);
  };

  const geographies = await geography();
  const geoids = new Set(geographies.keys());
  await save(GEOGRAPHY_EXTRACT_ID, "geography.psv.gz", GEOGRAPHY_URL, `${["GEO_ID|SUMLEVEL|STUSAB|NAME", ...[...geoids].sort().map((geoid) => geographies.get(geoid)!)].join("\n")}\n`);
  for (const table of Object.keys(TABLE_LINES)) {
    const { url, text } = await tableExtract(table, geoids);
    await save(tableExtractId(table), `${table}.psv.gz`, url, text);
    process.stdout.write(`${table}\n`);
  }
  await save(LAND_AREA_EXTRACT_ID, "sld-land-area.psv.gz", `${TIGER_BASE_URL}/`, await landAreaExtract(lock, geographies), VINTAGE_AREA_IDS);

  const manifest = Buffer.from(`${JSON.stringify({ schema: "census-district-upstream-manifest-v1", downloads: [...downloads].sort((left, right) => left.url.localeCompare(right.url)) })}\n`);
  await writeFile(`${EXTRACT_DIRECTORY}/upstream-manifest.json`, manifest);
  retain(UPSTREAM_MANIFEST_ID, "upstream-manifest.json", `urn:dsa-seats:${UPSTREAM_MANIFEST_ID}`, manifest, "source_manifest", []);
  writeSourceLock(lock);
  process.stdout.write(`retained ${geoids.size} geographies from ${downloads.length} downloads\n`);
}

if (require.main === module) main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.message : "DISTRICT_PROFILES_ACQUIRE_FAILED"}\n`); process.exitCode = 1; });
