/**
 * Primaries read from Wikipedia where the state's own returns cannot be fetched.
 *
 * New Hampshire's Secretary of State refuses this project's network, and the Internet Archive holds none of the 2026
 * legislative primary counts. It does hold the state's two lists of primary winners. So the votes come from fixed
 * revisions of Wikipedia's pages, and each contest is kept only if
 *
 * - its lines add up to its printed total,
 * - the winners it marks are the winners on the state's list, no more and no fewer, and
 * - it fills as many seats as the district's general election did.
 *
 * The same pages also print the general election; the script counts how many of those lines agree with the official
 * returns, to show how carefully the pages are kept.
 *
 *   npx tsx scripts/build-listed-primaries.ts fetch DIR
 *   npx tsx scripts/build-listed-primaries.ts build DIR
 *
 * DIR must be outside the repository: the state's lists print every winner's home address. Only names are read here,
 * and only the names on Wikipedia's page are written.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { readStateLegislativeGeneralResults } from "../src/rapid-acquisition/state-legislative-general-results";

const OUT = "src/rapid-acquisition/listed-primaries.json";
const AGENT = "left-field-research/1.0";
const PAGES = [
  { office: "state_lower", title: "2026 New Hampshire House of Representatives election", revision: 1392003571 },
  { office: "state_upper", title: "2026 New Hampshire Senate election", revision: 1389327090 },
] as const;
const WINNERS = { Democratic: "https://web.archive.org/web/20261114075313id_/https://mm.nh.gov/files/uploads/sos/docs/2026-sp-winners-democratic.pdf", Republican: "https://web.archive.org/web/20261114075356id_/https://mm.nh.gov/files/uploads/sos/docs/2026-sp-winners-republican.pdf" } as const;
type Party = keyof typeof WINNERS;
type Office = (typeof PAGES)[number]["office"];
const HEADINGS: Readonly<Record<string, Office>> = { "STATE SENATOR": "state_upper", "STATE REPRESENTATIVE": "state_lower" };
const COUNTIES = ["Belknap", "Carroll", "Cheshire", "Coos", "Grafton", "Hillsborough", "Merrimack", "Rockingham", "Strafford", "Sullivan"];
/** The headings that end the legislative part of a county's list. */
const OTHER_OFFICES = /^(?:GOVERNOR|UNITED STATES SENATOR|REPRESENTATIVE IN CONGRESS|EXECUTIVE COUNCILOR|SHERIFF|COUNTY |REGISTER OF )/;

const pageFile = (dir: string, revision: number): string => join(dir, `${revision}.wikitext`);
const winnersFile = (dir: string, party: Party, kind: "pdf" | "txt"): string => join(dir, `winners-${party.toLowerCase()}.${kind}`);

async function fetchAll(dir: string): Promise<void> {
  for (const { revision, title } of PAGES) {
    if (existsSync(pageFile(dir, revision))) continue;
    const answer = await fetch(`https://en.wikipedia.org/w/api.php?action=query&prop=revisions&revids=${revision}&rvprop=ids%7Ccontent&rvslots=main&format=json&formatversion=2`, { headers: { "user-agent": AGENT } });
    const page = ((await answer.json()) as { query: { pages: { title: string; revisions: { revid: number; slots: { main: { content: string } } }[] }[] } }).query.pages[0]!;
    if (page.title !== title || page.revisions[0]!.revid !== revision) throw new Error(`Revision ${revision} is not ${title}`);
    writeFileSync(pageFile(dir, revision), page.revisions[0]!.slots.main.content);
  }
  for (const party of Object.keys(WINNERS) as Party[]) {
    const pdf = winnersFile(dir, party, "pdf");
    // The Internet Archive refuses some networks; a file saved here by hand is used as it is.
    if (!existsSync(pdf)) {
      const answer = await fetch(WINNERS[party], { headers: { "user-agent": AGENT } }), bytes = Buffer.from(await answer.arrayBuffer());
      if (!answer.ok || bytes.subarray(0, 4).toString() !== "%PDF") throw new Error(`HTTP ${answer.status} for ${WINNERS[party]}: save it as ${pdf}`);
      writeFileSync(pdf, bytes);
    }
    execFileSync("pdftotext", ["-layout", pdf, winnersFile(dir, party, "txt")]);
  }
}

/** The state's winners by office and district. Only the first column, the name, leaves this function. */
export function listedWinners(text: string): Map<string, string[]> {
  const winners = new Map<string, string[]>();
  let office: Office | null = null, county = "", district = "", column = 0;
  for (const line of text.replace(/\f/g, "").split("\n")) {
    const words = line.trim();
    if (words === "" || /^PRIMARY ELECTION WINNERS|^OFFICE OF THE SECRETARY|^Page \d/.test(words)) continue;
    if (/^Candidate Name\s+Domicile/.test(words)) { column = line.indexOf("Domicile"); continue; }
    if (HEADINGS[words] || OTHER_OFFICES.test(words)) { office = HEADINGS[words] ?? null; county = ""; district = ""; continue; }
    if (office === null) continue;
    const heading = COUNTIES.find((one) => one.toUpperCase() === words), place = /^District (\d+)$/.exec(words);
    if (heading) { county = heading; district = ""; continue; }
    if (place) { district = place[1]!; continue; }
    const name = line.slice(0, column).trim();
    if (district === "" || name === "") continue;
    const key = `${office}|${office === "state_lower" ? `${county} ` : ""}${district}`;
    winners.set(key, [...(winners.get(key) ?? []), name]);
  }
  return winners;
}

interface Line { readonly name: string; readonly votes: number; readonly winner: boolean }
interface Box { readonly title: string; readonly lines: readonly Line[]; readonly writeIns: number; readonly total: number }
const plain = (text: string): string => text.replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/'{2,}/g, "").replace(/\{\{[^{}]*\}\}/g, "").replace(/[[\]]/g, "").replace(/\((?:incumbent|inc\.?|write-in)\)/gi, "").replace(/<br\s*\/?>/g, "\n").replace(/[ \t]+/g, " ").trim();
const number = (text: string): number => { const digits = text.replace(/[,\s']/g, ""); if (!/^\d+$/.test(digits)) throw new Error(`Not a count: ${text}`); return Number(digits); };

/** Every results table on a page, in order. */
export function boxes(wikitext: string): Box[] {
  return [...wikitext.matchAll(/\{\{\s*Election box begin[^|}]*\|\s*title\s*=([\s\S]*?)\}\}\s*\n([\s\S]*?)\{\{\s*Election box end\s*\}\}/gi)].map(([, title, body]) => {
    const lines: Line[] = []; let writeIns = 0, total = 0;
    for (const [, kind, fields] of body!.replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, "").matchAll(/\{\{\s*Election box ([a-z- ]+?)\s*\n?\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/gi)) {
      const field = (name: string): string => new RegExp(`(?:^|\\|)\\s*${name}\\s*=((?:\\[\\[[^\\]]*\\]\\]|[^|])*)`).exec(fields!)?.[1]?.trim() ?? "";
      if (/^(?:winning )?candidate/i.test(kind!)) lines.push({ name: plain(field("candidate")), votes: number(field("votes")), winner: /^winning/i.test(kind!) });
      else if (/^write-in/i.test(kind!)) writeIns += number(field("votes"));
      else if (/^total/i.test(kind!)) total = number(field("votes"));
    }
    return { title: plain(title!), lines, writeIns, total };
  });
}

/** A page's tables under one kind of title. The House page names the district in each; the Senate page names it in the section's heading, and some of its titles name the wrong one. */
function tables(office: Office, page: string): Box[] {
  const wikitext = page.replace(/\{\{efn\|[^{}]*\}\}/g, "").replace(/Coös/g, "Coos");
  if (office === "state_lower") return boxes(wikitext);
  return wikitext.split(/\n== District (?=\d+ ==)/).slice(1).flatMap((section) => boxes(section).map((box) => ({ ...box, title: `${parseInt(section, 10)} ${/^(?:Democratic|Republican) primary/.exec(box.title)?.[0] ?? "general election"}` })));
}

const letters = (name: string): string[] => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/["“”(][^"“”)]*["“”)]/g, " ").replace(/[.,'’]/g, "").replace(/-/g, " ").split(/\s+/).filter((word) => word.length > 1 && !/^(?:jr|sr|ii|iii|iv)$/.test(word));
/** Same family name and same first letter: enough inside one district's list of winners. */
const same = (left: string, right: string): boolean => { const a = letters(left), b = letters(right); return a.at(-1) === b.at(-1) || (a[0] === b[0] && a.some((word, index) => index > 0 && b.includes(word))); };

function build(dir: string): void {
  const winners = { Democratic: listedWinners(readFileSync(winnersFile(dir, "Democratic", "txt"), "utf8")), Republican: listedWinners(readFileSync(winnersFile(dir, "Republican", "txt"), "utf8")) };
  const generals = new Map(readStateLegislativeGeneralResults().contests.filter((one) => one.stateCode === "NH" && one.cycleYear === 2026 && one.electionKind === "general").map((one) => [`${one.chamber === "upper" ? "state_upper" : "state_lower"}|${one.district}`, one]));
  const kept: unknown[] = [], problems: string[] = []; let agreeing = 0, checked = 0;
  for (const { office, revision } of PAGES) {
    for (const box of tables(office, readFileSync(pageFile(dir, revision), "utf8"))) {
      const place = /^(?:([A-Za-z]+) )?(\d+)(?: floterial)? (Democratic primary|Republican primary|general election(?: \(recount\))?)/i.exec(box.title);
      if (!place) { problems.push(`not read: ${box.title.replace(/\n/g, " / ")}`); continue; }
      const district = office === "state_lower" ? `${place[1]} ${place[2]}` : place[2]!, key = `${office}|${district}`, general = generals.get(key), where = `${district} ${place[3]}`;
      if (!general) { problems.push(`${where}: no general election on file`); continue; }
      if (/^general/i.test(place[3]!)) {
        for (const line of box.lines) { checked += 1; if (general.candidates.some((one) => one.votes === line.votes && same(one.name, line.name))) agreeing += 1; else problems.push(`${where}: ${line.name} ${line.votes} is not in the official returns`); }
        continue;
      }
      const party = place[3]!.split(" ")[0] as Party, seats = Number(/(\d+) to be nominated/.exec(box.title)?.[1] ?? 1), sum = box.lines.reduce((votes, line) => votes + line.votes, box.writeIns), won = box.lines.filter((line) => line.winner).map((line) => line.name), official = winners[party].get(key) ?? [];
      const wrong = [
        ...(sum === box.total ? [] : [`lines add up to ${sum}, not ${box.total}`]), ...(seats === general.seats ? [] : [`${seats} to be nominated for ${general.seats} seats`]),
        ...won.filter((name) => !official.some((other) => same(name, other))).map((name) => `${name} is not on the state's list of winners (${official.join(", ")})`),
        ...official.filter((name) => !won.some((other) => same(name, other))).map((name) => `the state lists ${name} as a winner`),
      ];
      if (wrong.length > 0) { problems.push(`${where}: ${wrong.join("; ")}`); continue; }
      kept.push({ stateCode: "NH", office, district, party, date: "2026-09-08", seats, revision, writeIns: box.writeIns, candidates: box.lines });
    }
  }
  for (const problem of problems) console.log(problem);
  console.log(`${kept.length} primaries kept, ${problems.length} lines above; ${agreeing} of ${checked} general-election lines agree with the official returns`);
  const pages = PAGES.map(({ title, revision }) => ({ title, revision, url: `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(title.replace(/ /g, "_"))}&oldid=${revision}` }));
  const rows = kept.map((one) => `    ${JSON.stringify(one)}`).join(",\n");
  writeFileSync(OUT, `{\n  "license": "CC BY-SA 4.0",\n  "read": "2026-12-24",\n  "pages": ${JSON.stringify(pages)},\n  "winners": ${JSON.stringify(WINNERS)},\n  "primaries": [\n${rows}\n  ]\n}\n`);
}

if (process.argv[1]?.endsWith("build-listed-primaries.ts")) {
  const [command, folder] = process.argv.slice(2);
  if (!folder || resolve(folder).startsWith(`${process.cwd()}/`)) throw new Error("Give a folder outside the repository");
  if (command === "fetch") void fetchAll(folder).catch((error: unknown) => { console.error(error); process.exitCode = 1; });
  else if (command === "build") build(folder);
  else throw new Error("Say fetch or build");
}
