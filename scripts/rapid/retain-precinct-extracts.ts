import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { gzipSync } from "node:zlib";

import { readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { EXTRACT_COLUMNS, extractOffice, PRECINCT_EXTRACTS, type PrecinctExtract } from "@/rapid-acquisition/precinct-extracts";
import { isCandidateRow } from "@/rapid-acquisition/precinct-vote-allocation";
import { parseDelimited } from "@/lib/polling/csv";

/**
 * Downloads the precinct returns that MIT's files leave out and keeps their
 * president, governor and legislative rows.
 *
 *   npx tsx scripts/rapid/retain-precinct-extracts.ts [--only <id>]
 */
const root = process.cwd(), only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : undefined;
const clean = (value: string): string => value.replace(/\s+/g, " ").trim();
const get = async (url: string): Promise<Response> => {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { "User-Agent": "precinct-returns-reader" } }).catch(() => null);
    if (response?.ok) return response;
    if (attempt === 4) throw new Error(`DOWNLOAD:${response?.status}:${url}`);
    await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
  }
};

/** North Carolina's statewide file is 400 MB with a row for each way of voting, so it is read as a stream and added up. */
async function northCarolina(extract: PrecinctExtract): Promise<{ lines: string[]; notes: string }> {
  const digest = createHash("sha256"), sums = new Map<string, number>(), body = Readable.fromWeb((await get(extract.url)).body as never);
  body.on("data", (chunk: Buffer) => digest.update(chunk));
  body.setEncoding("latin1");
  let at: Record<string, number> | null = null;
  for await (const line of createInterface({ input: body, crlfDelay: Infinity })) {
    const cells = line.split("\t");
    if (!at) { at = Object.fromEntries(cells.map((name, index) => [name.trim(), index])); continue; }
    const cell = (name: string): string => clean(cells[at![name]!] ?? "");
    if (!extractOffice(cell("contest_title")) || !["STD", "WRI"].includes(cell("result_type_lbl")) || !(Number(cell("vote_ct")) > 0)) continue;
    const code = cell("precinct_code"), name = cell("precinct_name"), precinct = !name || name === code ? code : name.includes(code) ? name : `${code} ${name}`;
    const key = [cell("county"), precinct, cell("contest_title"), "", cell("candidate_party_lbl"), cell("candidate_name")].join("\t");
    sums.set(key, (sums.get(key) ?? 0) + Number(cell("vote_ct")));
  }
  return { lines: [...sums].map(([key, votes]) => `${key}\t${votes}`), notes: `Official state file. President, US House and legislature rows, each candidate's ways of voting added together, from the published text file (SHA-256 ${digest.digest("hex")}).` };
}

async function openElections(extract: PrecinctExtract, files: NonNullable<PrecinctExtract["files"]>): Promise<{ lines: string[]; notes: string }> {
  const tree = await (await get(`https://api.github.com/repos/${files.repository}/git/trees/${files.commit}?recursive=1`)).json() as { tree: { path: string }[] };
  const paths = tree.tree.map((item) => item.path).filter((path) => new RegExp(files.pattern).test(path)).sort(), lines: string[] = [], digest = createHash("sha256");
  for (const path of paths) {
    const text = await (await get(`https://raw.githubusercontent.com/${files.repository}/${files.commit}/${path.split("/").map(encodeURIComponent).join("/")}`)).text();
    digest.update(text);
    const [head, ...rows] = parseDelimited(text, ","), names = head!.map((name) => clean(name.replace(/^\uFEFF/, "")));
    for (const row of rows) {
      const cell = (name: string): string => clean(row[names.indexOf(name)] ?? "");
      if (!extractOffice(cell("office")) || !isCandidateRow(cell("candidate"))) continue;
      const votes = cell("votes") || String(names.slice(Math.max(names.indexOf("candidate"), names.indexOf("party")) + 1).reduce((sum, name) => sum + Number(cell(name).replace(/,/g, "") || 0), 0));
      if (votes !== "0") lines.push([cell("county"), cell("precinct"), cell("office"), cell("district"), cell("party"), cell("candidate"), votes].join("\t"));
    }
  }
  return { lines, notes: `President, governor and legislature rows from ${paths.length} ${paths.length === 1 ? "file" : "files"} at the commit in the address (SHA-256 of them joined ${digest.digest("hex")}). No licence file in the repository; OpenElections' MIT terms cover its software only. Used only to see which district a precinct votes in.` };
}

async function main(): Promise<void> {
  for (const extract of PRECINCT_EXTRACTS.filter((item) => !only || item.id === only)) {
    const { lines, notes } = extract.files ? await openElections(extract, extract.files) : await northCarolina(extract);
    const bytes = gzipSync(`${[EXTRACT_COLUMNS.join("\t"), ...lines.sort()].join("\n")}\n`, { level: 9 }), path = join(root, extract.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
    writeSourceLock(upsertSourceLockEntry(readSourceLock(root), {
      id: extract.id, url: extract.url, retainedPath: extract.path, retainedStatus: "retained", byteSize: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), kind: "source", parentIds: [],
      license: "unknown", licenseEvidence: { url: extract.files ? `https://github.com/${extract.files.repository}` : extract.url, scope: "dataset", reviewedAt: new Date().toISOString().slice(0, 10), notes },
    }), root);
    console.log(extract.id, lines.length, "rows", bytes.length, "bytes");
  }
}
main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
