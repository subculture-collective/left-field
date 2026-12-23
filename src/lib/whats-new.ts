import { MEMBER_RECORD_ISSUES } from "@/rapid-acquisition/member-records";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { leavingCongress, recordForSeat, signedSince } from "./congress-record";
import { fmtDay } from "./dates";
import { openSeats } from "./open-seats";
import { registrationChanges, registrationFiles, type RegisteredCandidate } from "./registered-candidates";
import { seatFacts, type SeatFacts } from "./seat-facts";
import { seatQuerySearch } from "./seat-finder";
import { holderSentence, listed } from "./seat-words";
import { specialElections } from "./special-elections";
import { NO_FAMILY, unionElections, unionQuerySearch, type PlacedElection } from "./union-elections";

/**
 * What changed lately, from the dated records other pages show in full. Every
 * item carries the day of the event it reports, except a registration for
 * Congress: the Commission's file gives no day, so it carries the day of the
 * first file the person was in.
 */
export const NEWS_KINDS = { open: "Seat opening", special: "Special election", signed: "Signed a bill", registered: "Registered to run", union: "Union won" } as const;
export type NewsKind = keyof typeof NEWS_KINDS;
export interface NewsItem {
  readonly id: string; readonly date: string; readonly kind: NewsKind; readonly stateCode: string;
  readonly title: string; readonly text: string; readonly href: string;
  /** Another page that takes the news further. */
  readonly also: Readonly<{ label: string; href: string }> | null;
  readonly source: Readonly<{ label: string; url: string }> | null;
  /** Shown only once a state is chosen. */
  readonly small: boolean;
  /** Items alike on one day share a line in the national list; this says which ones and how each reads there. */
  readonly crowd: Readonly<{ key: string; who: string }> | null;
}

export const NEWS_DAYS = 60;
/** Fewer voters than this and a union election is left to the state's own list. */
export const BIG_WORKPLACE = 100;
const ORDER = Object.keys(NEWS_KINDS) as NewsKind[];
const seatHref = (seat: SeatFacts): string => `/priorities/${encodeURIComponent(seat.id)}`;
const sentence = (text: string): string => /[.!?]$/.test(text) ? text : `${text}.`;
const bare = { also: null, source: null, small: false, crowd: null } as const;

const leaving = (from: string): NewsItem[] => openSeats().flatMap((one): NewsItem[] => one.announced === null || one.announced < from ? [] : [{
  ...bare, id: `open-${one.seat.id}-${one.announced}`, date: one.announced, kind: "open", stateCode: one.seat.stateCode, title: one.seat.label,
  text: `${sentence(holderSentence(one.seat.holder, one.why))} The seat will be open in ${one.year}.`, href: seatHref(one.seat), source: one.source,
}]);

const specials = (from: string, now: Date): NewsItem[] => specialElections(now).flatMap((race): NewsItem[] => {
  const date = race.source?.date;
  if (!date || date < from) return [];
  const days = [race.filingDeadline && `file by ${fmtDay(race.filingDeadline)}`, race.date ? `the election is ${fmtDay(race.date)}` : "the election has no date yet"].filter(Boolean).join("; ");
  return [{ ...bare, id: `special-${race.id}-${date}`, date, kind: "special", stateCode: race.stateCode, title: race.office, text: `${sentence(holderSentence(race.holder, race.why))} ${days.charAt(0).toUpperCase()}${days.slice(1)}.`, href: `/special-elections#${race.id}`, source: race.source && { label: race.source.publisher, url: race.source.url } }];
});

const signed = (from: string): NewsItem[] => seatFacts().flatMap((seat): NewsItem[] => {
  const found = recordForSeat(seat);
  if (!found) return [];
  const days = new Map<string, string[]>();
  for (const issue of MEMBER_RECORD_ISSUES) { const date = signedSince(found.record, issue.id); if (date && date >= from) days.set(date, [...(days.get(date) ?? []), issue.name]); }
  return [...days].map(([date, bills]) => ({
    ...bare, id: `signed-${seat.id}-${date}`, date, kind: "signed", stateCode: seat.stateCode, title: `${seat.holder} (${seat.label})`,
    text: `Signed on: ${listed(bills)}.${leavingCongress(seat) ? " Leaves Congress in January." : ""}`, href: seatHref(seat), crowd: { key: `signed ${date} ${bills.join()}`, who: `${seat.holder} (${seat.label})` },
  }));
});

const person = ({ name, party }: RegisteredCandidate): string => `${name} (${party})`;
function registered(from: string): NewsItem[] {
  const files = registrationFiles(from);
  return seatFacts().flatMap((seat) => registrationChanges(seat, files).filter(({ asOf }) => asOf >= from).flatMap(({ asOf, registered: added, passed }): NewsItem[] => {
    const base = { ...bare, date: asOf, kind: "registered", stateCode: seat.stateCode, title: seat.label, href: seatHref(seat) } as const, holder = added.find(({ standing }) => standing === "holder"), others = added.filter((one) => one !== holder);
    const text = [holder && `${holder.name}, who holds the seat, registered to run again.`, others.length > 0 && `${listed(others.map(person))} registered to run in ${seat.nextElection}.`].filter(Boolean).join(" ");
    return [
      ...(passed.length > 0 ? [{ ...base, id: `passed-${seat.id}-${asOf}`, text: `${listed(passed.map(person))} passed $5,000 raised or spent, the point at which the Federal Election Commission counts someone as a candidate.` }] : []),
      ...(added.length > 0 ? [{ ...base, id: `registered-${seat.id}-${asOf}`, text, crowd: { key: `registered ${asOf}`, who: `${seat.label}: ${listed([...(holder ? [`${holder.name}, who holds the seat`] : []), ...others.map(person)])}` } }] : []),
    ];
  }));
}

/** The national union, or the local's own name where the group is several unions together. */
const unionName = ({ union, family }: PlacedElection): string => family === NO_FAMILY || family.endsWith("unions") ? union.replace(/ *\([^)]*\)/g, "").replace(/, (?:AFL-CIO|CLC|affiliated with)\b.*$/i, "") : family.replace(/ \(.*\)$/, "");
const unions = (from: string): NewsItem[] => unionElections().filter(({ closed, won }) => won && closed >= from).sort((left, right) => right.eligible - left.eligible).map((row) => {
  const votes = `${row.votesFor.toLocaleString("en-US")} to ${row.votesAgainst.toLocaleString("en-US")}`;
  return {
    id: `union-${row.caseNumber}-${row.closed}`, date: row.closed, kind: "union" as const, stateCode: row.stateCode, title: row.employer,
    text: sentence(`Workers in ${row.city} voted ${votes} ${row.kind === "RD" ? "to keep" : "for"} ${unionName(row)}`), href: `/unions${unionQuerySearch({ q: row.employer.slice(0, 80), state: row.stateCode })}`,
    also: row.place ? { label: `Seats ${row.city} votes for`, href: `/find${seatQuerySearch({ area: row.place.code })}` } : null, source: null, small: row.eligible < BIG_WORKPLACE, crowd: null,
  };
});

const back = (now: Date, days: number): string => new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
let cached: { readonly day: string; readonly items: readonly NewsItem[] } | undefined;
/** Everything dated in the last 60 days, the newest first. */
export function whatsNew(now = new Date()): readonly NewsItem[] {
  const day = back(now, 0), from = back(now, NEWS_DAYS);
  if (cached?.day === day) return cached.items;
  const items = [...leaving(from), ...specials(from, now), ...signed(from), ...registered(from), ...unions(from)].filter(({ date }) => date <= day)
    .sort((left, right) => right.date.localeCompare(left.date) || ORDER.indexOf(left.kind) - ORDER.indexOf(right.kind) || (left.kind === "union" ? 0 : left.title.localeCompare(right.title, "en", { numeric: true })));
  cached = { day, items };
  return items;
}

export interface NewsQuery { readonly state: string; readonly kind: "" | NewsKind }
export function parseNewsQuery(params: Readonly<Record<string, string | string[] | undefined>>): NewsQuery {
  const text = (name: string): string => { const value = params[name]; return typeof value === "string" ? value.trim() : ""; };
  const state = text("state").toUpperCase(), kind = text("kind");
  return { state: Object.keys(US_STATE_NAMES).includes(state) ? state : "", kind: ORDER.find((one) => one === kind) ?? "" };
}
export function newsQuerySearch(query: Partial<NewsQuery>, page = 1): string {
  const out = new URLSearchParams();
  if (query.state) out.set("state", query.state);
  if (query.kind) out.set("kind", query.kind);
  if (page > 1) out.set("page", String(page));
  return out.size ? `?${out}` : "";
}
const CROWD = 3;
/** Members who signed one bill on one day, and the seats with someone new in one file, share a line once there are three. */
function together(items: readonly NewsItem[]): readonly NewsItem[] {
  const groups = new Map<string, NewsItem[]>();
  for (const item of items) if (item.crowd) groups.set(item.crowd.key, [...(groups.get(item.crowd.key) ?? []), item]);
  return items.flatMap((item): NewsItem[] => {
    const group = item.crowd ? groups.get(item.crowd.key)! : [], who = group.map(({ crowd }) => crowd!.who);
    if (group.length < CROWD) return [item];
    if (group[0] !== item) return [];
    const shared = { ...item, id: `${item.kind}-${item.date}-${group.length}-${item.id}`, stateCode: "" };
    return [item.kind === "signed" ? { ...shared, title: `${group.length} members of Congress`, text: `${item.text} They are ${listed(who)}.`, href: "/congress" } : { ...shared, title: `${group.length} seats in Congress`, text: `Someone new registered to run. ${who.join("; ")}.`, href: "/registered" }];
  });
}
export function findNews(query: NewsQuery, now = new Date()): readonly NewsItem[] {
  const found = whatsNew(now).filter((item) => (query.state ? item.stateCode === query.state : !item.small) && (!query.kind || item.kind === query.kind));
  return query.state ? found : together(found);
}

/** The few to put on another page: the newest of each kind before a second of any. */
export function latest(items: readonly NewsItem[], most: number): readonly NewsItem[] {
  const seen = new Map<NewsKind, number>();
  const placed = items.map((item, at) => { const turn = seen.get(item.kind) ?? 0; seen.set(item.kind, turn + 1); return { item, at, turn }; });
  return placed.sort((left, right) => left.turn - right.turn || left.at - right.at).slice(0, most).sort((left, right) => left.at - right.at).map(({ item }) => item);
}

const xml = (text: string): string => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FEED_LENGTH = 100;
/** The same list as an Atom feed, for a feed reader or anything else that watches for changes. */
export function newsFeed(query: NewsQuery, origin: string, now = new Date()): string {
  const items = findNews(query, now).slice(0, FEED_LENGTH), search = newsQuerySearch(query), name = ["Left Field", query.state && US_STATE_NAMES[query.state], query.kind ? NEWS_KINDS[query.kind].toLowerCase() : "what’s new"].filter(Boolean).join(": "), at = (date: string): string => `${date}T00:00:00Z`;
  return [
    '<?xml version="1.0" encoding="utf-8"?>', '<feed xmlns="http://www.w3.org/2005/Atom">',
    `<title>${xml(name)}</title>`, `<id>${xml(`${origin}/new${search}`)}</id>`, `<updated>${at(items[0]?.date ?? back(now, 0))}</updated>`, "<author><name>Left Field</name></author>",
    `<link rel="self" type="application/atom+xml" href="${xml(`${origin}/new/feed.xml${search}`)}"/>`, `<link rel="alternate" type="text/html" href="${xml(`${origin}/new${search}`)}"/>`,
    ...items.map((item) => `<entry><title>${xml(`${NEWS_KINDS[item.kind]}: ${item.title}`)}</title><id>${xml(`${origin}/new#${item.id}`)}</id><updated>${at(item.date)}</updated><link rel="alternate" type="text/html" href="${xml(`${origin}${item.href}`)}"/><category term="${item.kind}"/><content type="text">${xml(item.text)}</content></entry>`),
    "</feed>", "",
  ].join("\n");
}
