/**
 * What campaigns spent in contested Democratic primaries for state legislatures, beside the votes.
 *
 *     npx tsx scripts/build-legislative-primary-costs.ts fetch DIR
 *     npx tsx scripts/build-legislative-primary-costs.ts build DIR
 *
 * Writes src/rapid-acquisition/legislative-primary-costs.json. Massachusetts only, 2020 to 2026: totals from the Office of
 * Campaign and Political Finance's race reports for the calendar year, votes from the Secretary of the Commonwealth's
 * election statistics.
 *
 * Hawaii and Washington publish the same totals but forbid commercial use of them (HRS 11-344; the condition of release on
 * data.wa.gov/d/3h9x-7bvm, under RCW 42.56.070). Left Field also offers paid research, so neither is used unless a lawyer
 * says it may be; see issue #103. Check a state's rule before adding it here.
 *
 * Only names, districts and totals are asked for. The service also holds addresses and donors: never add those columns. DIR
 * is any folder outside the repository; delete it to read the sources afresh.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { seatFacts, type SeatFacts } from "@/lib/seat-facts";

const YEARS = [2020, 2022, 2024, 2026] as const, OUT = "src/rapid-acquisition/legislative-primary-costs.json";
const OCPF = (year: number, group: string): string => `https://api.ocpf.us/reports/legislative/race/depository/${year}?displayGroup=${group}`;
const STATS = (office: number, stage: string): string => `https://electionstats.state.ma.us/elections/search/year_from:2016/year_to:2026/office_id:${office}/stage:${stage}`;
const SOURCES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(YEARS.flatMap((year) => ["House", "Senate"].map((group) => [`ma-${group}-${year}.json`, OCPF(year, group)]))),
  ...Object.fromEntries([8, 9].flatMap((office) => ["Democratic", "General"].map((stage) => [`ma-${office}-${stage}.html`, STATS(office, stage)]))),
};

async function fetchAll(folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  for (const [name, url] of Object.entries(SOURCES)) {
    if (existsSync(`${folder}/${name}`)) continue;
    const answer = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (generic research client)" } });
    if (!answer.ok) throw new Error(`${answer.status} ${name}`);
    writeFileSync(`${folder}/${name}`, await answer.text());
    console.log(name);
  }
}

// ---- names ----
/** The last word of the family name, and every first name given: "Kuulei (Kiana) Keawekane" is Kuulei or Kiana. */
function person(name: string): Readonly<{ last: string; words: readonly string[]; first: readonly string[] }> {
  const plain = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[ʻ'’]/g, ""), nick = [...plain.matchAll(/[("“]([a-z]+)[)"”]/g)].map((match) => match[1]!);
  const bare = plain.replace(/\([^)]*\)|["“][^"”]*["”]/g, " ").replace(/[^a-z\s,-]/g, " ").replace(/-/g, " "), [family, given] = bare.includes(",") ? bare.split(",", 2) as [string, string] : ["", bare];
  const all = `${given} ${family}`.trim().split(/\s+/);
  return { last: all.at(-1)!, words: all, first: [all[0]!, ...nick] };
}
/** 3 for the same first and last name, 2 where one first name starts the other, 1 for the last name alone. */
function likeness(left: string, right: string): number {
  const [a, b] = [person(left), person(right)];
  if (a.last !== b.last && !(a.words.length > 2 && b.words.slice(1).includes(a.last)) && !(b.words.length > 2 && a.words.slice(1).includes(b.last))) return 0;
  return a.first.some((one) => b.first.includes(one)) ? 3 : a.first.some((one) => b.first.some((other) => one.slice(0, 3) === other.slice(0, 3))) ? 2 : 1;
}
const district = (name: string): string => name.toLowerCase().replace(/&/g, "and").replace(/\bfirst\b/g, "1st").replace(/\bsecond\b/g, "2nd").replace(/\bthird\b/g, "3rd").replace(/\bfourth\b/g, "4th").replace(/\bfifth\b/g, "5th").replace(/[^a-z0-9]+/g, " ").trim();
const best = <T,>(name: string, rows: readonly T[], nameOf: (row: T) => string, least = 1): T | undefined => {
  const ranked = rows.map((row) => ({ row, score: likeness(name, nameOf(row)) })).filter(({ score }) => score >= least).sort((left, right) => right.score - left.score);
  return ranked.length > 0 && (ranked.length === 1 || ranked[0]!.score > ranked[1]!.score) ? ranked[0]!.row : undefined;
};

// ---- the Secretary of the Commonwealth's pages ----
interface Contest { readonly year: number; readonly district: string; readonly special: boolean; readonly people: readonly Readonly<{ name: string; votes: number }>[] }
const text = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&#0?39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();
function contestsOf(html: string): readonly Contest[] {
  return html.split(/<tr[^>]*id="election-id-\d+"/).slice(1).flatMap((part) => {
    const cells = [...part.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) => text(match[1]!)), year = Number(cells[0]), stage = cells[3] ?? "";
    const people = [...part.matchAll(/<tr[^>]*>\s*<td[^>]*class="[^"]*candidate[^"]*"[^>]*>([\s\S]*?)<\/tr>/g)].flatMap((match) => { const line = text(match[1]!), found = /^(.*?)\s+(?:\([^)]*\)\s*)?([\d,]+)\s+[\d.]+%/.exec(line); return found && !/^(?:all others|blanks|total)/i.test(found[1]!) ? [{ name: found[1]!, votes: Number(found[2]!.replace(/,/g, "")) }] : []; });
    return Number.isInteger(year) && cells[2] ? [{ year, district: district(cells[2]), special: /special/i.test(stage), people }] : [];
  });
}

interface Race { readonly year: number; readonly state: string; readonly chamber: "state_house" | "state_senate"; readonly district: string; readonly seat?: string; /** A sitting member was on the ballot. */ readonly held?: true; readonly people: readonly (readonly [name: string, votes: number, spent: number | null, member?: 1])[] }
const read = (folder: string, name: string): string => readFileSync(`${folder}/${name}`, "utf8");

function build(folder: string): void {
  const seats = seatFacts().filter(({ chamber }) => chamber === "state_house" || chamber === "state_senate"), races: Race[] = [], notes: string[] = [];
  const seatOf = (state: string, chamber: string, name: string): SeatFacts | undefined => seats.find((seat) => seat.stateCode === state && seat.chamber === chamber && district(seat.label.replace(/^\w+ (?:House|Senate) /, "")) === name);
  const accounts: { seat: string; name: string; party: string | null; raised: number | null; spent: number; left: number | null }[] = [];

  // Massachusetts
  for (const [office, group, chamber] of [[8, "House", "state_house"], [9, "Senate", "state_senate"]] as const) {
    const primaries = contestsOf(read(folder, `ma-${office}-Democratic.html`)), generals = contestsOf(read(folder, `ma-${office}-General.html`));
    for (const year of YEARS) {
      type Row = { filerName: string; officeSought: string; receiptsYtdNumeric: number; expendituresYtdNumeric: number; currentCashOnHandNumeric: number; partyAffiliation: string | null };
      const rows = JSON.parse(read(folder, `ma-${group}-${year}.json`)) as readonly Row[];
      // Whoever won the last regular general, or a special since, was the member on primary day.
      const members = generals.filter((one) => one.year === year - 2 || one.special && (one.year === year - 1 || one.year === year)).map((one) => one.people[0]?.name).filter((name): name is string => name !== undefined);
      for (const race of primaries.filter((one) => one.year === year && !one.special && one.people.length > 1)) {
        const here = rows.filter((row) => district(row.officeSought) === race.district), pool = here.length > 0 ? here : rows;
        const people = race.people.map(({ name, votes }) => { const row = best(name, pool, (one) => one.filerName, here.length > 0 ? 1 : 2) ?? best(name, rows, (one) => one.filerName, 3); return [name, votes, row ? Math.round(row.expendituresYtdNumeric) : null, ...(members.some((member) => likeness(member, name) >= 2) ? [1 as const] : [])] as unknown as Race["people"][number]; });
        races.push({ year, state: "MA", chamber, district: race.district, ...(year === 2026 && seatOf("MA", chamber, race.district) ? { seat: seatOf("MA", chamber, race.district)!.id } : {}), ...(people.some((one) => one[3]) ? { held: true as const } : {}), people });
      }
      if (year === 2026) for (const row of rows) { const seat = seatOf("MA", chamber, district(row.officeSought)); if (seat) accounts.push({ seat: seat.id, name: row.filerName, party: row.partyAffiliation, raised: Math.round(row.receiptsYtdNumeric), spent: Math.round(row.expendituresYtdNumeric), left: Math.round(row.currentCashOnHandNumeric) }); else notes.push(`MA ${row.officeSought}`); }
    }
  }

  const sorted = races.sort((left, right) => left.state.localeCompare(right.state) || left.year - right.year || left.chamber.localeCompare(right.chamber) || left.district.localeCompare(right.district, "en", { numeric: true }));
  writeFileSync(OUT, `{\n"readOn": "${new Date().toISOString().slice(0, 10)}",\n"races": [\n${sorted.map((one) => JSON.stringify(one)).join(",\n")}\n],\n"accounts": [\n${accounts.sort((left, right) => left.seat.localeCompare(right.seat) || right.spent - left.spent).map((one) => JSON.stringify(one)).join(",\n")}\n]\n}\n`);
  for (const state of ["MA"]) for (const year of YEARS) { const ours = races.filter((one) => one.state === state && one.year === year); if (ours.length > 0) console.log(state, year, ours.length, "contested,", ours.filter(({ held }) => held).length, "with a member,", ours.filter(({ people }) => people[0]![2] !== null && people[1]![2] !== null).length, "with money for the first two"); }
  console.log(accounts.length, "accounts on", new Set(accounts.map(({ seat }) => seat)).size, "seats; not placed:", notes.length, [...new Set(notes)].slice(0, 12));
  console.log("no money found:", races.flatMap((one) => one.people.slice(0, 2).filter(([, , spent]) => spent === null).map(([name]) => `${one.state} ${one.year} ${one.district}: ${name}`)));
}
const [command, folder] = process.argv.slice(2);
if (command === "fetch" && folder) void fetchAll(folder); else if (command === "build" && folder) build(folder); else throw new Error("fetch DIR or build DIR");
