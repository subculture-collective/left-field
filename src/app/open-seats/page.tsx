import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { Gap, GeneralCell, PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { findOpenSeats, LIMIT_RULES, OPEN_CHAMBERS, OPEN_LEANS, OPEN_PARTIES, OPEN_SEATS_READ, OPEN_SORTS, openQuerySearch, openSeats, openStates, openYears, parseOpenQuery, type OpenSeat } from "@/lib/open-seats";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/open-seats", "Seats with no incumbent next time", "Seats in Congress and state legislatures whose holder cannot or will not run again: term limits that end in 2027, 2028 and 2030, and members who said they are leaving.");

const options = (choices: Readonly<Record<string, string>>) => Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const lead = ({ seat }: OpenSeat): number => seat.president?.margin ?? -999;
const chamberNames: Readonly<Record<string, string>> = { H: "House", S: "Senate" };

function Row({ one }: { one: OpenSeat }) {
  const { seat } = one;
  return (
    <tr>
      <th scope="row"><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><small>{seat.holder} <span className={`party-letter holder-${seat.party[0]}`}>{seat.party === "Other" ? "Ind." : seat.party[0]}</span></small></th>
      <td>{one.year}</td>
      <td className="open-why">{one.why}<small><a href={one.source.url}>{one.source.label}<span className="sr-only"> for {seat.label}</span></a>{one.resultPending ? ". 2026 result not in yet" : ""}</small></td>
      <td><PresidentCell seat={seat} /></td><td><PrimaryCell seat={seat} /></td><td><GeneralCell seat={seat} /></td>
      <td>{seat.score === null ? <Gap reason={seat.unscoredReason ?? "The seat is not scored."}>Not scored</Gap> : <><strong>{seat.score.toFixed(1)}</strong><small>#{fmtCount(seat.rank!)}</small></>}</td>
    </tr>
  );
}

/** Why a state has nothing to show, in place of a bare "no match". */
function NoneHere({ state }: { state: string }) {
  const name = US_STATE_NAMES[state]!, rule = LIMIT_RULES[state], later = openSeats().filter(({ seat, year }) => seat.stateCode === state && year > 2028), year = Math.min(...later.map((one) => one.year)), first = later.filter((one) => one.year === year).length;
  return (
    <>
      <p>{rule ? <>{name} limits how long its legislators may serve: <a href={rule.url}>{rule.rule}</a>.{rule.note && ` ${rule.note}`}</> : `${name} has no term limit for legislators, so a seat opens there when its holder decides to leave, and most say so in the last year.`}{later.length > 0 && <> <Link prefetch={false} href={`/open-seats${openQuerySearch({ state, party: "all", year: String(year) })}#list`}>{fmtCount(first)} of its seats {first === 1 ? "opens" : "open"} in {year}</Link>.</>}</p>
      <p><Link href="/may-open">House seats that may open by 2028</Link> lists members of Congress by age and years served.</p>
    </>
  );
}

export default async function OpenSeats({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseOpenQuery(params), found = findOpenSeats(query), search = openQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const all = openSeats(), soon = all.filter(({ year }) => year <= 2028), democratic = soon.filter(({ seat }) => seat.party === "Democratic"), safe = democratic.filter((one) => lead(one) >= 30).length, flips = soon.filter((one) => one.seat.party === "Republican" && lead(one) > -5).length;
  const states = openStates(), stateChoices = !query.state || states.some(([code]) => code === query.state) ? states : [...states, [query.state, US_STATE_NAMES[query.state]!] as const].sort((left, right) => left[1].localeCompare(right[1]));
  const years = openYears(), rows = [["Held by a Democrat", (one: OpenSeat) => one.seat.party === "Democratic", { party: "D" }], ["Of those, Harris won by 30 or more", (one: OpenSeat) => one.seat.party === "Democratic" && lead(one) >= 30, { party: "D", lean: "harris30" }], ["Held by a Republican", (one: OpenSeat) => one.seat.party === "Republican", { party: "R" }], ["Of those, Harris won", (one: OpenSeat) => one.seat.party === "Republican" && lead(one) > 0, { party: "R", lean: "harris" }]] as const;
  const limited = Object.entries(LIMIT_RULES).map(([code, rule]) => ({ code, ...rule, soon: soon.filter(({ seat, kind }) => seat.stateCode === code && kind === "limit" && seat.chamber !== "governor").length })).sort((left, right) => US_STATE_NAMES[left.code]!.localeCompare(US_STATE_NAMES[right.code]!));
  return (
    <Shell>
      <main id="content" className="page calendar-page open-page">
        <header className="tool-hero">
          <p className="eyebrow">{fmtCount(all.length)} SEATS · CHECKED {fmtDate(OPEN_SEATS_READ).toUpperCase()}</p>
          <h1>Seats with no incumbent next time</h1>
          <p className="lede">The holders of these seats have reached a term limit or said they are leaving. Democrats hold {fmtCount(democratic.length)} of the {fmtCount(soon.length)} that come open in 2027 and 2028, and Harris won {fmtCount(safe)} of those districts by 30 points or more.</p>
        </header>

        <section className="record-section" aria-labelledby="open-count">
          <h2 id="open-count">How many, and when</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Seats with no incumbent, by year and party">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Seats</th>{years.map((year) => <th key={year} scope="col">{year}</th>)}</tr></thead>
              <tbody>{rows.map(([label, test, filter]) => <tr key={label}><th scope="row">{label}</th>{years.map((year) => { const count = all.filter((one) => one.year === year && test(one)).length; return <td key={year}>{count === 0 ? "0" : <Link prefetch={false} href={`/open-seats${openQuerySearch({ ...filter, year: String(year) })}#list`}>{fmtCount(count)}<span className="sr-only"> in {year}, {label.toLowerCase()}</span></Link>}</td>; })}</tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">Most of these are term limits, which are known years ahead. Retirements are usually announced in the last year, so 2028 will grow. <Link href="/may-open">Which House seats may be next</Link>, <Link prefetch={false} href="/in-the-news?about=leaving#list">headlines about leaving</Link>, and <Link href="/open-seat-primaries">what it takes to win one</Link>. {flips > 0 && `${fmtCount(flips)} Republican seats open by 2028 are in districts Harris won or lost by under 5 points.`}</p>
        </section>

        <section className="record-section" id="list" aria-labelledby="open-list">
          <h2 id="open-list">The seats</h2>
          <form key={search} className="finder-filters" method="get" action="/open-seats#list">
            <label>Held by<select name="party" defaultValue={query.party}>{options(OPEN_PARTIES)}</select></label>
            <label>Year<select name="year" defaultValue={query.year}><option value="">Through 2028</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{stateChoices.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Office<select name="chamber" defaultValue={query.chamber}><option value="">Any office</option>{options(OPEN_CHAMBERS)}</select></label>
            <label>President, 2024<select name="lean" defaultValue={query.lean}><option value="">Any result</option>{options(OPEN_LEANS)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{options(OPEN_SORTS)}</select></label>
            <div className="finder-actions"><button>Show seats</button><Link prefetch={false} href="/open-seats#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "seat" : "seats"}</h3>
            {found.length > 0 && <div><a className="button" href={`/open-seats/seats.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Seats with no incumbent next time">
              <table className="browse-table finder-table">
                <thead><tr><th scope="col">Seat</th><th scope="col">Open in</th><th scope="col">Why</th><th scope="col">President, 2024</th><th scope="col">Last primary</th><th scope="col">Last general</th><th scope="col">Priority</th></tr></thead>
                <tbody>{view.rows.map((one) => <Row key={one.seat.id} one={one} />)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Seat pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/open-seats${openQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Seats {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/open-seats${openQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <div className="seat-gap"><p>No seat here matches.{query.party !== "all" && <> <Link prefetch={false} href={`/open-seats${openQuerySearch({ ...query, party: "all" })}#list`}>Include seats held by anyone</Link></>}</p>{query.state && <NoneHere state={query.state} />}</div>}
        </section>

        <section className="record-section" id="limits" aria-labelledby="limits-title">
          <h2 id="limits-title">Which legislatures have term limits</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Term limits for state legislators">
            <table className="calendar-table limits-table">
              <thead><tr><th scope="col">State</th><th scope="col">Limit</th><th scope="col">Open by 2028</th><th scope="col">Where the names come from</th></tr></thead>
              <tbody>{limited.map((one) => (
                <tr key={one.code}>
                  <th scope="row"><Link prefetch={false} href={`/open-seats${openQuerySearch({ state: one.code, party: "all" })}#list`}>{US_STATE_NAMES[one.code]}</Link></th>
                  <td>{one.rule.charAt(0).toUpperCase()}{one.rule.slice(1)}. <a href={one.url}>The rule<span className="sr-only"> in {US_STATE_NAMES[one.code]}</span></a></td>
                  <td>{fmtCount(one.soon)}</td>
                  <td>{Object.keys(one.lists).length > 0 ? Object.entries(one.lists).map(([key, url], index) => <span key={key}>{index > 0 && ", "}<a href={url}>{chamberNames[key.split("-")[1] ?? ""] ?? "The legislature"}’s own list<span className="sr-only">, {US_STATE_NAMES[one.code]}</span></a></span>) : "Worked out from the year each member was first elected"}{Object.keys(one.pages).some((key) => !one.lists[key] && !one.lists[one.code]) && Object.keys(one.lists).length > 0 ? ". The other chamber is worked out" : ""}.{one.note && <small>{one.note}</small>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>

        <section className="finder-reading" aria-labelledby="open-reading">
          <h2 id="open-reading">How to read this</h2>
          <ul>
            <li>“Worked out” means we took the year each member was first elected from Wikipedia’s member tables and counted. Where a state publishes its own list we use that, and our count agreed with nearly every name on it. Members we could not match to a year are left out, so a few seats are missing.</li>
            <li>A term limit takes the holder off the ballot. It does not mean nobody strong is running: members of the lower house often run for the open senate seat above them, and the reverse.</li>
            <li>Announced departures are the ones we found in the news by {fmtDate(OPEN_SEATS_READ)}. <Link href="/corrections">Tell us about one we missed</Link>.</li>
            <li>A holder can still resign or lose a primary first. Where a <Link href="/special-elections">special election</Link> fills the seat before its regular election, it is on that page instead of this one.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
