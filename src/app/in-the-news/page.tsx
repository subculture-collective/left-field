import type { Metadata } from "next";
import Link from "next/link";

import { HeadlineList, papersWords } from "@/components/headlines";
import { fmtCount, Shell } from "@/components/presentational";
import { fmtDay } from "@/lib/dates";
import { findNews, mostCovered, NEWS_FROM, NEWS_OFFICES, NEWS_SORTS, NEWS_STATES, NEWS_THROUGH, NEWS_TOPICS, NEWS_WEEKS, newsMiddle, newsQuerySearch, newsTotals, onTheSpot, parseNewsQuery, sayingGoodbye, type NewsMember, type NewsQuery } from "@/lib/member-news";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";
import type { NewsStory } from "@/rapid-acquisition/member-news";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/in-the-news", "Democrats in the news", "What papers and stations have written since June 2026 about the Democrats who hold a seat in Congress, a statehouse or a governor’s office: who is under investigation, who is leaving and who is getting attention.");

const seatHref = ({ seat }: NewsMember): string => `/priorities/${encodeURIComponent(seat.id)}`;
const about = (one: NewsMember): string => `/in-the-news${newsQuerySearch({ name: one.name, state: one.seat.stateCode })}#list`;
const Member = ({ one }: { one: NewsMember }) => <th scope="row"><Link prefetch={false} href={seatHref(one)}>{one.name}</Link><small>{one.seat.label}</small></th>;
const Headline = ({ story }: { story: NewsStory }) => <td data-label="Headline"><a href={story.u} rel="nofollow">{story.t}</a><small>{fmtDay(story.d)} · {papersWords(story)}</small></td>;
/** "Israel and Gaza, U.S. House, Illinois". */
const asked = ({ about: topic, office, state, name }: NewsQuery): string => [topic && NEWS_TOPICS[topic as keyof typeof NEWS_TOPICS], name && `“${name}”`, office && NEWS_OFFICES[office as keyof typeof NEWS_OFFICES], state && NEWS_STATES.find(([code]) => code === state)?.[1]].filter(Boolean).join(", ");

export default async function InTheNews({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseNewsQuery(params), found = findNews(query), search = newsQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : ""), who = new Map(found.map(({ story, who: people }) => [story, people])), words = asked(query);
  const totals = newsTotals(), spot = onTheSpot(), most = mostCovered("house", 10), top = Math.max(1, ...most.map(({ recent }) => recent)), leaving = sayingGoodbye(12);
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page news-page">
        <header className="tool-hero">
          <p className="eyebrow">PAPERS AND STATIONS · {fmtDay(NEWS_FROM).toUpperCase()} TO {fmtDay(NEWS_THROUGH).toUpperCase()}</p>
          <h1>Democrats in the news</h1>
          <p className="lede">A program reads the headlines of thousands of papers and stations each week and keeps the ones that name a Democrat who holds a seat on this site, or has just won one in Congress or a governorship. {fmtCount(totals.stories)} stories about {fmtCount(totals.people)} people are on file.</p>
        </header>

        <section className="record-section" aria-labelledby="spot">
          <h2 id="spot">Criticized, sued or investigated</h2>
          <p>{fmtCount(spot.length)} members of the U.S. House and state legislatures were on the receiving end of a headline in the {NEWS_WEEKS} weeks to {fmtDay(NEWS_THROUGH)}. For each, this is the headline the most papers ran. A charge or a complaint is not a finding, and this list does not follow what becomes of it.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Members criticized, sued or investigated in a headline">
            <table className="calendar-table money-table news-spot">
              <thead><tr><th scope="col">Member</th><th scope="col">Headline</th><th scope="col">Such stories</th></tr></thead>
              <tbody>{spot.map(({ one, story, count }) => (
                <tr key={one.key}><Member one={one} /><Headline story={story} /><td data-label="Such stories">{fmtCount(count)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="leaving">
          <h2 id="leaving">Leaving, or running for something else</h2>
          <p>The newest story about each of the last {leaving.length} House members and legislators whom papers linked with leaving or another office. Read the story: some only ask the question. <Link href="/open-seats">Open seats</Link> lists the seats that will be open for certain.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Members linked with leaving or another office">
            <table className="calendar-table money-table news-spot">
              <thead><tr><th scope="col">Member</th><th scope="col">Headline</th></tr></thead>
              <tbody>{leaving.map(({ one, story }) => <tr key={one.key}><Member one={one} /><Headline story={story} /></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note"><Link prefetch={false} href="/in-the-news?about=leaving#list">Every story on file about leaving</Link></p>
        </section>

        <section className="record-section" aria-labelledby="most">
          <h2 id="most">House Democrats in the most stories</h2>
          <p>The middle House Democrat was in {fmtCount(newsMiddle("house").middle)} stories in those {NEWS_WEEKS} weeks.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="House Democrats in the most stories">
            <table className="calendar-table money-table news-most">
              <thead><tr><th scope="col">Member</th><th scope="col">Last {NEWS_WEEKS} weeks</th><th scope="col">{NEWS_WEEKS} weeks before</th></tr></thead>
              <tbody>{most.map((one) => (
                <tr key={one.key}>
                  <th scope="row"><Link prefetch={false} href={about(one)}>{one.name}</Link><small>{one.seat.label}</small></th>
                  <td data-label={`Last ${NEWS_WEEKS} weeks`}>{fmtCount(one.recent)}<span className="money-bar" aria-hidden="true"><i style={{ width: `${(one.recent / top) * 100}%` }} /></span></td><td data-label={`${NEWS_WEEKS} weeks before`}>{fmtCount(one.before)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="seat-note"><a href="/in-the-news/coverage.csv" download>Download the counts for everybody as CSV</a></p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Search the stories</h2>
          <form key={search} className="finder-filters" method="get" action="/in-the-news#list">
            <label>Name<input name="name" defaultValue={query.name} maxLength={80} autoComplete="off" /></label>
            <label>About<select name="about" defaultValue={query.about}><option value="">Anything</option>{Object.entries(NEWS_TOPICS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Office<select name="office" defaultValue={query.office}><option value="">Any office</option>{Object.entries(NEWS_OFFICES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{NEWS_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{Object.entries(NEWS_SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions"><button>Show stories</button><Link prefetch={false} href="/in-the-news#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "story" : "stories"}{words && <small> · {words}</small>}</h3>
            {found.length > 0 && <div><a className="button" href={`/in-the-news/stories.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <HeadlineList stories={view.rows.map(({ story }) => story)} who={(story) => who.get(story) ?? []} />
            {view.pageCount > 1 && <nav className="pagination" aria-label="Story pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/in-the-news${newsQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Stories {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/in-the-news${newsQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No story on file matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>The stories come from the <a href="https://www.gdeltproject.org/">GDELT Project</a>, which lists news articles from around the world with their headline, one line of summary, paper and link. It misses many papers, above all small ones and those that keep programs out. So a low count does not mean nobody wrote about somebody.</li>
            <li>We count a story for a member when its headline or summary prints their full name near a word that shows it is them, such as a title, their state or “Congress”. Rules are stricter for legislators and for common names. A program does this, not a person, so some stories are missed and a few are about somebody else with the same name.</li>
            <li>Two headlines count as one story when they name the same member within four days and share most of their words. “And 12 more” counts the other papers on the list that ran it, often from the same news agency.</li>
            <li>A story is about a subject when at least a third of its articles use words for it. “{NEWS_TOPICS.fire}” goes by the headlines alone, and says who was on the receiving end, not whether they deserved it. An arrest at a protest is in there too.</li>
            <li>We leave out sites that copy other papers, press releases, sites that argue for a party or a cause, and the sites Wikipedia’s editors rate as <a href="https://en.wikipedia.org/wiki/Wikipedia:Reliable_sources/Perennial_sources">generally unreliable</a>.</li>
            <li>If a story here is about somebody else, or tagged wrongly, <Link href="/corrections">tell us</Link> and we will take it out.</li>
            <li>For each member we keep the newest stories, the ones the most papers ran and the newest on a few subjects, for six months. The counts take in every story, kept or not. An article a paper lists again weeks later is not counted twice. The list grows every week.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
