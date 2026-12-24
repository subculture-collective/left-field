import type { Metadata } from "next";
import Link from "next/link";

import { ChallengePlot, type PlotPoint } from "@/components/challenge-plot";
import { FecFigure } from "@/components/fec-figure";
import { PrivateLink } from "@/components/private-page";
import { fmtCount, fmtDate, fmtDollars, Shell } from "@/components/presentational";
import { ENDORSEMENTS_READ_ON } from "@/lib/endorsements";
import { fecCandidatePage } from "@/lib/fec-pages";
import { findOpenPrimaries, leftByMoney, leftRuns, OPEN_PRIMARIES_READ, OPEN_PRIMARY_BACKING, OPEN_PRIMARY_KINDS, OPEN_PRIMARY_STATES, OPEN_PRIMARY_YEARS, ofRival, openNorm, openPrimaries, openPrimaryQuerySearch, paidBands, parseOpenPrimaryQuery, SAFE_LEAD, type OpenCandidate, type OpenRace, type OpenRun, type Tally } from "@/lib/open-primaries";
import { outsideQuerySearch } from "@/lib/outside-money";
import { paginate } from "@/lib/priority-index-view";
import { listed } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/open-seat-primaries", "What it takes to win an open House seat", "Democratic primaries for the House since 2018 with no sitting member running: what the winners paid out, how big the fields were, and how the candidates the left backed did.");

const FIRST = Math.min(...OPEN_PRIMARY_YEARS), LAST = Math.max(...OPEN_PRIMARY_YEARS);
const paid = (one: OpenCandidate): string => one.paid === null ? "no payments reported" : fmtDollars(one.paid);
const outOf = ({ won, candidates }: Tally) => candidates === 0 ? <>None ran</> : <><strong>{won} of {candidates}</strong><small>{Math.round((100 * won) / candidates)}%</small></>;

/* The plot: a campaign's money against its best-funded rival's, on a scale where each step is ten times the last, and its share of the vote. */
const LOW = -2.2, HIGH = 1.1, TOP = 90;
const across = (ratio: number): number => 1 + ((Math.min(HIGH, Math.max(LOW, Math.log10(Math.max(ratio, 0.0001)))) - LOW) / (HIGH - LOW)) * 98;
const surname = (name: string): string => name.replace(/,? (Jr\.|Sr\.|II|III)$/, "").split(" ").at(-1)!;
const plotPoints = (runs: readonly OpenRun[], named: readonly OpenRun[]): readonly PlotPoint[] => runs.map((run) => {
  const { race, one, rival } = run, ratio = ofRival(run), place = named.indexOf(run);
  return {
    id: `${race.id}-${one.name}`, x: across(ratio), y: (one.share / TOP) * 100, won: one.won, title: `${one.name}, ${race.seat} ${race.year}`,
    detail: `${one.share.toFixed(1)}%${one.won ? ", won" : ""}. Paid out ${one.paid === null ? "nothing it reported" : fmtDollars(one.paid)}. ${rival > 0 ? `The best-funded rival paid out ${fmtDollars(rival)}.` : "No rival reported payments."}`,
    ...(place >= 0 ? { label: { text: surname(one.name), side: place % 2 === 0 ? "left" as const : "right" as const } } : {}),
  };
}).sort((left, right) => Number(left.won) - Number(right.won));

const MOST = 5;
function RaceRow({ race }: { race: OpenRace }) {
  const shown = race.candidates.filter(({ left }, index) => index < MOST || left), rest = race.candidates.length - shown.length, helped = race.candidates.some(({ outside }) => outside > 0);
  return (
    <tr>
      <th scope="row">{race.seat}<small>{race.year}. Won in November by {race.november < 1 ? "under 1 point" : `${Math.round(race.november)} points`}</small>{helped && <Link prefetch={false} className="open-outside" href={`/outside-money${outsideQuerySearch({ state: race.stateCode, year: String(race.year) })}#${race.id}`}>Outside money<span className="sr-only"> in {race.seat}, {race.year}</span></Link>}</th>
      <td><ul>
        {shown.map((one) => <li key={one.name}><b>{one.name}</b>: <FecFigure page={one.paid === null ? null : fecCandidatePage(one.person, race.year)}>{paid(one)}</FecFigure>, {one.share.toFixed(1)}%{one.won ? race.runoff && one.runoff !== null ? ", won the runoff" : ", won" : ""}{one.left && <> <span className="open-backed">{one.union ? "Backed by the left and a union" : "Backed by the left"}</span></>}</li>)}
        {rest > 0 && <li>And {rest} {rest === 1 ? "other" : "others"}</li>}
      </ul></td>
    </tr>
  );
}

export default async function OpenSeatPrimaries({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseOpenPrimaryQuery(params), found = findOpenPrimaries(query), search = openPrimaryQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const all = openPrimaries(), safe = openNorm(true), close = openNorm(false), norms = [["Safe seats", safe], ["Closer seats", close]] as const, bands = paidBands(true), others = paidBands(false);
  const small = bands.slice(0, 2).reduce((sum, one) => ({ candidates: sum.candidates + one.candidates, won: sum.won + one.won }), { candidates: 0, won: 0 });
  const runs = leftRuns(), rows = leftByMoney(), add = (pick: (row: typeof rows[number]) => Tally, picked: readonly typeof rows[number][]): Tally => picked.map(pick).reduce((sum, one) => ({ candidates: sum.candidates + one.candidates, won: sum.won + one.won })), enough = add(({ left }) => left, rows.slice(0, 2)), short = rows[2]!.left, theirs = add((row) => row.others, rows.slice(0, 2));
  const upsets = runs.filter((run) => run.one.won && ofRival(run) < 0.5).sort((left, right) => left.race.year - right.race.year), least = safe.least;
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">{FIRST} TO {LAST} · {fmtCount(all.length)} PRIMARIES · FEC REPORTS</p>
          <h1>What it takes to win an open House seat</h1>
          <p className="lede">Since {FIRST}, {fmtCount(all.length)} Democratic primaries with no sitting member running have picked somebody who went on to Congress. In safe seats, the middle winner’s campaign had paid out {fmtDollars(safe.middle)} by primary day. The one who won on the least, {least.winner.name} in {least.race.year}, had paid out {fmtDollars(least.winner.paid ?? 0)}.</p>
        </header>

        <section className="record-section" aria-labelledby="norms">
          <h2 id="norms">What winners paid out</h2>
          <p>A seat counts as safe here if the Democrat went on to win in November by {SAFE_LEAD} points or more. There the primary decides who goes to Congress. The closer seats are mostly ones a Republican held.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="What winners of open House primaries paid out">
            <table className="area-table money-figures cost-norms">
              <thead><tr><th scope="col">Kind of seat</th><th scope="col">Primaries</th><th scope="col">Middle winner</th><th scope="col">Half of winners</th><th scope="col">Middle field</th><th scope="col">Middle winning share</th><th scope="col">Biggest spender won</th></tr></thead>
              <tbody>{norms.map(([label, one]) => <tr key={label}><th scope="row">{label}</th><td>{one.primaries}</td><td><strong>{fmtDollars(one.middle)}</strong></td><td>{fmtDollars(one.low)} to {fmtDollars(one.high)}</td><td>{one.field} people</td><td>{Math.round(one.share)}%</td><td>{one.biggest} of {one.primaries}</td></tr>)}</tbody>
            </table>
          </div>
          <p>That is the campaign’s own money. In safe seats, <Link href="/outside-money">outside groups</Link> spent $100,000 or more for {safe.helped} of the {safe.primaries} winners on top of it.</p>
        </section>

        <section className="record-section" aria-labelledby="bands">
          <h2 id="bands">How often each budget won</h2>
          <p>Of the {fmtCount(small.candidates)} people who paid out under $250,000 in a safe seat, {small.won === 0 ? "nobody" : small.won} won.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Candidates and winners by what they paid out">
            <table className="area-table money-figures open-bands">
              <thead><tr><th scope="col">Paid out by primary day</th><th scope="col">Safe seats: ran</th><th scope="col">Won</th><th scope="col">Closer seats: ran</th><th scope="col">Won</th></tr></thead>
              <tbody>{bands.map((one, index) => <tr key={one.label}><th scope="row">{one.label}</th><td>{one.candidates}</td><td>{one.won}</td><td>{others[index]!.candidates}</td><td>{others[index]!.won}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="left">
          <h2 id="left">Candidates the left backed</h2>
          <p className="money-say">Groups on the left backed {fmtCount(runs.length)} people in these primaries. Of the {enough.candidates} who paid out at least half of what their best-funded rival did, <strong>{enough.won} won</strong>. Of the {short.candidates} who paid out less than half, <strong>{short.won} did</strong>.</p>
          <p className="plot-key"><span><i className="won" /> Won</span><span><i /> Lost</span><span>Up: share of the vote. Across: money paid out, against the best-funded rival’s.</span></p>
          <ChallengePlot points={plotPoints(runs, [...upsets].sort((left, right) => right.one.share - left.one.share))} split={across(0.5)} up={[0, 20, 40, 60, 80].map((share) => ({ at: (share / TOP) * 100, text: `${share}%` }))} across={([[0.01, "A hundredth"], [0.1, "A tenth"], [0.5, "Half"], [1, "Equal"], [10, "Ten times"]] as const).map(([ratio, text]) => ({ at: across(ratio), text }))} summary={`One dot for each of ${runs.length} candidates the left backed, by money paid out against the best-funded rival's and share of the vote. Nearly every winner is to the right of the line at half. The table below has the counts.`} />
          <div className="table-wrap" tabIndex={0} role="region" aria-label="How candidates the left backed did, by money">
            <table className="area-table money-figures open-left">
              <thead><tr><th scope="col">Paid out by primary day</th><th scope="col">Backed by the left: won</th><th scope="col">In safe seats</th><th scope="col">With a union too</th><th scope="col">Everybody else</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td>{outOf(row.left)}</td><td>{outOf(row.safe)}</td><td>{outOf(row.union)}</td><td>{outOf(row.others)}</td></tr>)}</tbody>
            </table>
          </div>
          <p>With at least half of the top rival’s money, people the left backed won {Math.round((100 * enough.won) / enough.candidates)}% of the time and everybody else {Math.round((100 * theirs.won) / theirs.candidates)}%. The {upsets.length} who won with less than half were {listed(upsets.map(({ race, one }) => `${one.name} (${race.seat}, ${race.year})`))}.</p>
          <p className="seat-note">Money and support feed each other. Donors give to candidates who already look strong, and so do endorsers, so this does not prove that money or an endorsement won any of these. It does say what to ask before backing somebody: can the campaign raise half of what its best-funded rival will?</p>
        </section>

        <section className="record-section" aria-labelledby="use">
          <h2 id="use">Use it for a seat</h2>
          <p><Link href="/open-seats?chamber=federal">The list of open seats in Congress</Link> grows as members announce, and <Link href="/may-open">who usually leaves, and when they say so</Link>, shows where to look before they do. <PrivateLink href="/tools/campaign-math">Count the votes</PrivateLink> turns a seat’s own turnout into a budget, using what these winners paid for each vote. If a member is running, see <Link href="/challengers">what it takes to beat one</Link> instead.</p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Every primary</h2>
          <form key={search} className="finder-filters" method="get" action="/open-seat-primaries#list">
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{OPEN_PRIMARY_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Year<select name="year" defaultValue={query.year}><option value="">Every year</option>{OPEN_PRIMARY_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label>November<select name="kind" defaultValue={query.kind}><option value="">Any result</option>{Object.entries(OPEN_PRIMARY_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Candidates<select name="by" defaultValue={query.by}><option value="">Anyone</option>{Object.entries(OPEN_PRIMARY_BACKING).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions"><button>Show primaries</button><Link prefetch={false} href="/open-seat-primaries#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "primary" : "primaries"}</h3>
            {found.length > 0 && <div><a className="button" href={`/open-seat-primaries/primaries.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Open House primaries with what each candidate paid out">
              <table className="calendar-table money-table cost-races open-races">
                <thead><tr><th scope="col">Primary</th><th scope="col">What each campaign paid out and the share of the vote it got</th></tr></thead>
                <tbody>{view.rows.map((race) => <RaceRow key={race.id} race={race} />)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Primary pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/open-seat-primaries${openPrimaryQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Primaries {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/open-seat-primaries${openPrimaryQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No primary here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>“Paid out” is every payment over $200 that a campaign listed in its reports to the Federal Election Commission, up to the day of the primary, or of the runoff where there was one. Smaller payments and unpaid bills are not in it. The figure in the list opens the campaign’s page at the FEC, which counts the whole two years.</li>
            <li>“Middle” is the median: half were above it and half below.</li>
            <li>Only primaries whose winner went on to Congress are here, so that every one was for a seat a Democrat could win. A primary for a seat Republicans kept often costs less.</li>
            <li>“The left” is the groups under that heading on <Link href="/endorsements">the endorsements page</Link>, plus Bernie Sanders and Alexandria Ocasio-Cortez. It runs from the Democratic Socialists of America to the Congressional Progressive Caucus. The lists are Wikipedia’s, read on {fmtDate(ENDORSEMENTS_READ_ON)}, and they miss some.</li>
            <li>Shares of the vote are from the first round. The first {MOST} finishers are shown, and anyone the left backed. The CSV has everyone.</li>
            <li>California, Washington and Louisiana put every party on one ballot, as Alaska has since 2022, so they have no Democratic primary to count. Special elections are left out.</li>
            <li>Votes are the FEC’s for 2018 to 2022, the states’ own counts for 2026, and Wikipedia’s state pages for 2024, used under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Payments were read on {fmtDate(OPEN_PRIMARIES_READ)}.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
