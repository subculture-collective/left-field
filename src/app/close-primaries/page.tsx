import type { Metadata } from "next";
import Link from "next/link";

import { cameIn, RaceNotes, votesApart } from "@/components/close-primary";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { CLOSE_BELOW, CLOSE_CHECKED_ON, CLOSE_SORTS, CLOSE_WHO, closePrimaries, closeQuerySearch, closeStates, findClosePrimaries, parseCloseQuery, SAFE_FOR_HARRIS, SAFE_LEAD, type ClosePrimary } from "@/lib/close-primaries";
import { generalWords, presidentWords } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/close-primaries", "Safe seats with a close primary", "Democrats in safe state legislative seats who won their 2026 primary with under 60% of the vote: by how many votes, over whom, who backed the runner-up and when the seat is next up.");

function Row({ one }: { one: ClosePrimary }) {
  const { seat, next, runoff, checked } = one;
  return (
    <tr id={seat.id}>
      <th scope="row"><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><small>{seat.holder}</small></th>
      <td data-label="Apart"><strong>{votesApart(one)}</strong><small>of {fmtCount(runoff ? runoff.holder.votes + runoff.next.votes : one.votes)} cast</small></td>
      <td data-label="2026 primary">{one.share.toFixed(1)}% to {next.name}’s {one.nextShare.toFixed(1)}%{one.running > 2 && `, ${one.running} running`}{runoff && <small>Runoff: {fmtCount(runoff.holder.votes)} to {runoff.next.name}’s {fmtCount(runoff.next.votes)}</small>}</td>
      <td data-label="The district">{seat.general ? generalWords(seat.general) : "No general election on record"}<small>{seat.president ? `${presidentWords(seat.president)} for president` : "No vote for president by district"}</small></td>
      <td className="close-notes" data-label="What we found">{checked ? <><p>{cameIn(checked)}{checked.sinceUrl && <> <a href={checked.sinceUrl}>Source<span className="sr-only"> for {seat.holder}’s time in office</span></a></>}</p><RaceNotes one={one} /></> : <p>Not read about yet.</p>}<p className="close-next">{seat.nextElection ? `Next up in ${seat.nextElection}.` : ""}</p></td>
    </tr>
  );
}

export default async function ClosePrimaries({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseCloseQuery(params), found = findClosePrimaries(query), search = closeQuerySearch(query), all = closePrimaries();
  const members = all.filter(({ checked }) => checked?.member), few = members.filter(({ lead }) => lead < 500), soon = all.filter(({ seat }) => seat.nextElection === 2028), backed = all.filter(({ checked }) => (checked?.backers.length ?? 0) > 0);
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">STATE LEGISLATURES · 2026 DEMOCRATIC PRIMARIES · {fmtCount(all.length)} SEATS</p>
          <h1>Safe seats with a close primary</h1>
          <p className="lede">{fmtCount(all.length)} Democrats hold safe state legislative seats after winning a 2026 primary with less than {CLOSE_BELOW}% of the vote. {members.length > 0 && <>{fmtCount(members.length)} were already the member, and {fmtCount(few.length)} of those won by fewer than 500 votes. </>}{fmtCount(soon.length)} of the seats are up again in 2028.</p>
        </header>

        <section className="record-section" aria-labelledby="means">
          <h2 id="means">What a close primary tells you</h2>
          <p>Where somebody was already the member, it tells you how many primary voters wanted someone else, and how many votes short that person was. Where the member is new, it tells you the party was split over them. It does not tell you either will lose. In our own test of earlier years, 36% of legislators who had been challenged faced another challenger the next time, against 15% of those who had not. Few of either lost: 3% and 2%.</p>
          <p>One of six national groups on the left backed the runner-up in {fmtCount(backed.length)} of these {fmtCount(all.length)} races, as far as we could find. For who else to ask, see <Link href="/endorsements">whose endorsement goes with winning</Link> and <Link href="/unions">who organizes there</Link>.</p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">The seats</h2>
          <form key={search} className="finder-filters" method="get" action="/close-primaries#list">
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{closeStates().map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Who won<select name="who" defaultValue={query.who}><option value="">Everyone</option>{Object.entries(CLOSE_WHO).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{Object.entries(CLOSE_SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions"><button>Show seats</button><Link prefetch={false} href="/close-primaries#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "seat" : "seats"}</h3>
            {found.length > 0 && <div><a className="button" href={`/close-primaries/seats.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Safe seats won with under 60% of the primary">
              <table className="calendar-table money-table close-table">
                <thead><tr><th scope="col">Seat</th><th scope="col">Apart</th><th scope="col">2026 primary</th><th scope="col">The district</th><th scope="col">What we found</th></tr></thead>
                <tbody>{found.map((one) => <Row key={one.seat.id} one={one} />)}</tbody>
              </table>
            </div>
          ) : <p className="seat-gap">No seat here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>A seat is here if a Democrat holds it, one seat was filled, the holder won a contested Democratic primary in 2026 with less than {CLOSE_BELOW}% of the first round, and the last general election was won by {SAFE_LEAD} points or more, or had no Republican. Without a Republican that election says little, so a district Harris lost in 2024, or won by less than {SAFE_FOR_HARRIS} points, is left out. California, Washington, Louisiana, Alaska and Nebraska have no Democratic primary for the legislature, so none of their seats are here.</li>
            <li>Counts are the states’ own. Shares are of the votes for named candidates. Where the primary went to a runoff, the votes apart are the runoff’s.</li>
            <li>What we found about each race was read by hand from news reports, legislatures’ pages and the groups’ own sites, through {fmtDate(CLOSE_CHECKED_ON)}. A blank means we did not find it, not that it is not there.</li>
            <li>For the runner-up’s backers we looked for six organizations that publish endorsements in a form we can cite: Democratic Socialists of America, the Working Families Party, Justice Democrats, Our Revolution, the Sunrise Movement and Leaders We Deserve. Unions and others are named where a report did.</li>
            <li>This is research, not advice to run, and it says nothing about who should win. <Link href="/corrections">Tell us if anything is wrong</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
