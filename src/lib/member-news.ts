import raw from "@/rapid-acquisition/member-news.json";
import { NEWS_SUBJECTS, subjectsOf, type NewsStory, type NewsSubject } from "@/rapid-acquisition/member-news";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { newsRoster } from "./news-roster";
import { toCsv } from "./polling/csv";
import { type SeatFacts } from "./seat-facts";

/**
 * What papers and stations wrote about the Democrats who hold a seat here or won one in Congress or a governorship in November 2026: how many stories
 * name each of them, and the headlines. Filled by scripts/build-member-news.ts from GDELT's Global Article List.
 */
interface File { readonly from: string; readonly through: string; readonly weeks: readonly string[]; readonly counts: Readonly<Record<string, readonly number[]>>; readonly stories: readonly NewsStory[] }
const file = raw as unknown as File;
export const NEWS_FROM = file.from, NEWS_THROUGH = file.through;
/** Counts compare the last 13 weeks with the 13 before. */
export const NEWS_WEEKS = 13;

const OFFICES = { congress: "Congress", house: "U.S. House", senate: "U.S. Senate", governor: "Governor", legislature: "State legislature" } as const;
type Office = Exclude<keyof typeof OFFICES, "congress">;
const officeOf = ({ chamber }: Pick<SeatFacts, "chamber">): Office => chamber === "house" || chamber === "senate" || chamber === "governor" ? chamber : "legislature";
export interface NewsMember { readonly key: string; readonly name: string; readonly seat: SeatFacts; readonly office: Office; /** Won in November 2026 and not in office yet. */ readonly elect: boolean; readonly holds: string | null; /** Stories in the last 13 weeks. */ readonly recent: number; /** And in the 13 before. */ readonly before: number }

const sum = (all: readonly number[]): number => all.reduce((left, right) => left + right, 0);
let members: ReadonlyMap<string, NewsMember> | undefined;
/** Everybody the file follows, by key. Somebody who holds one seat and has won another is filed under the one they won. */
export function newsMembers(): ReadonlyMap<string, NewsMember> {
  if (members) return members;
  const out = new Map<string, NewsMember>();
  for (const { key, name, seat, party, elect, holds } of newsRoster()) {
    if (party === "Republican" || party === "Other" && officeOf(seat) === "legislature") continue;
    const all = file.counts[key] ?? []; out.set(key, { key, name, seat, office: officeOf(seat), elect, holds, recent: sum(all.slice(-NEWS_WEEKS)), before: sum(all.slice(-2 * NEWS_WEEKS, -NEWS_WEEKS)) });
  }
  return (members = out);
}
/** Whoever holds the seat now, and whoever won it, if the file follows them. */
export const newsForSeat = (seat: SeatFacts): readonly NewsMember[] => {
  const all = [...newsMembers().values()], next = all.find((one) => one.elect && one.seat.id === seat.id), holder = all.find((one) => one.holds === seat.id && one !== next);
  return [holder, next].filter((one): one is NewsMember => one !== undefined);
};
const middles = new Map<Office, Readonly<{ middle: number; some: number; of: number }>>();
/** For the Democrats of one office: the middle one's stories in the last 13 weeks, and how many were in any. */
export function newsMiddle(office: Office): Readonly<{ middle: number; some: number; of: number }> {
  const known = middles.get(office); if (known) return known;
  const all = [...newsMembers().values()].filter((one) => one.office === office).map(({ recent }) => recent).sort((left, right) => left - right), out = { middle: all[Math.floor(all.length / 2)] ?? 0, some: all.filter((one) => one > 0).length, of: all.length };
  middles.set(office, out); return out;
}

const byMember = new Map<string, readonly NewsStory[]>();
/** The stories on file that name a member, the newest first, those with the name in the headline before the rest of the same day. */
export function storiesAbout(key: string): readonly NewsStory[] {
  if (byMember.size === 0) { const lists = new Map<string, NewsStory[]>(); for (const story of file.stories) for (const who of [...story.w, ...(story.m ?? [])]) { const list = lists.get(who); if (list) list.push(story); else lists.set(who, [story]); } for (const [who, list] of lists) byMember.set(who, list); }
  return byMember.get(key) ?? [];
}
/** What a seat page shows: the newest headlines that name them, then the ones the most papers ran, then the ones that put them on the spot. */
export function newsDigest(key: string, newest = 5, more = 3): Readonly<{ newest: readonly NewsStory[]; widest: readonly NewsStory[]; fire: readonly NewsStory[] }> {
  const all = storiesAbout(key).filter(({ w }) => w.includes(key)), first = all.slice(0, newest), fire = all.filter((one) => one.f?.includes(key) && !first.includes(one)).slice(0, more);
  return { newest: first, fire, widest: [...all].filter((one) => one.n > 1 && !first.includes(one) && !fire.includes(one)).sort((left, right) => right.n - left.n).slice(0, more) };
}

export const NEWS_OFFICES = OFFICES;
export const NEWS_SORTS = { new: "Newest first", papers: "In the most papers" } as const;
export const NEWS_TOPICS: Readonly<Record<NewsSubject, string>> = NEWS_SUBJECTS;
export const NEWS_STATES = Object.entries(US_STATE_NAMES).sort((left, right) => left[1].localeCompare(right[1]));
export interface NewsQuery { readonly about: string; readonly office: string; readonly state: string; readonly name: string; readonly sort: string }
export function parseNewsQuery(params: Readonly<Record<string, string | string[] | undefined>>): NewsQuery {
  const text = (key: string): string => { const value = params[key]; return typeof value === "string" ? value.trim() : ""; }, one = (key: string, known: object): string => Object.prototype.hasOwnProperty.call(known, text(key)) ? text(key) : "", state = text("state").toUpperCase();
  return { about: one("about", NEWS_TOPICS), office: one("office", OFFICES), state: state in US_STATE_NAMES ? state : "", name: text("name").slice(0, 80), sort: one("sort", NEWS_SORTS) || "new" };
}
export function newsQuerySearch(query: Partial<NewsQuery>, page = 1): string {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "sort" && value === "new")) as [string, string][]); if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
}
const plain = (text: string): string => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export interface FoundStory { readonly story: NewsStory; /** Those the search asked for, or everybody. */ readonly who: readonly NewsMember[] }
export function findNews({ about, office, state, name, sort }: NewsQuery): readonly FoundStory[] {
  const people = newsMembers(), wanted = plain(name).split(" ").filter(Boolean), fits = (one: NewsMember): boolean => (office === "" || one.office === office || office === "congress" && (one.office === "house" || one.office === "senate")) && (state === "" || one.seat.stateCode === state) && wanted.every((word) => ` ${plain(one.name)}`.includes(` ${word}`));
  const out = file.stories.flatMap((story) => {
    if (about !== "" && about !== "fire" && !story.s?.includes(about as NewsSubject)) return [];
    // A name in the summary alone is too thin to list somebody under a subject.
    const who = (about === "fire" ? story.f ?? [] : about === "" ? [...story.w, ...(story.m ?? [])] : story.w).flatMap((key) => people.get(key) ?? []).filter(fits);
    return who.length > 0 ? [{ story, who }] : [];
  });
  return sort === "papers" ? [...out].sort((left, right) => right.story.n - left.story.n || right.story.d.localeCompare(left.story.d)) : out;
}
export const newsCsv = (rows: readonly FoundStory[]): string => toCsv([
  ["date", "headline", "paper", "papers_that_ran_it", "link", "members", "seats", "subjects", "criticized_sued_or_investigated"],
  ...rows.map(({ story, who }) => [story.d, story.t, story.o, story.n, story.u, who.map(({ name }) => name).join("; "), who.map(({ seat }) => seat.label).join("; "), (story.s ?? []).map((one) => NEWS_TOPICS[one]).join("; "), (story.f ?? []).flatMap((key) => newsMembers().get(key)?.name ?? []).join("; ")]),
]);
/** House members and legislators whom a headline of the last 13 weeks put on the receiving end, each with the one the most papers ran, those in the most papers first. Senators and governors are left out: somebody criticizes each of them every week. */
export function onTheSpot(): readonly Readonly<{ one: NewsMember; story: NewsStory; count: number }>[] {
  const since = file.weeks.slice(-NEWS_WEEKS)[0]!, by = new Map<string, NewsStory[]>();
  for (const story of file.stories) if (story.d >= since) for (const key of story.f ?? []) by.set(key, [...(by.get(key) ?? []), story]);
  return [...by].flatMap(([key, all]) => { const one = newsMembers().get(key); return one && (one.office === "house" || one.office === "legislature") ? [{ one, story: [...all].sort((left, right) => right.n - left.n)[0]!, count: all.length }] : []; }).sort((left, right) => right.story.n - left.story.n || right.story.d.localeCompare(left.story.d));
}
/** House members and legislators in a headline about leaving or running for something else, each once with the newest. Not those who have just won their seat, who leave another job for it, and nobody whose seat somebody else has won or who was not on its last ballot. */
export function sayingGoodbye(take: number): readonly Readonly<{ story: NewsStory; one: NewsMember }>[] {
  const won = new Set(newsRoster().flatMap(({ elect, seat }) => elect ? [seat.id] : [])), seen = new Set<string>(), out: { story: NewsStory; one: NewsMember }[] = [];
  for (const story of file.stories) if (story.s?.includes("leaving") && subjectsOf(story.t, "").includes("leaving")) {
    // "Dean considers a challenge to Fetterman" is about Dean.
    const at = ({ name }: NewsMember): number => ` ${plain(story.t)} `.indexOf(` ${plain(name).split(" ").pop()!} `), one = story.w.flatMap((key) => newsMembers().get(key) ?? []).filter((some) => at(some) >= 0).sort((left, right) => at(left) - at(right))[0]; if (!one || out.length >= take || seen.has(one.key) || one.office !== "house" && one.office !== "legislature" || won.has(one.seat.id) || one.seat.general?.year === 2026 && one.seat.general.holderReason !== null) continue;
    seen.add(one.key); out.push({ story, one });
  }
  return out;
}
/** The members of one office with the most stories in the last 13 weeks. */
export const mostCovered = (office: Office, take: number): readonly NewsMember[] => [...newsMembers().values()].filter((one) => one.office === office).sort((left, right) => right.recent - left.recent || left.name.localeCompare(right.name)).slice(0, take);
export const newsCoverageCsv = (): string => toCsv([
  ["name", "seat_id", "seat", "state", "office", "elected_november_2026", `stories_${NEWS_WEEKS}_weeks_to_${NEWS_THROUGH}`, `stories_${NEWS_WEEKS}_weeks_before`],
  ...[...newsMembers().values()].sort((left, right) => right.recent - left.recent || left.key.localeCompare(right.key)).map((one) => [one.name, one.seat.id, one.seat.label, one.seat.stateCode, OFFICES[one.office], one.elect ? "yes" : "no", one.recent, one.before]),
]);
export const newsTotals = (): Readonly<{ stories: number; papers: number; people: number }> => ({ stories: file.stories.length, papers: new Set(file.stories.map(({ o }) => o)).size, people: Object.keys(file.counts).length });
