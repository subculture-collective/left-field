/**
 * The seats someone keeps an eye on. The list lives in their own browser; this
 * module has no server data in it, so the page and the server can share it.
 */
export const WATCH_LIMIT = 100;
export const WATCH_KEY = "left-field-seats-v1";

export const STAGES = { watching: "Watching", researching: "Researching", talking: "Talking to a candidate", running: "Someone is running", passed: "Passed on it" } as const;
export type Stage = keyof typeof STAGES;

/** What the site says about a seat today. The same facts are kept as `seen`, so the next visit can say what moved. */
export interface WatchedFacts {
  readonly holder: string;
  readonly party: string;
  readonly nextElection: number | null;
  readonly score: number | null;
  readonly filing: string | null;
  readonly primary: string | null;
  readonly lastPrimary: string | null;
  readonly lastGeneral: string | null;
  /** Null for a state office: each state keeps that list. */
  readonly registered: readonly Readonly<{ name: string; party: string; active: boolean }>[] | null;
  /** Who has said they are running for a state office, "Democratic, running" beside each name. Null where nobody lists them yet. */
  readonly running: readonly Readonly<{ name: string; said: string }>[] | null;
  readonly unionElections: number | null;
  readonly unionWins: number | null;
  /** The last day the site has read the papers for. Headlines after it are news on the next visit. */
  readonly newsThrough: string;
}
export interface Headline { readonly date: string; readonly title: string; readonly url: string; readonly paper: string }
export interface WatchedSeat extends WatchedFacts {
  readonly id: string;
  readonly label: string;
  readonly office: string;
  readonly stateCode: string;
  readonly rank: number | null;
  readonly unscoredReason: string | null;
  readonly filingTime: string | null;
  readonly filingNote: string | null;
  readonly president: string | null;
  /** The newest headlines that name whoever holds the seat or has won it. Null when the site does not follow them. */
  readonly news: Readonly<{ /** Set when they are about somebody who has won the seat and does not hold it yet. */ winner: string | null; stories: number; weeks: number; headlines: readonly Headline[]; all: string }> | null;
}
export interface WatchReply { readonly seats: readonly WatchedSeat[]; readonly unknown: readonly string[]; readonly calendar: string }

export interface KeptSeat { readonly id: string; readonly stage: Stage; readonly next: string; readonly seen: WatchedFacts | null }
export interface WatchList { readonly seats: readonly KeptSeat[] }
export const EMPTY_LIST: WatchList = { seats: [] };

const text = (value: unknown): string => typeof value === "string" ? value.slice(0, 500) : "";
const isFacts = (value: unknown): value is WatchedFacts => value !== null && typeof value === "object" && typeof (value as WatchedFacts).holder === "string" && typeof (value as WatchedFacts).party === "string";
/** Drops what is not a kept seat, repeats, and anything past the limit. Storage and files are both read through here. */
export function cleanList(value: { readonly seats?: unknown }): WatchList {
  const seen = new Set<string>(), seats: KeptSeat[] = [];
  for (const row of Array.isArray(value.seats) ? value.seats as unknown[] : []) {
    const { id, stage, next, seen: facts } = (row ?? {}) as Partial<Record<keyof KeptSeat, unknown>>;
    if (typeof id !== "string" || !/^seat_[a-z0-9_-]{3,120}$/i.test(id) || seen.has(id) || seats.length >= WATCH_LIMIT) continue;
    seen.add(id);
    seats.push({ id, stage: Object.keys(STAGES).find((known): known is Stage => known === stage) ?? "watching", next: text(next), seen: isFacts(facts) ? facts : null });
  }
  return { seats };
}
export const keep = (list: WatchList, ids: readonly string[]): WatchList => cleanList({ seats: [...list.seats, ...ids.map((id): KeptSeat => ({ id, stage: "watching", next: "", seen: null }))] });
export const drop = (list: WatchList, id: string): WatchList => ({ seats: list.seats.filter((seat) => seat.id !== id) });
export const change = (list: WatchList, id: string, patch: Partial<Omit<KeptSeat, "id">>): WatchList => ({ seats: list.seats.map((seat) => seat.id === id ? { ...seat, ...patch } : seat) });

export const listFile = (list: WatchList): string => JSON.stringify({ schema: WATCH_KEY, seats: list.seats }, null, 2);
/** Null when the text is not a saved list. */
export function readListFile(content: string): WatchList | null {
  try { const file = JSON.parse(content) as { schema?: unknown; seats?: unknown } | null; return file?.schema === WATCH_KEY && Array.isArray(file.seats) ? cleanList(file) : null; } catch { return null; }
}
/** What a file says about a seat wins over what the list holds; seats only in the list stay. */
export const mergeLists = (list: WatchList, file: WatchList): WatchList => { const inFile = new Set(file.seats.map(({ id }) => id)); return cleanList({ seats: [...file.seats, ...list.seats.filter(({ id }) => !inFile.has(id))] }); };

export const factsOf = ({ holder, party, nextElection, score, filing, primary, lastPrimary, lastGeneral, registered, running, unionElections, unionWins, newsThrough }: WatchedFacts): WatchedFacts => ({ holder, party, nextElection, score, filing, primary, lastPrimary, lastGeneral, registered, running, unionElections, unionWins, newsThrough });
/**
 * What to keep as last seen. A seat just added starts from today's facts, and so does a kind of fact the site began to
 * show after the last visit; only what changes later is news.
 */
export const firstSeen = (seen: WatchedFacts | null, today: WatchedFacts): WatchedFacts => seen && Object.keys(today).every((key) => key in seen) ? seen : { ...today, ...seen };
/** Headlines from the days since the last visit's reading. */
export const newHeadlines = (before: WatchedFacts, { news }: Pick<WatchedSeat, "news">): readonly Headline[] => before.newsThrough ? (news?.headlines ?? []).filter(({ date }) => date > before.newsThrough) : [];

/** What moved between two readings, in sentences. A fact the first reading did not hold is not called a change unless it is new to the site. */
export function changes(before: WatchedFacts, now: WatchedFacts, day: (date: string) => string): string[] {
  const lines: string[] = [];
  const moved = (name: string, from: string | null, to: string | null): void => {
    if (from === to) return;
    lines.push(from === null ? `${name} set: ${day(to!)}.` : to === null ? `${name} withdrawn; it was ${day(from)}.` : `${name} moved from ${day(from)} to ${day(to)}.`);
  };
  if (before.holder !== now.holder) lines.push(`New holder: ${now.holder} (${now.party}). It was ${before.holder}.`);
  else if (before.party !== now.party) lines.push(`${now.holder} is now listed as ${now.party}; it was ${before.party}.`);
  if (before.nextElection !== now.nextElection && now.nextElection !== null) lines.push(`Next election: ${now.nextElection}${before.nextElection === null ? "" : `, was ${before.nextElection}`}.`);
  moved("Filing deadline", before.filing, now.filing);
  moved("Primary", before.primary, now.primary);
  if (before.registered && now.registered && before.nextElection === now.nextElection) {
    const earlier = new Map(before.registered.map((row) => [row.name, row])), current = new Set(now.registered.map(({ name }) => name));
    for (const row of now.registered) {
      const was = earlier.get(row.name);
      if (!was) lines.push(`${row.name} (${row.party}) registered to run${row.active ? " and reported over $5,000" : ""}.`);
      else if (row.active && !was.active) lines.push(`${row.name} (${row.party}) reported over $5,000.`);
    }
    for (const row of before.registered) if (!current.has(row.name)) lines.push(`${row.name} (${row.party}) is no longer listed as registered.`);
  }
  if (before.running && now.running && before.nextElection === now.nextElection) {
    const earlier = new Map(before.running.map(({ name, said }) => [name, said])), current = new Set(now.running.map(({ name }) => name));
    for (const { name, said } of now.running) if (earlier.get(name) !== said) lines.push(earlier.has(name) ? `${name} is now listed as: ${said}. It was: ${earlier.get(name)}.` : `New in the race: ${name} (${said}).`);
    for (const { name, said } of before.running) if (!current.has(name)) lines.push(`${name} (${said}) is no longer listed.`);
  }
  if (before.lastPrimary !== now.lastPrimary && now.lastPrimary) lines.push(`Last primary now reads: ${now.lastPrimary}.`);
  if (before.lastGeneral !== now.lastGeneral && now.lastGeneral) lines.push(`Last general election now reads: ${now.lastGeneral}.`);
  if (before.unionElections !== null && now.unionElections !== null && now.unionElections > before.unionElections) {
    const more = now.unionElections - before.unionElections, won = Math.max(0, (now.unionWins ?? 0) - (before.unionWins ?? 0));
    lines.push(`${more} more union ${more === 1 ? "election" : "elections"} counted, ${won === 0 ? "none" : won} won.`);
  }
  const score = (value: number | null): string => value === null ? "not scored" : value.toFixed(1);
  if (score(before.score) !== score(now.score)) lines.push(`Priority score: ${score(now.score)}, was ${score(before.score)}.`);
  return lines;
}

/** Nearest filing day first, then seats without one; seats passed on come last. */
export const byFiling = (left: Readonly<{ kept: KeptSeat; now: WatchedSeat }>, right: Readonly<{ kept: KeptSeat; now: WatchedSeat }>): number =>
  Number(left.kept.stage === "passed") - Number(right.kept.stage === "passed") || (left.now.filing ?? `${left.now.nextElection ?? 9999}-99`).localeCompare(right.now.filing ?? `${right.now.nextElection ?? 9999}-99`) || left.now.label.localeCompare(right.now.label, "en-US", { numeric: true });
