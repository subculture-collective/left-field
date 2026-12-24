/**
 * What papers wrote about every Democrat who holds or has won a seat on this site, a week at a time.
 *
 *     npx tsx scripts/build-member-news.ts              # add the weeks that ended since the last run
 *     npx tsx scripts/build-member-news.ts --weeks 28   # start over with this many weeks (about 25 GB to read)
 *     npx tsx scripts/build-member-news.ts --cache DIR  # read DIR/YYYYMMDD.gz where it exists
 *     npx tsx scripts/build-member-news.ts --report F   # also write the new stories somebody has to read to F
 *
 * Reads GDELT's Global Article List, one small file a minute, and writes src/rapid-acquisition/member-news.json. The
 * rules for matching a name and tagging a story are in src/rapid-acquisition/member-news.ts. Only headlines, links,
 * dates and counts are kept. See docs/data/member-news.md.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

import { isFederal, newsRoster } from "@/lib/news-roster";
import { holderPersonId } from "@/lib/seat-facts";
import { nicknamesFor, normalizeName } from "@/rapid-acquisition/holder-name-match";
import { addArticle, type Article, capStories, isCopy, newsIndex, type NewsPerson, type NewsStory, peopleIn } from "@/rapid-acquisition/member-news";

const OUT = "src/rapid-acquisition/member-news.json", LIST = "https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal", DAY = 86_400_000, KEEP_WEEKS = 53, AT_ONCE = 24;

interface CongressName { readonly first: string; readonly last: string; readonly nickname?: string }
function congressNames(): ReadonlyMap<string, CongressName> {
  const folder = "data/source/rapid/congress", file = readdirSync(folder).filter((name) => /^legislators-current-\d{8}\.json$/.test(name)).sort().at(-1)!;
  return new Map((JSON.parse(readFileSync(`${folder}/${file}`, "utf8")) as readonly { id: { bioguide: string }; name: CongressName }[]).map(({ id, name }) => [id.bioguide, name]));
}
/** Full names a paper may print. Members of Congress and governors also go by the usual short names; a legislator only by the roster's. */
export function namesFor(name: string, federal: boolean, person?: CongressName): Readonly<{ variants: readonly string[]; family: string }> {
  const nick = /[“"(]([^”")]+)[”")]/.exec(name)?.[1], bare = name.replace(/[“"(][^”")]+[”")]/g, " ").replace(/,? (?:Jr|Sr|II|III|IV)\.?$/i, "").trim();
  const plain = normalizeName(bare).split(" "), first = plain[0]!, hyphened = /-/.test(bare.split(/\s+/).at(-1)!) ? normalizeName(bare.split(/\s+/).at(-1)!) : null;
  const family = person ? normalizeName(person.last) : hyphened ?? (plain.length > 1 ? plain.at(-1)! : "");
  if (!family) return { variants: [], family: "" };
  const initials = /^((?:[A-Z]\.\s?){2,})/.exec(name)?.[1]?.replace(/[^A-Z]/g, "").toLowerCase();
  const givens = new Set([first, ...[nick, initials, person?.first, person?.nickname].flatMap((one) => one ? [normalizeName(one)] : [])].filter((one) => one.length > 1));
  if (federal) for (const given of [...givens]) for (const other of nicknamesFor(given)) givens.add(other);
  return { family, variants: [...new Set([plain.join(" "), `${first} ${plain.slice(1).filter((part) => part.length > 1).join(" ")}`, ...[...givens].map((given) => `${given} ${family}`)])].filter((one) => /^\S+(?: \S+){1,3}$/.test(one)) };
}
/** Everybody who holds or has won a seat on this site. Republicans are here only so that a shared name is known to be shared. */
export function newsPeople(): readonly NewsPerson[] {
  const congress = congressNames();
  return newsRoster().flatMap(({ key, name, seat, party, elect }) => {
    const federal = isFederal(seat), { variants, family } = namesFor(name, federal, elect ? undefined : congress.get(holderPersonId(seat.id) ?? ""));
    return variants.length === 0 ? [] : [{ key, name, state: seat.stateCode, family, federal, chamber: federal ? seat.chamber as "house" | "senate" | "governor" : "legislature" as const, democratic: party === "Democratic" || party === "Other" && federal, variants }];
  });
}

/** English articles in one of the list's files, without sites that copy, make up news or argue for a side. */
export function articlesIn(bytes: Buffer): Article[] {
  const out: Article[] = [], all = gunzipSync(bytes, { maxOutputLength: 2 ** 31 }); let from = 0;
  while (from < all.length) {
    let to = all.indexOf(10, from); if (to < 0) to = all.length; const line = all.toString("utf8", from, to); from = to + 1;
    if (!line.includes('"lang": "en"') || line.includes("kreatio")) continue; // Kreatio runs hundreds of made-up "Sun" and "Star" papers.
    try { const row = JSON.parse(line) as { date: string; url: string; domain: string; title?: string; desc?: string }; if (!isCopy(row.domain)) out.push({ date: row.date.slice(0, 10), url: row.url, domain: row.domain, title: row.title ?? "", summary: row.desc ?? "" }); } catch { /* a line cut short */ }
  }
  return out;
}
async function minute(stamp: string): Promise<Buffer | null> {
  for (let turn = 0; turn < 5; turn += 1) {
    try { const answer = await fetch(`${LIST}/${stamp}00.gal.json.gz`, { signal: AbortSignal.timeout(60_000) }); if (answer.status === 404) return null; if (answer.ok) return Buffer.from(await answer.arrayBuffer()); } catch { /* try again */ }
    await new Promise((wait) => setTimeout(wait, 2_000 * (turn + 1)));
  }
  throw new Error(`GDELT did not answer for ${stamp}`);
}
/** Everything the list holds for one day. Most minutes have no file, which is normal; a day without any is not. */
async function day(date: string, cache: string | null): Promise<readonly Buffer[]> {
  const compact = date.replace(/-/g, ""); if (cache && existsSync(`${cache}/${compact}.gz`)) return [readFileSync(`${cache}/${compact}.gz`)];
  const stamps = Array.from({ length: 1440 }, (_, at) => `${compact}${String(Math.floor(at / 60)).padStart(2, "0")}${String(at % 60).padStart(2, "0")}`), out: (Buffer | null)[] = new Array(1440).fill(null); let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (next < stamps.length) { const at = next++; out[at] = await minute(stamps[at]!); } }));
  const files = out.filter((one): one is Buffer => one !== null); if (files.length < 40) throw new Error(`GDELT has only ${files.length} files for ${date}`);
  return files;
}

export interface MemberNewsFile { source: string; from: string; through: string; weeks: string[]; counts: Record<string, number[]>; stories: NewsStory[] }
const iso = (time: number): string => new Date(time).toISOString().slice(0, 10);
/** The last Sunday that is over everywhere. */
export const lastWeekEnd = (now: number): string => iso(now - ((new Date(now).getUTCDay() || 7) * DAY));

export function fileText({ stories, counts, ...head }: MemberNewsFile): string {
  return `{\n${Object.entries(head).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(",\n")},\n"counts": {\n${Object.keys(counts).sort().map((key) => `${JSON.stringify(key)}: ${JSON.stringify(counts[key])}`).join(",\n")}\n},\n"stories": [\n${stories.map((one) => JSON.stringify(one)).join(",\n")}\n]\n}\n`;
}

async function main(): Promise<void> {
  const option = (name: string): string | null => { const at = process.argv.indexOf(name); return at < 0 ? null : process.argv[at + 1]!; };
  const cache = option("--cache"), fresh = option("--weeks"), report = option("--report"), through = lastWeekEnd(Date.now());
  const before: MemberNewsFile = fresh === null ? JSON.parse(readFileSync(OUT, "utf8")) as MemberNewsFile : { source: "GDELT Project, Global Article List", from: iso(Date.parse(through) - (Number(fresh) * 7 - 1) * DAY), through: iso(Date.parse(through) - Number(fresh) * 7 * DAY), weeks: [], counts: {}, stories: [] };
  const file = await build(before, through, async (date) => (await day(date, cache)).flatMap((bytes) => articlesIn(bytes)));
  writeFileSync(OUT, fileText(file)); if (report !== null) writeFileSync(report, toRead(file.stories, before.through));
}
/** The stories after `since` that put somebody on the receiving end, for whoever reviews the week. In a code block, so that nothing a paper wrote is markup or a mention. */
export function toRead(stories: readonly NewsStory[], since: string): string {
  const rows = stories.flatMap(({ d, f, t, o, n }) => d > since && f ? [`${d}  ${f.join(", ")}\n    ${t.replace(/[`\s]+/g, " ")} (${o}${n > 1 ? `, ${n} papers` : ""})`] : []);
  return `### News: who is criticized, sued or investigated\n\n${rows.length === 0 ? "Nobody in the new weeks." : `Check that each headline is about that person and puts them on the receiving end. If not, delete the story's line in \`${OUT}\`.\n\n\`\`\`text\n${rows.join("\n")}\n\`\`\``}\n`;
}
/** The file as it was, with every day through `through` added. It trims after each week, so that a year read at once gives the same file as a year read week by week. */
export async function build(before: MemberNewsFile, through: string, articlesOf: (date: string) => Promise<readonly Article[]>): Promise<MemberNewsFile> {
  const people = newsPeople(), index = newsIndex(people), weeks = [...before.weeks], counts = new Map(Object.entries(before.counts).map(([key, all]) => [key, [...all]]));
  // Oldest first, which is the order addArticle looks in, and as copies, which know no more than the file does.
  const trimmed = (all: readonly NewsStory[], end: string): NewsStory[] => capStories(all, end).reverse().map((one) => ({ ...one }));
  let stories = trimmed(before.stories, before.through);
  for (let time = Date.parse(before.through) + DAY; time <= Date.parse(through); time += DAY) {
    const date = iso(time); if (new Date(time).getUTCDay() === 1) weeks.push(date);
    let read = 0, kept = 0;
    for (const article of await articlesOf(date)) {
      read += 1; const who = peopleIn(index, article).filter(({ person }) => people[person]!.democratic); if (who.length === 0) continue;
      kept += 1; for (const person of addArticle(stories, { ...article, date }, who.map(({ person: at, ...rest }) => ({ ...rest, person: people[at]! })))) {
        const all = counts.get(person) ?? []; while (all.length < weeks.length) all.push(0); all[weeks.length - 1]! += 1; counts.set(person, all);
      }
    }
    console.log(`${date}: ${read} articles, ${kept} about a Democrat here, ${stories.length} stories`);
    if (new Date(time).getUTCDay() === 0) stories = trimmed(stories, date);
  }
  const drop = Math.max(0, weeks.length - KEEP_WEEKS);
  for (const [key, all] of counts) { while (all.length < weeks.length) all.push(0); all.splice(0, drop); if (all.every((one) => one === 0)) counts.delete(key); }
  weeks.splice(0, drop);
  console.log(`${weeks.length} weeks through ${through}, ${counts.size} people`);
  return { ...before, from: before.from < weeks[0]! ? weeks[0]! : before.from, through, weeks, counts: Object.fromEntries(counts), stories: capStories(stories, through) };
}
if (process.argv[1]?.endsWith("build-member-news.ts")) void main();
