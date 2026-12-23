import type { Metadata } from "next";
import Link from "next/link";

import { BallotDetail } from "@/components/ballot-access";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { BALLOT_CHECKED_ON, BALLOT_SORTS, ballotQuerySearch, ballotWords, CUSHION, findBallot, parseBallotQuery, ROUTE_NAMES, routeCounts, SIGNATURES_AN_HOUR, type BallotRoute, type BallotRow } from "@/lib/ballot-access";
import { daysUntil } from "@/lib/filing-calendar";
import type { PriorityChamber } from "@/lib/house-priority-index";
import { CHAMBER_NAMES } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/ballot-access", "Getting on the ballot", "What a candidate has to hand in to be on the Democratic primary ballot in every state: the fee, how many signatures, who may sign, when to start and who can run.");

const options = (choices: Readonly<Record<string, string>>) => Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const ROUTES = Object.keys(ROUTE_NAMES) as BallotRoute[], OFFICES = ["house", "senate", "governor", "state_senate", "state_house"] as const satisfies readonly PriorityChamber[];

/** DC is on the list and is not a state. */
const places = (rows: readonly BallotRow[]): string => { const states = rows.filter(({ rule }) => rule.stateCode !== "DC").length, words = `${fmtCount(states)} ${states === 1 ? "state" : "states"}`; return states === rows.length ? words : states === 0 ? "DC" : `${words} and DC`; };
function Row({ row, now }: { row: BallotRow; now: Date }) {
  const { rule, stateName, year, filing } = row, date = filing?.deadline.date;
  return (
    <tr id={rule.stateCode}>
      <th scope="row"><Link prefetch={false} href={`/states/${rule.stateCode}`}>{stateName}</Link></th>
      <td className="ballot-take"><p>{ballotWords(rule)}</p><details><summary>Rule and sources<span className="sr-only"> for {stateName}</span></summary><BallotDetail rule={rule} /></details></td>
      <td className="ballot-by">{date ? <><strong>{fmtDate(date)}</strong><small>{daysUntil(date, now) === 1 ? "1 day" : `${fmtCount(daysUntil(date, now))} days`} left, for {year}</small></> : <><span className="fact-gap">Not set</span><small>{year === null ? "next election not recorded" : `next election ${year}`}</small></>}</td>
    </tr>
  );
}

export default async function BallotAccess({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = parseBallotQuery(await searchParams), now = new Date(), rows = findBallot(query, now), search = ballotQuerySearch(query), counts = OFFICES.map((office) => ({ office, counts: routeCounts(office) })), house = counts[0]!.counts;
  return (
    <Shell>
      <main id="content" className="page calendar-page ballot-page">
        <header className="tool-hero">
          <p className="eyebrow">PLANNING TOOL · CHECKED {fmtDate(BALLOT_CHECKED_ON).toUpperCase()}</p>
          <h1>Getting on the ballot</h1>
          <p className="lede">What a candidate has to hand in to be on the Democratic primary ballot, state by state. In {fmtCount(house.fee + house.either + house.declaration)} states you can run for U.S. House with a fee or a form alone. In the other {fmtCount(house.signatures + house.both + house.convention)} you need signatures, or a vote at the party’s convention.</p>
        </header>

        <section className="record-section" aria-labelledby="ways-title">
          <h2 id="ways-title">What it takes, by office</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="States by what a candidate has to hand in">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">States that ask for</th>{OFFICES.map((office) => <th key={office} scope="col">{CHAMBER_NAMES[office]}</th>)}</tr></thead>
              <tbody>{ROUTES.map((route) => <tr key={route}><th scope="row">{ROUTE_NAMES[route]}</th>{counts.map((one) => <td key={one.office}>{one.counts[route] === 0 ? "0" : <Link prefetch={false} href={`/ballot-access${ballotQuerySearch({ office: one.office, route })}#list`}>{fmtCount(one.counts[route])}<span className="sr-only"> for {CHAMBER_NAMES[one.office]}: {ROUTE_NAMES[route].toLowerCase()}</span></Link>}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">The District of Columbia is counted with the states: its delegate under U.S. House, its mayor under governor and its council under state senate. Nebraska has one legislative chamber, counted under state senate.</p>
        </section>

        <section className="record-section" id="list" aria-labelledby="ballot-list">
          <h2 id="ballot-list">State by state</h2>
          <form key={search} className="finder-filters" method="get" action="/ballot-access#list">
            <label>Office<select name="office" defaultValue={query.office}>{OFFICES.map((office) => <option key={office} value={office}>{CHAMBER_NAMES[office]}</option>)}</select></label>
            <label>What it takes<select name="route" defaultValue={query.route}><option value="">Anything</option>{options(ROUTE_NAMES)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{options(BALLOT_SORTS)}</select></label>
            <div className="finder-actions"><button>Show states</button><Link prefetch={false} href="/ballot-access#list">Clear</Link></div>
          </form>
          <div className="finder-count"><h3>{CHAMBER_NAMES[query.office]}: {places(rows)}</h3><div><a className="button" href="/ballot-access/ballot-access.csv" download>Every office as CSV</a></div></div>
          {rows.length > 0 ? <div className="table-wrap" tabIndex={0} role="region" aria-label={`Getting on the ballot for ${CHAMBER_NAMES[query.office]}`}>
            <table className="calendar-table ballot-table">
              <thead><tr><th scope="col">State</th><th scope="col">What to hand in</th><th scope="col">File by</th></tr></thead>
              <tbody>{rows.map((row) => <Row key={row.rule.stateCode} row={row} now={now} />)}</tbody>
            </table>
          </div> : <p className="seat-gap">No state asks for that for this office. <Link prefetch={false} href={`/ballot-access${ballotQuerySearch({ ...query, route: "" })}#list`}>Show every state</Link></p>}
        </section>

        <section className="finder-reading" aria-labelledby="ballot-reading">
          <h2 id="ballot-reading">How to read this</h2>
          <ul>
            <li>This is for the Democratic primary. Every party’s candidates share one primary ballot in Alaska, California and Washington, for governor and the legislature in Louisiana and for the legislature in Nebraska, so the rule there is the same for all of them. An independent candidate has other rules, usually with more signatures.</li>
            <li>Most of these come from the 2026 rules or from the law as it stands now. Fees tied to a salary change when the salary does, and a signature count that is a share of voters is worked out again each time. Each row says what it was taken from.</li>
            <li><strong>Collect more than you need.</strong> Opponents check petitions line by line, and signatures from people who are not registered, live outside the district or signed for someone else are struck. Left Field plans for {CUSHION * 100 - 100}% extra and {SIGNATURES_AN_HOUR} signatures an hour. Both are guesses to replace with your own count after the first weekend.</li>
            <li>Many states also want a statement of candidacy, a financial disclosure or a campaign committee by a day of their own. Those are not listed here.</li>
            <li>A missed detail can keep a candidate off the ballot. Confirm every number with the state’s election office before you rely on it, and <Link href="/corrections">tell us if one is wrong</Link>. This is not legal advice.</li>
            <li>The days themselves are in the <Link href="/calendar">filing calendar</Link>. For mayor or council, see <Link href="/cities">city elections</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
