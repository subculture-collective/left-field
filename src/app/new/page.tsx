import type { Metadata } from "next";
import Link from "next/link";

import { NewsList } from "@/components/news-list";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { OPEN_SEATS_READ } from "@/lib/open-seats";
import { paginate } from "@/lib/priority-index-view";
import { registrationFiles } from "@/lib/registered-candidates";
import { pageMetadata } from "@/lib/seo";
import { SPECIALS_READ } from "@/lib/special-elections";
import { unionElectionSpan } from "@/lib/union-elections";
import { BIG_WORKPLACE, findNews, NEWS_DAYS, NEWS_KINDS, newsQuerySearch, parseNewsQuery } from "@/lib/whats-new";
import { MEMBER_RECORDS_AS_OF } from "@/rapid-acquisition/member-records";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const feedOf = (search: string): string => `/new/feed.xml${search}`;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = parseNewsQuery(await searchParams), base = pageMetadata("/new", "What’s new", "Seats that just came open, special elections, people who registered to run for Congress, members who signed a bill and workplaces that voted a union in, by state.");
  return { ...base, alternates: { ...base.alternates, types: { "application/atom+xml": [{ url: feedOf(newsQuerySearch(query)), title: "Left Field: what’s new" }] } } };
}

const STATES = Object.entries(US_STATE_NAMES).sort(([, left], [, right]) => left.localeCompare(right));

export default async function WhatsNew({ searchParams }: Props) {
  const params = await searchParams, now = new Date(), query = parseNewsQuery(params), found = findNews(query, now), search = newsQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const read = [["Announced departures", OPEN_SEATS_READ], ["Special elections", SPECIALS_READ], ["Names on bills", MEMBER_RECORDS_AS_OF], ["Registrations for Congress", registrationFiles("9999").at(-1)?.asOf ?? ""], ["Union elections, cases closed through", unionElectionSpan().to]] as const;
  return (
    <Shell>
      <main id="content" className="page finder-page news-page">
        <header className="tool-hero">
          <p className="eyebrow">THE LAST {NEWS_DAYS} DAYS</p>
          <h1>What’s new</h1>
          <p className="lede">Seats that just came open, special elections, people who registered to run for Congress, members who signed a bill and workplaces that voted a union in. Choose your state to follow it.</p>
        </header>

        <form key={search} className="finder-filters" method="get" action="/new">
          <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
          <label>Kind<select name="kind" defaultValue={query.kind}><option value="">Everything</option>{Object.entries(NEWS_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <div className="finder-actions"><button>Show news</button><Link prefetch={false} href="/new">Clear</Link></div>
        </form>

        <div className="finder-count">
          <h2>{fmtCount(found.length)} {found.length === 1 ? "item" : "items"}{query.state && ` in ${US_STATE_NAMES[query.state]}`}</h2>
          <div><a className="button" href={feedOf(search)}>Follow in a feed reader</a></div>
        </div>
        {found.length > 0 ? <>
          <NewsList items={view.rows} byDay />
          {view.pageCount > 1 && <nav className="pagination" aria-label="News pages">
            {view.page > 1 ? <Link prefetch={false} className="button" href={`/new${newsQuerySearch(query, view.page - 1)}`} rel="prev">← Newer</Link> : <span />}
            <p>Items {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
            {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/new${newsQuerySearch(query, view.page + 1)}`} rel="next">Older →</Link> : <span />}
          </nav>}
        </> : <section className="empty"><h2>Nothing in the last {NEWS_DAYS} days.</h2><p>{query.kind ? <Link prefetch={false} href={`/new${newsQuerySearch({ state: query.state })}`}>See every kind of news{query.state && ` in ${US_STATE_NAMES[query.state]}`}</Link> : <Link prefetch={false} href="/new">See every state</Link>}, or follow this list and wait.</p></section>}

        <section className="finder-reading" aria-labelledby="news-reading">
          <h2 id="news-reading">How to read this</h2>
          <ul>
            <li>Each item carries the day it happened or was reported. A registration for Congress carries the day of the first weekly file the person was in, because the Federal Election Commission’s file gives no day.</li>
            <li>Anyone can register to run. Most of these people have raised nothing yet, and registering does not put a name on the ballot. <Link href="/registered">Everyone registered, seat by seat</Link>.</li>
            <li>A name on a bill is support for it and not a vote. <Link href="/congress">All twenty bills and who signed them</Link>.</li>
            <li>With no state chosen, union elections where fewer than {BIG_WORKPLACE} people could vote are left out. Choose a state to see every one. The Labor Board publishes a month’s results some weeks after it ends.</li>
            <li>Results of regular elections, and who filed for state office, are not here.</li>
          </ul>
          <p>Last read: {read.map(([what, day], index) => <span key={what} className="news-read">{index > 0 && "; "}{what.charAt(0).toLowerCase()}{what.slice(1)} {fmtDate(day)}</span>)}.</p>
        </section>
      </main>
    </Shell>
  );
}
