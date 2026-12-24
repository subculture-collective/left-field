"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { useBriefProgress } from "@/components/brief-notes";
import { useWatchList } from "@/components/keep-seat";
import { downloadText } from "@/components/polling/download";
import { fmtCount, fmtDate } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { byFiling, change, changes, drop, factsOf, firstSeen, listFile, mergeLists, newHeadlines, readListFile, STAGES, type Headline, type KeptSeat, type Stage, type WatchedSeat, type WatchList, type WatchReply } from "@/lib/watch-list";

type Loaded = Readonly<{ asked: string; reply: WatchReply | null }>;
const days = (left: number): string => left < 0 ? "closed" : left === 0 ? "today" : left === 1 ? "tomorrow" : `${fmtCount(left)} days left`;
/** Counted by the reader's own calendar day. */
const daysLeft = (date: string, now: Date): number => Math.round((Date.parse(date) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);

function BriefLink({ seat }: { seat: WatchedSeat }) {
  const { done, total } = useBriefProgress(seat.id);
  return <PrivateLink href={`/priorities/${encodeURIComponent(seat.id)}/brief`}>{done > 0 ? `Brief: ${done} of ${total} written` : "Start a brief"}</PrivateLink>;
}

const FRESH = 3;
function Fresh({ now, headlines }: { now: WatchedSeat; headlines: readonly Headline[] }) {
  return <>{headlines.slice(0, FRESH).map(({ url, title, paper, date }) => <li key={url}>In the news: <a href={url} rel="nofollow">{title}</a> ({paper}, {fmtDate(date)})</li>)}{headlines.length > FRESH && now.news && <li><Link prefetch={false} href={now.news.all}>More headlines about {now.label}</Link></li>}</>;
}

function Row({ kept, now, today, set }: { kept: KeptSeat; now: WatchedSeat; today: Date; set: (next: (list: WatchList) => WatchList) => void }) {
  const news = now.news, newest = news?.headlines[0], seatPage = `/priorities/${encodeURIComponent(now.id)}`, people = now.registered, active = people?.filter((row) => row.active) ?? [];
  return (
    <li>
      <div className="watch-seat">
        <h3><input className="finder-pick" type="checkbox" name="seats" value={now.id} form="compare-mine" aria-label={`Compare ${now.label}`} /><Link prefetch={false} href={seatPage}>{now.label}</Link></h3>
        <p>{now.holder} <span className={`party-letter holder-${now.party[0]}`}>{now.party === "Other" ? "Ind." : now.party[0]}</span></p>
        <p><small>{now.office}{now.nextElection === null ? "" : `, next election ${now.nextElection}`}</small></p>
      </div>
      <dl>
        <div className="watch-when"><dt>File by</dt><dd>{now.filing ? <><strong>{fmtDate(now.filing)}</strong><small>{[now.filingTime, days(daysLeft(now.filing, today))].filter(Boolean).join(", ")}</small>{now.filingNote && <small>{now.filingNote}</small>}</> : "Not set yet"}</dd></div>
        <div><dt>Primary</dt><dd>{now.primary ? fmtDate(now.primary) : "Not set yet"}<small>{now.lastPrimary ? `Last: ${now.lastPrimary}` : "No earlier primary on file"}</small></dd></div>
        <div><dt>{now.running ? "Others running" : "Others registered"}</dt><dd>{now.running ? now.running.length === 0 ? <>Nobody yet<small>That we have found</small></> : <>{fmtCount(now.running.length)}<small>{now.running.slice(0, 3).map(({ name, said }) => `${name} (${said})`).join("; ")}{now.running.length > 3 ? " and others" : ""}</small></> : people === null ? <>Not tracked<small>The state keeps this list</small></> : people.length === 0 ? "Nobody yet" : <>{fmtCount(people.length)}<small>{(active.length > 0 ? active : people).slice(0, 3).map(({ name, party }) => `${name} (${party})`).join(", ")}{active.length > 0 ? ", over $5,000" : people.length > 3 ? " and others" : ""}</small></>}</dd></div>
        <div><dt>Priority</dt><dd>{now.score === null ? <span title={now.unscoredReason ?? undefined}>Not scored</span> : <>{now.score.toFixed(1)}<small>#{fmtCount(now.rank!)}</small></>}</dd></div>
        <div><dt>General, president</dt><dd>{now.lastGeneral ?? "No count on file"}<small>{now.president ?? "No 2024 figure"}</small></dd></div>
        <div><dt>In the news</dt><dd>{news === null ? <>Not followed<small>Only Democrats are</small></> : <><Link prefetch={false} href={news.all}>{news.stories === 0 ? "No story" : `${fmtCount(news.stories)} ${news.stories === 1 ? "story" : "stories"}`} in {news.weeks} weeks</Link>{news.winner && <small>About {news.winner}, who won it in November</small>}{newest && <small>{fmtDate(newest.date)}: <a href={newest.url} rel="nofollow">{newest.title}</a></small>}</>}</dd></div>
      </dl>
      <div className="watch-own">
        <label>Where it stands<select value={kept.stage} onChange={(event) => { const stage = event.target.value as Stage; set((list) => change(list, now.id, { stage })); }}>{Object.entries(STAGES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <label>Next step<input value={kept.next} maxLength={500} autoComplete="off" onChange={(event) => { const next = event.target.value; set((list) => change(list, now.id, { next })); }} /></label>
        <p><BriefLink seat={now} /> <button type="button" onClick={() => set((list) => drop(list, now.id))} aria-label={`Remove ${now.label}`}>Remove</button></p>
      </div>
    </li>
  );
}

export function MySeats() {
  const [list, set] = useWatchList(), asked = list.seats.map(({ id }) => id).sort().join(",");
  const [loaded, setLoaded] = useState<Loaded>({ asked: "", reply: null }), [message, setMessage] = useState(""), picker = useRef<HTMLInputElement>(null);
  const [today] = useState(() => new Date());

  useEffect(() => {
    if (asked === "") return;
    const control = new AbortController();
    fetch("/api/seats", { method: "POST", signal: control.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ seats: asked.split(",") }) })
      .then(async (response) => { if (!response.ok) throw new Error(String(response.status)); return await response.json() as WatchReply; })
      .then((reply) => {
        setLoaded({ asked, reply });
        const facts = new Map(reply.seats.map((seat) => [seat.id, factsOf(seat)]));
        set((current) => {
          const seats = current.seats.map((seat) => { const now = facts.get(seat.id), seen = now ? firstSeen(seat.seen, now) : seat.seen; return seen === seat.seen ? seat : { ...seat, seen }; });
          return seats.some((seat, at) => seat !== current.seats[at]) ? { seats } : current;
        });
      })
      .catch(() => { if (!control.signal.aborted) setLoaded({ asked, reply: null }); });
    return () => control.abort();
  }, [asked, set]);

  const { reply } = loaded;
  const rows = useMemo(() => { const now = new Map((reply?.seats ?? []).map((seat) => [seat.id, seat])); return list.seats.flatMap((kept) => { const seat = now.get(kept.id); return seat ? [{ kept, now: seat }] : []; }).sort(byFiling); }, [list, reply]);
  const news = rows.flatMap(({ kept, now }) => { const lines = kept.seen ? changes(kept.seen, now, fmtDate) : [], headlines = kept.seen ? newHeadlines(kept.seen, now) : []; return lines.length + headlines.length > 0 ? [{ now, lines, headlines }] : []; });
  const gone = (reply?.unknown ?? []).filter((id) => list.seats.some((seat) => seat.id === id)), next = rows.find(({ kept, now }) => kept.stage !== "passed" && now.filing !== null && daysLeft(now.filing, today) >= 0);

  async function open(file: File | undefined): Promise<void> {
    if (!file) return;
    const read = readListFile(await file.text());
    if (!read) { setMessage("That file is not a saved list of seats."); return; }
    set((current) => mergeLists(current, read));
    setMessage(`Opened: ${read.seats.length} ${read.seats.length === 1 ? "seat" : "seats"}.`);
  }
  const tools = (
    <div className="watch-bar">
      {rows.length > 0 && <><button className="button" form="compare-mine">Compare ticked seats</button><button type="button" onClick={() => reply && downloadText("left-field-my-seats.ics", reply.calendar, "text/calendar")}>Put the dates in my calendar</button><button type="button" onClick={() => { downloadText("left-field-my-seats.json", listFile(list), "application/json"); setMessage("Saved to your downloads."); }}>Save the list to a file</button></>}
      <button type="button" onClick={() => picker.current?.click()}>Open a saved list</button>
      <input ref={picker} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Open a saved list" onChange={(event) => { void open(event.target.files?.[0]); event.target.value = ""; }} />
      <p role="status">{message}</p>
    </div>
  );

  if (list.seats.length === 0) return (
    <section className="watch-empty" aria-labelledby="watch-empty">
      <h2 id="watch-empty">No seats yet</h2>
      <p>Search for one above, press “Keep this seat” on a seat’s page, or tick seats in the <Link prefetch={false} href="/find">seat finder</Link> and keep them together.</p>
      {tools}
    </section>
  );
  return (
    <>
      {loaded.asked === "" ? <p role="status">Reading today’s record for {list.seats.length === 1 ? "your seat" : `your ${list.seats.length} seats`}…</p>
        : !reply ? <p className="seat-gap" role="alert">The site did not answer, so today’s facts are missing. Your list is safe in this browser. Reload the page to try again.</p>
        : (
          <>
            <section className="watch-news" aria-labelledby="watch-news">
              <h2 id="watch-news">{news.length === 0 ? "Nothing has changed since you last looked" : `What changed in ${news.length} ${news.length === 1 ? "seat" : "seats"}`}</h2>
              {news.length > 0 && <><dl>{news.map(({ now, lines, headlines }) => <div key={now.id}><dt><Link prefetch={false} href={`/priorities/${encodeURIComponent(now.id)}`}>{now.label}</Link></dt><dd><ul>{lines.map((line) => <li key={line}>{line}</li>)}<Fresh now={now} headlines={headlines} /></ul></dd></div>)}</dl><button type="button" className="button" onClick={() => { const facts = new Map(rows.map(({ now }) => [now.id, factsOf(now)])); set((current) => ({ seats: current.seats.map((seat) => ({ ...seat, seen: facts.get(seat.id) ?? seat.seen })) })); }}>I have read these</button></>}
              {next && <p>Next to close: <strong>{next.now.label}</strong>, {fmtDate(next.now.filing)} ({days(daysLeft(next.now.filing!, today))}).</p>}
            </section>
            <section aria-labelledby="watch-title">
              <h2 id="watch-title">{fmtCount(rows.length)} {rows.length === 1 ? "seat" : "seats"}, first to file at the top</h2>
              {tools}
              <form id="compare-mine" action="/compare" />
              <ol className="watch-list">{rows.map(({ kept, now }) => <Row key={kept.id} kept={kept} now={now} today={today} set={set} />)}</ol>
              {gone.length > 0 && <p className="seat-gap">{gone.length === 1 ? "One seat on your list is" : `${gone.length} seats on your list are`} no longer in the record, usually because its district was redrawn or renamed. <button type="button" onClick={() => set((current) => gone.reduce(drop, current))}>Remove {gone.length === 1 ? "it" : "them"}</button></p>}
            </section>
          </>
        )}
    </>
  );
}
