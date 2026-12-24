import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { Gap } from "@/components/seat-cells";
import { CITY_BASIS_WORDS, CITY_OFFICE_CHOICES, CITY_SORT_CHOICES, CITY_WHEN_CHOICES, cityHref, cityLabel, cityMargin, cityQuerySearch, deadlineText, deadlineTime, electsMayor, filingClosed, findCities, nextToClose, parseCityQuery, seatsUp } from "@/lib/city-elections";
import { daysUntil } from "@/lib/filing-calendar";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";
import { CITY_ELECTIONS_2027, CITY_ELECTIONS_CHECKED_ON, CITY_FILING_RULES, LATER_CITIES, type CityElection } from "@/rapid-acquisition/city-elections";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/cities", "City elections in 2027", `Which of ${CITY_ELECTIONS_2027.length} cities elect a mayor or council in 2027, how many seats are up, and the last day to file in each.`);

const options = (choices: Readonly<Record<string, string>>) => Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const FACTS = { filing: "filing", seats: "seats", dates: "election dates" } as const;
const left = (date: string, now: Date): string => { const days = daysUntil(date, now); return days < 0 ? "Closed" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`; };

function Row({ city, now }: { city: CityElection; now: Date }) {
  const { deadline, primary, runoff } = city, time = deadlineTime(city), rule = deadline.rule ? CITY_FILING_RULES[deadline.rule] : undefined, margin = cityMargin(city), text = deadlineText(city), name = cityLabel(city);
  return (
    <tr id={city.id} className={filingClosed(city, now) ? "date-past" : undefined}>
      <th scope="row">{deadline.date ? fmtDate(deadline.date) : "Not confirmed"}<small>{deadline.date ? [time && capital(time), left(deadline.date, now)].filter(Boolean).join(", ") : ""}</small></th>
      <td className="city-name"><strong>{name}</strong>{margin ? <small title="President, 2024">{margin}</small> : <small><Gap reason="Left Field does not have the city’s own vote for president in 2024.">No 2024 figure</Gap></small>}</td>
      <td className="city-offices">{city.offices.map((office) => <span key={`${office.name} ${office.how ?? ""}`}>{office.name}{seatsUp(office) && <small>{seatsUp(office)}</small>}</span>)}</td>
      <td className="city-dates">{city.general ? fmtDate(city.general) : "Not confirmed"}{primary?.date && <small>{primary.kind?.startsWith("preliminary") ? "Preliminary" : primary.kind?.startsWith("first") ? "First round" : "Primary"} {fmtDate(primary.date)}</small>}{runoff && <small>Runoff {fmtDate(runoff)}</small>}</td>
      <td className="city-basis">{CITY_BASIS_WORDS[deadline.basis]}</td>
      <td>
        <details>
          <summary>Rule and sources<span className="sr-only"> for {name}</span></summary>
          {(text || city.opens) && <p><strong>Filing.</strong> {[city.opens && deadline.date ? `Opens ${fmtDate(city.opens)}.` : "", text].filter(Boolean).join(" ")}</p>}
          {city.toFile && <p><strong>To file.</strong> {city.toFile.replace(/\.?$/, ".")}</p>}
          <p><strong>Seats.</strong> {city.offices.map(({ name: office, how }) => how ? `${office}: ${how}` : office).join(". ")}.{city.seats === "worked_out" ? " Worked out from the last election and the length of the term, so confirm it with the city clerk." : ""}</p>
          {(city.ballot || primary?.kind) && <p><strong>Ballot.</strong> {[city.ballot ? `${capital(city.ballot)}.` : "", primary?.kind ? `${capital(primary.kind)}.` : ""].filter(Boolean).join(" ")}</p>}
          {city.note && <p>{city.note}</p>}
          <ul>
            {rule && <li><a href={rule.source.url}>{rule.source.label}</a> <small>filing rule</small></li>}
            {city.sources.map((source) => <li key={source.url}><a href={source.url}>{source.label}</a> <small>{source.for.map((fact) => FACTS[fact]).join(", ")}{source.official ? "" : "; not official"}</small></li>)}
          </ul>
          <p><Link prefetch={false} href={`/find?area=${city.area}`}>Legislative seats that share voters with {city.city}</Link>. <a href={`/cities/city-elections.ics?city=${city.id}`}>Add {city.city} to your calendar</a>.</p>
        </details>
      </td>
    </tr>
  );
}

export default async function Cities({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const now = new Date(), params = await searchParams, query = parseCityQuery(params), found = findCities(query, now), search = cityQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const next = nextToClose(now), mayors = CITY_ELECTIONS_2027.filter(electsMayor).length;
  const states = [...new Set(CITY_ELECTIONS_2027.map(({ stateCode }) => stateCode))].sort((a, b) => US_STATE_NAMES[a]!.localeCompare(US_STATE_NAMES[b]!)), laterYears = [...new Set(LATER_CITIES.map((city) => city.next))].sort();
  const estimated = CITY_ELECTIONS_2027.some(({ president }) => president?.from === "districts");
  return (
    <Shell>
      <main id="content" className="page calendar-page cities-page">
        <header className="tool-hero">
          <p className="eyebrow">{fmtCount(CITY_ELECTIONS_2027.length)} CITIES · CHECKED {fmtDate(CITY_ELECTIONS_CHECKED_ON).toUpperCase()}</p>
          <h1>City elections in 2027</h1>
          <p className="lede">These cities elect a council, a mayor or both in 2027, and {fmtCount(mayors)} of them choose a mayor. Turnout in these races is usually low.</p>
        </header>

        {next.length > 0 && <section className="calendar-next" aria-labelledby="next-title">
          <h2 id="next-title">Next to close</h2>
          <ol>{next.map(({ date, stateCode, cities }) => <li key={`${date} ${stateCode}`}><Link prefetch={false} href={cities.length === 1 ? cityHref(cities[0]!, now) : `/cities?state=${stateCode}`}><strong>{daysUntil(date, now)}</strong> <span>days</span> {cities.length === 1 ? cityLabel(cities[0]!) : `${US_STATE_NAMES[stateCode]}, ${cities.length} cities`}</Link><small>{fmtDate(date)}. {cities.length === 1 ? cities[0]!.offices.map(({ name }) => name).join(", ") : cities.map(({ city }) => city).join(", ")}.</small></li>)}</ol>
          <p><a className="button" href="/cities/city-elections.ics">Add every date to your calendar</a> <small>An .ics file for Google, Apple or Outlook calendars. One city’s file is under Rule and sources.</small></p>
          <p className="spaced-link">Running for the legislature or Congress instead? See <Link href="/calendar">the filing calendar</Link>.</p>
        </section>}

        <form key={search} className="finder-filters" method="get">
          <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{states.map((code) => <option key={code} value={code}>{US_STATE_NAMES[code]}</option>)}</select></label>
          <label>Office<select name="office" defaultValue={query.office}><option value="">Any office</option>{options(CITY_OFFICE_CHOICES)}</select></label>
          <label>Filing<select name="when" defaultValue={query.when}>{options(CITY_WHEN_CHOICES)}</select></label>
          <label>Order<select name="sort" defaultValue={query.sort}>{options(CITY_SORT_CHOICES)}</select></label>
          <div className="finder-actions wide"><button>Show cities</button><Link prefetch={false} href="/cities">Clear</Link></div>
        </form>

        <div className="finder-count">
          <h2>{fmtCount(found.length)} {found.length === 1 ? "city" : "cities"}</h2>
          {found.length > 0 && <div><a className="button" href={`/cities/cities.csv${search}`} download>Download as CSV</a></div>}
        </div>
        {found.length > 0 ? <>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="City elections in 2027">
            <table className="calendar-table cities-table">
              <thead><tr><th scope="col">File by</th><th scope="col">City</th><th scope="col">On the ballot</th><th scope="col">Election</th><th scope="col">Date is</th><th scope="col">More</th></tr></thead>
              <tbody>{view.rows.map((city) => <Row key={city.id} city={city} now={now} />)}</tbody>
            </table>
          </div>
          {view.pageCount > 1 && <nav className="pagination" aria-label="City pages">
            {view.page > 1 ? <Link prefetch={false} className="button" href={`/cities${cityQuerySearch(query, view.page - 1)}`} rel="prev">← Previous 50</Link> : <span />}
            <p>Cities {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
            {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/cities${cityQuerySearch(query, view.page + 1)}`} rel="next">Next 50 →</Link> : <span />}
          </nav>}
        </> : <p className="seat-gap">No city here matches. {query.when === "open" && <Link prefetch={false} href={`/cities${cityQuerySearch({ ...query, when: "all" })}`}>Include cities where filing has closed</Link>}</p>}

        <section className="record-section" aria-labelledby="later-title">
          <h2 id="later-title">Cities that vote in another year</h2>
          <p>We checked these too. None has a regular election for mayor or council in 2027.</p>
          {laterYears.map((year) => <div key={year} className="later-cities"><h3>{year}</h3><p>{LATER_CITIES.filter((city) => city.next === year).map((city, index) => <span key={city.id}>{index > 0 && " · "}<a href={city.source.url}>{cityLabel(city)}</a></span>)}</p></div>)}
          {LATER_CITIES.some(({ note }) => note) && <details><summary>Special elections and split terms</summary><ul>{LATER_CITIES.filter(({ note }) => note).map((city) => <li key={city.id}><strong>{cityLabel(city)}.</strong> {city.note}</li>)}</ul></details>}
        </section>

        <section className="finder-reading" aria-labelledby="cities-reading">
          <h2 id="cities-reading">How to read this</h2>
          <ul>
            <li><strong>Published</strong> means a city, county or state page gives the date. <strong>Reported</strong> means only a news report or another unofficial page does. <strong>From the law</strong> means we worked it out from the state’s law or the city’s charter. <strong>Not confirmed</strong> means we have no date we would stand behind, and the row says what is known.</li>
            <li>Call the city or county clerk before you rely on any of these. Cities change their rules, and a few have moved their elections since the last one.</li>
            <li>The last day to file is not the first thing to do. Where signatures are needed, gathering them comes weeks before it.</li>
            <li>The vote for president is the city’s own precincts added up. {estimated && "“About” means it was estimated from legislative districts that lie mostly inside the city. Where we could check, half of those were within 2 points, and the worst was 14 off, because suburbs in the same district voted differently. "}Most city ballots do not name parties, so it says who the voters are and not which side starts ahead.</li>
            <li>This is not every city. It covers large cities and smaller ones where labor and left organizations are active. Suburbs, towns, school boards and special elections are mostly missing. <Link href="/corrections">Tell us about one we should add or a date that is wrong</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
