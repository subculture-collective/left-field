import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { fmtDay } from "@/lib/dates";
import { DEPARTURE_YEARS, DEPARTURES_READ, findMayOpen, groupRates, houseDemocrats, LATELY, leaveRate, MAY_OPEN_LEANS, MAY_OPEN_SORTS, MAY_OPEN_STATES, mayOpenQuerySearch, NEXT_HOUSE, outlook, parseMayOpenQuery, rateOf, SERVICE_GROUPS, toldCounts, type HouseDemocrat, type LeaveRate, type ServiceGroup } from "@/lib/house-departures";
import { paginate } from "@/lib/priority-index-view";
import { listed } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/may-open", "House seats that may open by 2028", "How often House Democrats leave between elections, when they say so, and which members belong to the groups that leave most.");

const options = (choices: Readonly<Record<string, string>>) => Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const percent = (rate: LeaveRate): string => `${Math.round(rateOf(rate))}%`;
const GROUPS = Object.entries(SERVICE_GROUPS) as readonly (readonly [ServiceGroup, string])[];
const span = (years: readonly number[]): string => `${years[0]} to ${years.at(-1)}`;

function Row({ one, rate }: { one: HouseDemocrat; rate: LeaveRate }) {
  const { seat } = one;
  return (
    <tr>
      <th scope="row"><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><small>{one.name}</small></th>
      <td>{one.age}</td>
      <td>{one.since}</td>
      <td><strong>{percent(rate)}</strong><small>{rate.left} of {rate.members}</small></td>
      <td><PresidentCell seat={seat} /></td>
      <td><PrimaryCell seat={seat} /></td>
      <td>{one.filing === null ? "Not set yet" : fmtDay(one.filing)}</td>
    </tr>
  );
}

export default async function MayOpen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseMayOpenQuery(params), found = findMayOpen(query), search = mayOpenQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const earlier = DEPARTURE_YEARS.filter((year) => !LATELY.includes(year)), lately = leaveRate(LATELY), before = leaveRate(earlier), rates = groupRates(LATELY), past = groupRates(earlier), all = houseDemocrats(), ahead = outlook(), told = toldCounts(), said = told.reduce((sum, { members }) => sum + members, 0), most = Math.max(...told.map(({ members }) => members)), highest = Math.max(...Object.values(rates).map(rateOf));
  const beforeNewYear = told.slice(0, 3).reduce((sum, { members }) => sum + members, 0), early = all.filter(({ filing }) => filing !== null && filing < `${NEXT_HOUSE}-01-01`), states = [...new Set(early.map(({ seat }) => US_STATE_NAMES[seat.stateCode]!))].sort();
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">{fmtCount(all.length)} HOUSE DEMOCRATS · CHECKED {fmtDate(DEPARTURES_READ).toUpperCase()}</p>
          <h1>House seats that may open by {NEXT_HOUSE}</h1>
          <p className="lede">In the last three elections, {percent(lately)} of House Democrats did not run again. Among those 80 or over it was {percent(rates.eighty)}, and among those in their first two terms {percent(rates.new)}. {ahead.said.length === 1 ? `One has said so for ${NEXT_HOUSE}: ${ahead.said[0]!.holder}, ${ahead.said[0]!.label}.` : ahead.said.length > 1 ? `${ahead.said.length} have said so for ${NEXT_HOUSE}.` : ""}</p>
        </header>

        <section className="record-section" aria-labelledby="rates">
          <h2 id="rates">Who leaves</h2>
          <p>These members retired, ran for another office, resigned or died before Election Day. Anyone who ran again and lost is not counted. Past the second term, members under 60 left about as often as those from 60 to 79.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="House Democrats who did not run again, by age and service">
            <table className="area-table money-figures leave-rates">
              <thead><tr><th scope="col">Age and service on Election Day</th><th scope="col">Did not run again, {span(LATELY)}</th><th scope="col">Retired</th><th scope="col">Ran for another office</th><th scope="col">Resigned or died</th><th scope="col">{span(earlier)}</th><th scope="col">Members now</th></tr></thead>
              <tbody>{GROUPS.map(([group, label]) => { const rate = rates[group]; return (
                <tr key={group}>
                  <th scope="row">{label}<span className="money-bar" aria-hidden="true"><i style={{ width: `${(100 * rateOf(rate)) / highest}%` }} /></span></th>
                  <td><strong>{percent(rate)}</strong><small>{rate.left} of {rate.members}</small></td>
                  <td>{rate.retired}</td><td>{rate.office}</td><td>{rate.early}</td>
                  <td>{percent(past[group])}<small>{past[group].left} of {past[group].members}</small></td>
                  <td><Link prefetch={false} href={`/may-open${mayOpenQuerySearch({ group })}#list`}>{all.filter((one) => one.group === group).length}<span className="sr-only"> {label.toLowerCase()}</span></Link></td>
                </tr>
              ); })}</tbody>
            </table>
          </div>
          <p>Members have been leaving faster: {percent(lately)} since {LATELY[0]}, against {percent(before)} from {span(earlier)}. If each group keeps to its recent rate, about {ahead.expected} of the {ahead.members} Democrats counted here will not run again in {NEXT_HOUSE}.</p>
        </section>

        <section className="record-section" aria-labelledby="when">
          <h2 id="when">When they say so</h2>
          <p>News reports give a date for {said} members who left in the last three elections. By New Year’s Day of the election year, {beforeNewYear} of them had said so.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="When members who left said so">
            <table className="area-table money-figures leave-told">
              <thead><tr><th scope="col">When</th><th scope="col">Members</th><th scope="col">For {NEXT_HOUSE}, that ends</th></tr></thead>
              <tbody>{told.map(({ label, until, members }, index) => <tr key={label}><th scope="row">{label}{index < 3 && <small>The year before the election</small>}<span className="money-bar" aria-hidden="true"><i style={{ width: `${(100 * members) / most}%` }} /></span></th><td><strong>{members}</strong></td><td>{index === told.length - 1 ? "On Election Day" : fmtDay(until)}</td></tr>)}</tbody>
            </table>
          </div>
          <p>In {listed(states)}, filing for {NEXT_HOUSE} closes before the new year. {early.length} of the members below hold seats there, so somebody who waits for an announcement may have only days to file.</p>
        </section>

        <section className="record-section" aria-labelledby="use">
          <h2 id="use">Use it to get ready</h2>
          <p>An open safe seat draws a crowd and a lot of money. <Link href="/open-seat-primaries">See what the winners paid out</Link>, then look at the seats below where Harris won by the most, since the primary decides those. Members who have announced move to <Link href="/open-seats?chamber=federal">seats with no incumbent next time</Link>. For taking on a member who does run, see <Link href="/challengers">what it takes to beat one</Link>.</p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Who holds the seats</h2>
          <p className="seat-note">A percentage here is how often members of the same group have left. It is not a guess about the person, and most members in every group ran again.</p>
          <form key={search} className="finder-filters" method="get" action="/may-open#list">
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{MAY_OPEN_STATES().map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Age and service<select name="group" defaultValue={query.group}><option value="">Everyone</option>{options(SERVICE_GROUPS)}</select></label>
            <label>President, 2024<select name="lean" defaultValue={query.lean}><option value="">Any result</option>{options(MAY_OPEN_LEANS)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{options(MAY_OPEN_SORTS)}</select></label>
            <div className="finder-actions"><button>Show seats</button><Link prefetch={false} href="/may-open#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "seat" : "seats"}</h3>
            {found.length > 0 && <div><a className="button" href={`/may-open/seats.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="House Democrats by how often members like them have left">
              <table className="browse-table finder-table leave-list">
                <thead><tr><th scope="col">Seat</th><th scope="col">Age on Election Day {NEXT_HOUSE}</th><th scope="col">First came to the House</th><th scope="col">Of their group, left</th><th scope="col">President, 2024</th><th scope="col">Last primary</th><th scope="col">Filing closes</th></tr></thead>
                <tbody>{view.rows.map((one) => <Row key={one.seat.id} one={one} rate={rates[one.group]} />)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Seat pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/may-open${mayOpenQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Seats {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/may-open${mayOpenQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No seat here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>This says nothing about any member’s plans or health. Age is not a reason to vote against anybody, and nothing on this page feeds the priority score.</li>
            <li>Each election counts the Democrats who were in the House in January two years earlier, {fmtCount(lately.members + before.members)} in all since {DEPARTURE_YEARS[0]}. Somebody who served ten years is in it five times.</li>
            <li>The groups are small. With {rates.eighty.members} members in the oldest one, a few more or fewer leaving would move its share by several points.</li>
            <li>The list has Democrats who return in January 2027. It leaves out the {ahead.members - all.length - ahead.said.length} seats that somebody new will hold, and five seats that were vacant when the House list here was made.</li>
            <li>Dates are those of the first report found, so some members had told people earlier. Before {LATELY[0]} the reports are too patchy to use.</li>
            <li>Terms and birthdays are from <a href="https://github.com/unitedstates/congress-legislators">congress-legislators</a>, which is in the public domain. Who retired and who ran for something else is from Wikipedia’s page on each House election, used under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Both were read on {fmtDate(DEPARTURES_READ)}.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
