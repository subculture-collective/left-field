/**
 * Who holds office as a member or endorsee of the Democratic Socialists of America.
 *
 *     npx tsx scripts/build-dsa-officeholders.ts fetch DIR
 *     npx tsx scripts/build-dsa-officeholders.ts build DIR
 *
 * Writes src/rapid-acquisition/dsa-officeholders.json from Wikipedia's list of DSA public officeholders (CC BY-SA 4.0): the
 * people in Congress and state legislatures, matched to seats, and the mayors, councils and county boards, matched to places.
 * It keeps who will hold each office once everybody elected in 2026 is sworn in. A legislator matched to no seat, or to a seat
 * the record gives to somebody else, is printed and left out. Rows Wikipedia marks as needing a source are left out too.
 * DIR is any folder outside the repository.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { areaLabel, searchAreas } from "@/lib/district-areas";
import { nextHolder } from "@/lib/next-holder";
import { seatFacts, type SeatFacts } from "@/lib/seat-facts";
import type { Area } from "@/rapid-acquisition/district-areas";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

const TITLE = "List_of_Democratic_Socialists_of_America_public_officeholders", OUT = "src/rapid-acquisition/dsa-officeholders.json", API = "https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=ids%7Ctimestamp%7Ccontent&rvslots=main&format=json&formatversion=2&titles=";
interface Page { readonly revid: number; readonly timestamp: string; readonly slots: { readonly main: { readonly content: string } } }

async function fetchPage(folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  const answer = await fetch(`${API}${TITLE}`, { headers: { "User-Agent": "seat-research/1.0" } });
  if (!answer.ok) throw new Error(`${answer.status} ${TITLE}`);
  const page = ((await answer.json()) as { query: { pages: { revisions: Page[] }[] } }).query.pages[0]!.revisions[0]!;
  writeFileSync(`${folder}/page.json`, JSON.stringify({ ...page, readOn: new Date().toISOString().slice(0, 10) }));
  console.log("revision", page.revid, page.timestamp);
}

/** What a reader sees of one cell: links by their label, sorted names in order, no notes, references or flags. */
const plain = (cell: string): string => cell
  .replace(/\{\{sortname\|([^|}]*)\|([^|}]*)[^}]*\}\}/gi, "$1 $2").replace(/\{\{flag(?:icon)?\|([^|}]*)[^}]*\}\}(?:\s*\[\[[^\]]*\]\])?/gi, "$1")
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\{\{[^}]*\}\}/g, "").replace(/'{2,}/g, "").replace(/\s+/g, " ").trim();
interface Row { readonly cells: readonly string[]; readonly raw: readonly string[]; readonly elected: boolean }
function table(text: string, heading: string): readonly Row[] {
  const from = text.indexOf(`===${heading}===`); if (from < 0) throw new Error(`no section ${heading}`);
  const section = text.slice(from), end = section.search(/\n====Former/);
  return section.slice(0, end).split(/\n====/).slice(1).flatMap((part) => {
    const elected = part.startsWith("Elected"), body = part.slice(part.indexOf("{|"), part.lastIndexOf("|}"));
    return body.split(/\n\|-[^\n]*/).slice(2).flatMap((row) => { const raw = row.split(/\n\s*\|(?!\|)/).slice(1); return raw.length >= 6 && !/citation needed/i.test(row) ? [{ raw, cells: raw.map(plain), elected }] : []; });
  });
}

const STATE = new Map(Object.entries(US_STATE_NAMES).map(([code, name]) => [name.toLowerCase(), code])), codeOf = (name: string): string => STATE.get(name.replace(/ \(U\.S\. state\)/, "").toLowerCase()) ?? (/columbia/i.test(name) ? "DC" : "");
const letters = (value: string): string => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const WORDS: Readonly<Record<string, string>> = { first: "1", second: "2", third: "3", fourth: "4", fifth: "5" };
/** "2nd Middlesex", "Second Middlesex" and "Middlesex 2" are one district. */
const district = (value: string): string => letters(value).replace(/\b(\d+)(?:st|nd|rd|th)\b/g, "$1").split(" ").map((word) => WORDS[word] ?? word).filter((word) => !["seat", "position", "district"].includes(word)).sort().join(" ");
const same = (one: string, two: string): boolean => { const left = letters(one).split(" ").filter((word) => !["jr", "sr", "ii", "iii"].includes(word)), right = ` ${letters(two)} `; return right.includes(` ${left[left.length - 1]!} `) && (right.includes(` ${left[0]!} `) || right.trim()[0] === left[0]![0]); };
/** Districts Wikipedia's table numbers wrongly, by the member's name. Chávez has held New Mexico's 26th since 2023. */
const FIXED: Readonly<Record<string, string>> = { "Eleanor Chávez": "26" };
/** The county, or else the city or town, of that name. Two New York towns are called Brighton, so the link's county decides. */
function placeFor(cell: string, state: string, county: boolean): Area | null {
  const town = plain(cell).replace(/, D\.C\.$/, "").replace(/^New York City$/, "New York"), link = /\[\[([^\]|]*)/.exec(cell)?.[1] ?? "", inCounty = /, ([^,]+ County),/.exec(link)?.[1], name = (area: Area): string => letters(/\(([^)]+)\)/.exec(area.name)?.[1]?.replace("balance", "") || area.name.replace(/ (?:city|town|Town|village|township)\b.*$/, "").replace(/-Davidson metropolitan.*$/, ""));
  const found = searchAreas(`${town}, ${state}`, 40).filter((area) => county ? area.code[0] === "C" && letters(area.name).replace(/ county$/, "") === letters(town).replace(/ county$/, "") : area.code[0] !== "C" && name(area) === letters(town));
  return (inCounty ? found.find((area) => areaLabel(area).includes(inCounty)) : found.find((area) => area.code[0] === "P") ?? found[0]) ?? null;
}
/** What the notes column says: a member, somebody DSA endorsed, or both. A past or refused endorsement is not one. */
const standing = (note: string): Readonly<{ member: boolean; endorsed: boolean }> => ({ member: /(?<!former )\bmember\b/i.test(note), endorsed: /endors/i.test(note) && !/not endorsed|former endorsee|previous/i.test(note) });

function build(folder: string): void {
  const page = JSON.parse(readFileSync(`${folder}/page.json`, "utf8")) as Page & { readOn: string };
  const text = page.slots.main.content.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>/]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "").replace(/\{\{efn\|(?:[^{}]|\{\{[^}]*\}\})*\}\}/g, "");
  const seats = seatFacts(), legislators: { seat: string; name: string; member: boolean; endorsed: boolean; oneOf?: number }[] = [], waiting: { name: string; member: boolean; endorsed: boolean; about: string; empty: readonly SeatFacts[]; seats: number }[] = [], locals: { area: string; name: string; office: string; elected: boolean }[] = [];
  const add = (row: Row, chamber: SeatFacts["chamber"], state: string, where: string, until: string, note: string): void => {
    const name = row.cells[0]!, about = `${name}, ${state} ${chamber} ${where}`, asked = FIXED[name] ?? where.replace(/-Seat [AB]$/, "");
    if (!row.elected && until === "2027") return;
    const { member, endorsed } = standing(note);
    if (!member && !endorsed) { console.log("neither now:", about, "|", note); return; }
    const inDistrict = seats.filter((seat) => seat.stateCode === state && seat.chamber === chamber && (chamber === "house" ? Number(seat.label.split("-")[1]) === Number(/-(\d+)[^-]*$/.exec(where)?.[1]) : district(seat.label.replace(/^[A-Z]{2} (?:House|Senate|Assembly|Legislature) /, "").replace(/ \(.*\)$/, "")) === district(asked)));
    const named = inDistrict.filter((seat) => { const next = nextHolder(seat).name; return next !== null && same(name, next); });
    if (named.length === 1) { if (!legislators.some((one) => one.seat === named[0]!.id)) legislators.push({ seat: named[0]!.id, name, member, endorsed }); return; }
    // The record names no winner where several people won a district's seats at once. Where as many of these people won as seats changed hands, each gets one.
    const empty = inDistrict.filter((seat) => { const next = nextHolder(seat); return next.isNew && next.name === null; });
    if (row.elected && empty.length > 0) { waiting.push({ name, member, endorsed, about, empty, seats: inDistrict.length }); return; }
    console.log("unmatched:", about, "|", row.elected ? "elected" : "current", "|", inDistrict.map((seat) => `${seat.label} ${seat.holder} -> ${nextHolder(seat).name}`).join("; ") || "no such district");
  };
  for (const row of table(text, "United States House of Representatives")) add(row, "house", codeOf(row.cells[1]!), row.cells[2]!, row.cells[4]!, row.cells[5]!);
  for (const [heading, chamber] of [["Upper and unicameral houses", "state_senate"], ["Lower houses", "state_house"]] as const) for (const row of table(text, heading)) add(row, chamber, codeOf(row.cells[1]!), row.cells[3]!, row.cells[5]!, row.cells[6] ?? "");

  for (const [key, group] of waiting.reduce((all, one) => all.set(one.empty[0]!.id, [...(all.get(one.empty[0]!.id) ?? []), one]), new Map<string, typeof waiting>())) {
    if (group.length === group[0]!.empty.length) group.forEach(({ name, member, endorsed, empty, seats: many }, at) => legislators.push({ seat: empty[at]!.id, name, member, endorsed, ...(empty.length > 1 ? { oneOf: many } : {}) }));
    else console.log("left out, more than one seat changed hands:", key, group.map(({ about }) => about).join("; "));
  }

  const mayors = table(text, "Mayors and county executives").map((row) => ({ row, office: row.cells[3]!, end: row.cells[5]! })), councils = table(text, "City councils and county commissions (or equivalent)").map((row) => ({ row, office: `${row.cells[3]!}${/at.large/i.test(row.cells[4]!) || !row.cells[4] ? "" : `, ${/^\d/.test(row.cells[4]!) && !/district|ward/i.test(row.cells[4]!) ? `${row.cells[4]!} district` : row.cells[4]!.replace(/ (?:District|Ward)$/, (word) => word.toLowerCase())}`}`, end: "" }));
  const all = [...mayors, ...councils], next = new Set(all.filter(({ row }) => row.elected).map(({ row }) => row.cells[0]!)), replaced = new Set(mayors.filter(({ row }) => row.elected).map(({ row }) => row.cells[1]!));
  for (const { row, office, end } of all) {
    const name = row.cells[0]!, state = codeOf(row.cells[2]!), council = state === "DC" && /council/i.test(office) ? seats.filter((seat) => seat.stateCode === "DC" && nextHolder(seat).name !== null && same(name, nextHolder(seat).name!)) : [];
    if (!row.elected && (next.has(name) || (end === "2027" && replaced.has(row.cells[1]!)))) continue;
    if (legislators.some((one) => one.name === name)) continue;
    // The council of the District has seats of its own here. Its table carries no notes, so what it says of a member is only that they are on the list.
    if (council.length === 1) { legislators.push({ seat: council[0]!.id, name, member: false, endorsed: false }); continue; }
    const area = placeFor(row.raw[1]!, state, /County/.test(`${row.cells[1]} ${office}`));
    if (!area) { console.log("no place:", name, row.cells[1], state, office); continue; }
    locals.push({ area: area.code, name, office: office[0]!.toUpperCase() + office.slice(1).replace(/ (Council|Supervisors?|Aldermen|Commission|Legislature|Clerk|Board)/g, (word) => word.toLowerCase()), elected: row.elected });
  }
  const order = new Intl.Collator("en-US", { numeric: true }).compare;
  legislators.sort((left, right) => order(left.seat, right.seat)); locals.sort((left, right) => order(left.area, right.area) || order(left.name, right.name));
  writeFileSync(OUT, `{\n"readOn": "${page.readOn}",\n"revision": ${page.revid},\n"url": "https://en.wikipedia.org/wiki/${TITLE}",\n"seats": [\n${legislators.map((one) => JSON.stringify(one)).join(",\n")}\n],\n"local": [\n${locals.map((one) => JSON.stringify(one)).join(",\n")}\n]\n}\n`);
  console.log(legislators.length, "seats,", locals.length, "local offices");
}

const [command, folder] = process.argv.slice(2);
if (command === "fetch" && folder) void fetchPage(folder); else if (command === "build" && folder && existsSync(`${folder}/page.json`)) build(folder); else { console.error("fetch DIR, then build DIR"); process.exitCode = 1; }
