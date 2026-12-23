import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { gzipSync } from "node:zlib";

import { unzipSync } from "fflate";

import { DISTRICT_AREAS, NAMES_HEADER, parseDistrictAreas, PARTS_HEADER, TOWN_STATES } from "@/rapid-acquisition/district-areas";
import { derivedArtifactEntry, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

/**
 * Adds up the 2020 census blocks of every county, city or town and district.
 * The block files run to 1.5 GB, so they stay in a cache outside the
 * repository; the manifest records each one's size and SHA-256, and only the
 * sums and the names are retained.
 */
const CACHE = process.env.DISTRICT_AREAS_CACHE ?? join(homedir(), ".cache/left-field-night/blocks/dl");
const DECENNIAL = "https://www2.census.gov/programs-surveys/decennial";
const LINES = {
  cd: { url: `${DECENNIAL}/rdo/mapping-files/2027/120-congressional-district-befs/cd120.zip`, member: "NationalCD120.txt" },
  upper: { url: `${DECENNIAL}/rdo/mapping-files/2027/2026-state-legislative-bef/sldu26.zip`, member: "NationalSLDU26.txt" },
  lower: { url: `${DECENNIAL}/rdo/mapping-files/2027/2026-state-legislative-bef/sldl26.zip`, member: "NationalSLDL26.txt" },
} as const;
const redistrictingUrl = (name: string, code: string): string => `${DECENNIAL}/2020/data/01-Redistricting_File--PL_94-171/${name.replace(/ /g, "_")}/${code.toLowerCase()}2020.pl.zip`;
/** Columns of the redistricting geography header. */
const AT = { level: 2, county: 14, town: 17, townClass: 18, place: 29, placeClass: 30, geocode: 9, name: 86, fullName: 87, people: 90 } as const;
const BOROUGHS: Readonly<Record<string, string>> = { C36005: "Bronx", C36047: "Brooklyn", C36061: "Manhattan", C36081: "Queens", C36085: "Staten Island" };

const fail = (code: string): never => { throw new Error(`DISTRICT_AREAS_ACQUIRE_${code}`); };
const downloads: { url: string; byteSize: number; sha256: string }[] = [];
async function cached(url: string): Promise<Buffer> {
  const path = join(CACHE, basename(new URL(url).pathname));
  if (!existsSync(path)) {
    const response = await fetch(url);
    if (!response.ok || !response.body) fail(`FETCH:${response.status}:${url}`);
    await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(`${path}.part`));
    await rename(`${path}.part`, path);
  }
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(path)) digest.update(chunk as Buffer);
  const bytes = await readFile(path);
  downloads.push({ url, byteSize: bytes.length, sha256: digest.digest("hex") });
  return bytes;
}
const member = (zip: Buffer, wanted: (name: string) => boolean): Buffer => { const files = Object.values(unzipSync(zip, { filter: (file) => wanted(file.name) })); return files.length === 1 ? Buffer.from(files[0]!.buffer, files[0]!.byteOffset, files[0]!.length) : fail("MEMBER"); };
function* linesOf(bytes: Buffer, from = 0, to = bytes.length): Generator<string> {
  for (let at = from; at < to;) { const end = bytes.indexOf(10, at), stop = end < 0 ? to : end; yield bytes.toString("latin1", at, bytes[stop - 1] === 13 ? stop - 1 : stop); at = stop + 1; }
}

/** Block to district for one state at a time, since the whole country does not fit in one map. */
function byState(bytes: Buffer): (fips: string) => Map<string, string> {
  const spans = new Map<string, [number, number][]>();
  let at = bytes.indexOf(10) + 1;
  while (at < bytes.length) {
    const fips = bytes.toString("latin1", at, at + 2);
    // Lines are one length within a state's run, so the end of the run is found by jumping, then stepping back.
    let end = at; const width = bytes.indexOf(10, at) + 1 - at;
    while (end < bytes.length && bytes.toString("latin1", end, end + 2) === fips && bytes[end + width - 1] === 10) end += width;
    if (end === at) fail("LINE_WIDTH");
    spans.set(fips, [...(spans.get(fips) ?? []), [at, end]]);
    at = end;
  }
  return (fips) => {
    const out = new Map<string, string>();
    for (const [from, to] of spans.get(fips) ?? []) for (const line of linesOf(bytes, from, to)) out.set(line.slice(0, 15), line.slice(line.lastIndexOf(",") + 1));
    return out;
  };
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(DISTRICT_AREAS.directory, { recursive: true });
  const [cd, upper, lower] = [byState(member(await cached(LINES.cd.url), (name) => name === LINES.cd.member)), byState(member(await cached(LINES.upper.url), (name) => name === LINES.upper.member)), byState(member(await cached(LINES.lower.url), (name) => name === LINES.lower.member))];
  const names: string[] = [], parts: string[] = [];
  for (const [stateCode, stateName] of Object.entries(US_STATE_NAMES).sort(([left], [right]) => left.localeCompare(right))) {
    const header = member(await cached(redistrictingUrl(stateName, stateCode)), (name) => name.endsWith("geo2020.pl"));
    const known = new Map<string, { name: string; fullName: string; people: number; whole: boolean }>(), sums = new Map<string, number>(), covered = new Map<string, number>();
    let districts: { cd: Map<string, string>; upper: Map<string, string>; lower: Map<string, string> } | null = null, statePeople = 0, fips = "";
    for (const line of linesOf(header)) {
      const cells = line.split("|"), level = cells[AT.level]!;
      if (level === "040" && cells[3] === "00") { fips = cells[AT.geocode]!; statePeople = Number(cells[AT.people]); districts = { cd: cd(fips), upper: upper(fips), lower: lower(fips) }; continue; }
      // A town is counted without the cities in it, and in the town states an unincorporated place only where no town covers it.
      const record = (whole = true) => ({ name: cells[AT.name]!, fullName: cells[AT.fullName]!, people: Number(cells[AT.people]), whole });
      if (level === "050") known.set(`C${cells[AT.geocode]}`, record());
      else if (level === "060") known.set(`T${cells[AT.geocode]}`, record(false));
      else if (level === "160") known.set(`P${cells[AT.geocode]}`, record(cells[AT.placeClass]!.startsWith("C") || !TOWN_STATES.has(stateCode)));
      else if (level === "750") {
        const people = Number(cells[AT.people]);
        if (people === 0) continue;
        const block = cells[AT.geocode]!, place = cells[AT.placeClass]!, county = `C${fips}${cells[AT.county]}`;
        const inPlace = `P${fips}${cells[AT.place]}`, inTown = `T${fips}${cells[AT.county]}${cells[AT.town]}`;
        const community = place.startsWith("C") ? inPlace : TOWN_STATES.has(stateCode) && cells[AT.townClass]!.startsWith("T") ? inTown : place.startsWith("U") ? inPlace : "";
        const key = [stateCode, county, community, districts!.cd.get(block) ?? fail(`BLOCK_CD:${block}`), districts!.upper.get(block) ?? "", districts!.lower.get(block) ?? ""].join("|");
        sums.set(key, (sums.get(key) ?? 0) + people);
        for (const code of [county, community]) if (code) covered.set(code, (covered.get(code) ?? 0) + people);
      }
    }
    const total = [...sums.values()].reduce((sum, people) => sum + people, 0);
    if (total !== statePeople || total === 0) fail(`STATE_PEOPLE:${stateCode}:${total}:${statePeople}`);
    const bases = new Map<string, number>();
    for (const code of covered.keys()) if (code[0] !== "C") { const base = known.get(code)!.name; bases.set(base, (bases.get(base) ?? 0) + 1); }
    for (const [code, people] of [...covered].sort(([left], [right]) => left.localeCompare(right))) {
      const area = known.get(code) ?? fail(`AREA:${code}`);
      if (area.whole && area.people !== people) fail(`AREA_PEOPLE:${code}:${people}:${area.people}`);
      const base = code[0] === "C" ? `${area.fullName}${BOROUGHS[code] && BOROUGHS[code] !== area.name ? ` (${BOROUGHS[code]})` : ""}` : bases.get(area.name)! > 1 ? area.fullName : area.name;
      names.push([code, stateCode, code[0] === "T" && people < area.people ? `${area.fullName}, outside its cities and villages` : base, area.fullName, people].join("|"));
    }
    for (const [key, people] of [...sums].sort(([left], [right]) => left.localeCompare(right))) parts.push(`${key}|${people}`);
    process.stdout.write(`${stateCode} ${statePeople} people, ${covered.size} areas, ${sums.size} parts\n`);
  }

  const namesText = `${[NAMES_HEADER, ...names].join("\n")}\n`, partsText = `${[PARTS_HEADER, ...parts].join("\n")}\n`;
  parseDistrictAreas(namesText, partsText);
  let lock = readSourceLock();
  const save = async (id: string, file: string, bytes: Buffer, kind: string, parentIds: readonly string[]) => {
    await writeFile(`${DISTRICT_AREAS.directory}/${file}`, bytes);
    lock = upsertSourceLockEntry(lock, derivedArtifactEntry({ id, url: kind === "source_manifest" ? `urn:dsa-seats:${id}` : `${DECENNIAL}/`, retainedPath: `${DISTRICT_AREAS.directory}/${file}`, bytes, kind, parentIds }));
  };
  await save(DISTRICT_AREAS.manifestId, "upstream-manifest.json", Buffer.from(`${JSON.stringify({ schema: "census-district-upstream-manifest-v1", downloads: [...downloads].sort((left, right) => left.url.localeCompare(right.url)) })}\n`), "source_manifest", []);
  await save(DISTRICT_AREAS.namesId, "names.psv.gz", gzipSync(Buffer.from(namesText), { level: 9 }), "derived_extract", [DISTRICT_AREAS.manifestId]);
  await save(DISTRICT_AREAS.partsId, "parts.psv.gz", gzipSync(Buffer.from(partsText), { level: 9 }), "derived_extract", [DISTRICT_AREAS.manifestId]);
  writeSourceLock(lock);
  process.stdout.write(`${names.length} areas, ${parts.length} parts\n`);
}

if (require.main === module) main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : "DISTRICT_AREAS_ACQUIRE_FAILED"}\n`); process.exitCode = 1; });
