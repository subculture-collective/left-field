import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, Shell } from "@/components/presentational";
import { PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { fmtDay } from "@/lib/dates";
import { electorateFor, ELECTORATES, percent, PLACES, primarySources, sharesInWords, unitsOf, type ElectorateSeat } from "@/lib/primary-precincts";
import { findPrimaryVotes, parsePrimaryVotesQuery, primaryBases, PRIMARY_VOTE_HOLDERS, PRIMARY_VOTE_OFFICES, PRIMARY_VOTE_SORTS, primaryVotesSearch, shareOf } from "@/lib/primary-votes";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/primary-votes", "How each district’s Democrats voted", "One big Democratic primary, district by district: where Mamdani, Markey, Flanagan and Platner did best, and which seats there nobody contested.");

const options = (choices: Readonly<Record<string, string>>) => Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const share = (value: number): string => `${value.toFixed(1)}%`;
const capital = (text: string): string => `${text[0]!.toUpperCase()}${text.slice(1)}`;
const DISTRICTS = { house: "U.S. House districts", upper: "State senate districts", lower: "State house districts" } as const;

function Row({ one, people, by, primary }: { one: ElectorateSeat; people: readonly string[]; by: number; primary: string }) {
  const { seat, row } = one;
  return (
    <tr>
      <th scope="row"><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><small>{seat.holder}, {seat.party === "Other" ? "neither party" : seat.party}</small></th>
      {people.map((name, at) => <td key={name}>{at === by ? <strong>{share(shareOf(one, at))}</strong> : share(shareOf(one, at))}</td>)}
      <td><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}/primary?contest=${primary}`}>{fmtCount(row.cast)}<span className="sr-only"> votes in {seat.label}, place by place</span></Link>{row.partial !== null && <small>Part of the district</small>}</td>
      <td><PrimaryCell seat={seat} /></td>
      <td><PresidentCell seat={seat} /></td>
    </tr>
  );
}

export default async function PrimaryVotes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parsePrimaryVotesQuery(params), all = electorateFor(query.primary), found = findPrimaryVotes(query), search = primaryVotesSearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const chosen = all.people[query.by]!, bases = all.people.map((_, at) => primaryBases(query.primary, at)), state = bases[query.by]!.find(({ office }) => office === "lower"), [, units] = unitsOf(all.state), sources = primarySources(all.state), offices = bases[0]!.map(({ office }) => office);
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page primary-votes-page">
        <header className="tool-hero">
          <p className="eyebrow">DEMOCRATIC PRIMARIES, DISTRICT BY DISTRICT</p>
          <h1>How each district’s Democrats voted</h1>
          <p className="lede">A primary the whole state or city voted in shows what the Democrats of each district want, even where nobody has run against their own legislator. {state && state.unopposed > 0 ? `${chosen} did better in ${state.above} state house districts than in ${all.area} as a whole. ${state.unopposed} of those are held by a Democrat nobody ran against last time.` : ""}</p>
        </header>

        <nav className="contest-choice" aria-label="Which primary"><ul>{ELECTORATES.map((id) => { const each = electorateFor(id); return <li key={id}><Link prefetch={false} href={`/primary-votes${primaryVotesSearch({ primary: id })}`} aria-current={id === query.primary ? "true" : undefined}><strong>{capital(each.office)}{each.office.includes(each.area) ? "" : `, ${each.area}`}, {each.day.slice(0, 4)}</strong><span>{sharesInWords(each.people, each.totals, each.cast)}</span></Link></li>; })}</ul></nav>

        <section className="record-section" aria-labelledby="bases">
          <h2 id="bases">Where each candidate did better than overall</h2>
          <p>{fmtCount(all.cast)} votes were cast in this primary on {fmtDay(all.day)}.{all.choices ? ` These are ${all.choices}, before anybody was dropped and their votes moved.` : ""}{all.since && <> <a href={all.since.url}>{all.since.text}</a></>} The numbers under each office are districts that gave the candidate more than their share of the whole. “Unopposed” counts the ones held by a Democrat nobody ran against last time.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Districts above each candidate’s overall share">
            <table className="area-table money-figures primary-bases">
              <thead><tr><th scope="col">Candidate</th><th scope="col">Share in {all.area}</th>{offices.map((office) => <th key={office} scope="col">{DISTRICTS[office]}</th>)}</tr></thead>
              <tbody>{all.people.map((name, at) => (
                <tr key={name}>
                  <th scope="row">{name}<span className="money-bar" aria-hidden="true"><i style={{ width: `${percent(all.totals[at]!, all.cast)}%` }} /></span></th>
                  <td><strong>{share(percent(all.totals[at]!, all.cast))}</strong><small>{fmtCount(all.totals[at]!)}</small></td>
                  {bases[at]!.map(({ office, above, districts, unopposed }) => <td key={office}><Link prefetch={false} href={`/primary-votes${primaryVotesSearch({ primary: query.primary, by: at, office })}#list`}>{above} of {districts}<span className="sr-only"> {DISTRICTS[office].toLowerCase()} for {name}</span></Link><small>{unopposed} unopposed</small></td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="use">
          <h2 id="use">Use it to choose a seat</h2>
          <p>Pick the candidate whose politics are closest to yours and sort by their share.{all.sanders && <> Bernie Sanders <a href={all.sanders.url}>endorsed {all.people[all.sanders.at]}</a> in this one.</>} A district near the top whose Democrat ran unopposed is one where the voters may be further left than their legislator and have never been asked. Then open the seat for <Link href="/legislative-costs">what a win costs</Link> and the {units} where those votes are. A local candidate will not get the same share: people voted here for a well-known name in a big race.</p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">The districts</h2>
          <form key={search} className="finder-filters" method="get" action="/primary-votes#list">
            {query.primary !== ELECTORATES[0] && <input type="hidden" name="primary" value={query.primary} />}
            <label>Order<select name="sort" defaultValue={query.sort}>{options(PRIMARY_VOTE_SORTS)}</select></label>
            <label>Candidate<select name="by" defaultValue={String(query.by)}>{all.people.map((name, at) => <option key={name} value={at}>{name}</option>)}</select></label>
            <label>Office<select name="office" defaultValue={query.office}><option value="">Every office</option>{options(PRIMARY_VOTE_OFFICES)}</select></label>
            <label>Held by<select name="held" defaultValue={query.held}><option value="">Anybody</option>{options(PRIMARY_VOTE_HOLDERS)}</select></label>
            <div className="finder-actions"><button>Show seats</button><Link prefetch={false} href={`/primary-votes${primaryVotesSearch({ primary: query.primary })}#list`}>Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "seat" : "seats"}</h3>
            {found.length > 0 && <div><a className="button" href={`/primary-votes/seats.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Seats and how their Democrats voted in this primary">
              <table className="browse-table finder-table primary-votes-list">
                <thead><tr><th scope="col">Seat</th>{all.people.map((name) => <th key={name} scope="col">{name}</th>)}<th scope="col">Votes cast</th><th scope="col">Holder’s own last primary</th><th scope="col">President, 2024</th></tr></thead>
                <tbody>{view.rows.map((one) => <Row key={one.seat.id} one={one} people={all.people} by={query.by} primary={query.primary} />)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Seat pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/primary-votes${primaryVotesSearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Seats {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/primary-votes${primaryVotesSearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No seat here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>Only people who voted in this Democratic primary are counted. In a district with few of them, a small group decides the shares.</li>
            <li>Districts are the ones used in November 2026. The votes are added up from {units}{all.state === "ME" ? ", so a district that has only part of a town is missing" : ", each in one district"}.{all.state === "RI" ? " The state’s file shows which precincts are in a district only through the Democrats who ran there, so a district where none ran is missing." : ""}{all.state === "NY" ? " Eighteen election districts were redrawn after the 2025 primary; their votes count for their Assembly district only." : ""}</li>
            {(all.state === "NY" || all.state === "PA") && <li>“Part of the district” means that it reaches outside the city, and only its city voters are counted. Districts with most of their voters outside are left out.</li>}
            <li>Candidates with less than 3% are left out of the columns and counted in the votes cast.</li>
            <li>Left Field has this only where the elections office publishes one file with every place in it: {PLACES}. More will be added as they are found.</li>
          </ul>
          <p>Source: {sources.map(({ label, url }, index) => <span key={url}>{index > 0 ? "; " : ""}<a href={url}>{label}</a></span>)}. Read {fmtDay(sources[0]!.readOn)}. <Link href="/sources">Every source</Link>.</p>
        </section>
      </main>
    </Shell>
  );
}
