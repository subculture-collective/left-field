import type { Metadata } from "next";
import Link from "next/link";

import { fmtDate, Shell } from "@/components/presentational";
import { daysUntil, filingCalendar, FILING_CALENDAR_CHECKED_ON, type FilingDay, type FilingEntry } from "@/lib/filing-calendar";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/calendar", "Filing calendar", "When a candidate has to file for the 2027 and 2028 elections in every state, the primary each deadline leads to, and the law or official page each date comes from.");

const time = (day: FilingDay): string => day.time ? day.time.charAt(0).toUpperCase() + day.time.slice(1) : "";
function Row({ entry, now }: { entry: FilingEntry; now: Date }) {
  const { deadline, primary, runoff } = entry, left = deadline.date ? daysUntil(deadline.date, now) : null;
  return (
    <tr id={entry.id} className={left !== null && left < 0 ? "date-past" : undefined}>
      <th scope="row">{deadline.date ? fmtDate(deadline.date) : "Not set"}<small>{time(deadline)}{time(deadline) && left !== null ? ", " : ""}{left === null ? "" : left < 0 ? "Closed" : left === 0 ? "Today" : left === 1 ? "Tomorrow" : `${left} days`}</small></th>
      <td><strong><Link prefetch={false} href={`/states/${entry.stateCode}`}>{entry.stateName}</Link></strong><small>{entry.offices}</small></td>
      <td>{primary.date ? fmtDate(primary.date) : "Not set"}{runoff?.date && <small>Runoff {fmtDate(runoff.date)}</small>}</td>
      <td>{deadline.basis === "printed" ? "Published" : deadline.basis === "law" ? "From the law" : "Open"}</td>
      <td>
        <details>
          <summary>Rule and sources<span className="sr-only"> for {entry.stateName}, {entry.year}</span></summary>
          <p><strong>Filing.</strong> {deadline.text || "The state gives only the date."}</p>
          <p><strong>Primary.</strong> {primary.text || "The state gives only the date."}{runoff ? ` Runoff: ${runoff.text}` : ""}</p>
          {entry.notes.map((note) => <p key={note}>{note}</p>)}
          <ul>{entry.sources.map((source) => <li key={`${source.label} ${source.url}`}><a href={source.url}>{source.label}</a></li>)}</ul>
          <p><a href={`/calendar/filing-deadlines.ics?state=${entry.stateCode}`}>Add {entry.stateName} to your calendar</a></p>
        </details>
      </td>
    </tr>
  );
}

export default function Calendar() {
  const now = new Date(), entries = filingCalendar(), next = entries.filter((entry) => entry.deadline.date && daysUntil(entry.deadline.date, now) >= 0).slice(0, 6), years = [2027, 2028] as const;
  return (
    <Shell>
      <main id="content" className="page calendar-page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL</p>
          <h1>Filing calendar</h1>
          <p className="lede">The day a major-party candidate has to file for each state’s 2027 and 2028 elections. In several states the 2028 deadline falls in 2027. A candidate who misses it is not on the primary ballot.</p>
        </header>
        <section className="calendar-next" aria-labelledby="next-title">
          <h2 id="next-title">Next to close</h2>
          <ol>{next.map((entry) => <li key={entry.id}><a href={`#${entry.id}`}><strong>{daysUntil(entry.deadline.date!, now)}</strong> <span>days</span> {entry.stateName}</a><small>{fmtDate(entry.deadline.date)}. {entry.offices}, {entry.year}.</small></li>)}</ol>
          <p><a className="button" href="/calendar/filing-deadlines.ics">Add every date to your calendar</a> <small>An .ics file for Google, Apple or Outlook calendars. One state’s file is under Rule and sources.</small></p>
          <p className="spaced-link">What to hand in by then: <Link href="/ballot-access">fees and signatures in every state</Link>. See <Link href="/registered">who has already registered to run for Congress</Link>. For a seat that opened early, see <Link href="/special-elections">special elections</Link>. For mayor or council, see <Link href="/cities">city elections in 2027</Link>.</p>
        </section>
        {years.map((year) => (
          <section key={year} className="calendar-year" aria-labelledby={`year-${year}`}>
            <h2 id={`year-${year}`}>{year} elections</h2>
            <div className="table-wrap" tabIndex={0} role="region" aria-label={`Filing days for ${year} elections`}>
              <table className="calendar-table">
                <thead><tr><th scope="col">File by</th><th scope="col">State</th><th scope="col">Primary</th><th scope="col">Date is</th><th scope="col">More</th></tr></thead>
                <tbody>{entries.filter((entry) => entry.year === year).map((entry) => <Row key={entry.id} entry={entry} now={now} />)}</tbody>
              </table>
            </div>
          </section>
        ))}
        <section className="finder-reading" aria-labelledby="calendar-reading">
          <h2 id="calendar-reading">How to read this</h2>
          <ul>
            <li><strong>Published</strong> means the state has printed the date. <strong>From the law</strong> means it was worked out from the state’s election law, with a rule that gives the right answer for a past election. The state can still print something else, and a legislature can change the law.</li>
            <li><strong>Open</strong> means no date can be given yet. Open the row to see what the law says so far.</li>
            <li>These are the days for the major parties’ primaries. Independent and minor-party candidates, party conventions and signature gathering often run on other days, and signatures usually have to be collected well before the deadline.</li>
            <li><Link href="/special-elections">Special elections</Link> and <Link href="/cities">city elections</Link> have pages of their own. Other offices below the legislature are not here.</li>
            <li>Every date was checked on {fmtDate(FILING_CALENDAR_CHECKED_ON)}. Confirm it with the state before you rely on it, and <Link href="/corrections">tell us if one is wrong</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
