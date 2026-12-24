import type { Metadata } from "next";
import Link from "next/link";

import { PrivateLink } from "@/components/private-page";
import { fmtCount, fmtDate, fmtDollars, Shell } from "@/components/presentational";
import { ACCOUNT_SEATS, challengerBands, COST_CHAMBERS, COST_COUNTED, COST_KINDS, COST_RACES, COST_SOURCE, COST_YEARS, costNorms, costQuerySearch, COSTS_READ_ON, costYears, findCosts, membersBeaten, parseCostQuery, type CostRace } from "@/lib/legislative-costs";
import { openNorm } from "@/lib/open-primaries";
import { spendingGroups } from "@/lib/primary-challenges";
import { paginate } from "@/lib/priority-index-view";
import { listed } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/legislative-costs", "What a legislative primary costs in Massachusetts", "What candidates spent in contested Democratic primaries for state legislatures in Massachusetts since 2020, what it bought, and what the people who beat a sitting member spent.");

const spent = (value: number | null): string => value === null ? "No total" : value > 0 ? fmtDollars(value) : "Nothing";

function RaceRow({ race }: { race: CostRace }) {
  return (
    <tr>
      <th scope="row">{race.seat ? <Link prefetch={false} href={`/priorities/${encodeURIComponent(race.seat)}`}>{race.label}</Link> : race.label}<small>{race.year}{race.held ? ", member running" : ""}</small></th>
      <td><ul>{race.people.map((one) => <li key={one.name}><b>{one.name}</b>{one.member ? " (member)" : ""}: {spent(one.spent)}, {one.share.toFixed(1)}%{one.won ? ", won" : ""}</li>)}</ul></td>
    </tr>
  );
}

export default async function LegislativeCosts({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseCostQuery(params), found = findCosts(query), search = costQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const congress = Math.round(spendingGroups()[0]!.middle / 100_000) * 100_000, norms = costNorms(), years = costYears(), bands = challengerBands(), beaten = membersBeaten(), open = norms.find(({ chamber, held }) => chamber === "state_house" && !held)!, most = bands.at(-1)!, outspent = beaten.filter(({ winner, member }) => winner.spent !== null && member.spent !== null && winner.spent < member.spent).length, cheapest = [...beaten].filter(({ winner }) => winner.spent !== null).sort((left, right) => left.winner.spent! - right.winner.spent!)[0]!;
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">MASSACHUSETTS · {Math.min(...COST_YEARS)} TO {Math.max(...COST_YEARS)} · {fmtCount(COST_RACES.length)} PRIMARIES</p>
          <h1>What a legislative primary costs in Massachusetts</h1>
          <p className="lede">The middle winner of a contested Democratic primary for a house seat spent about {fmtDollars(open.winner)} when no Democratic member was running. Congress costs many times more: the middle campaign that <Link href="/challengers">beat a sitting House Democrat</Link> since 2018 paid out {fmtDollars(congress)}, and the middle winner of a safe <Link href="/open-seat-primaries">open House seat</Link> {fmtDollars(openNorm(true).middle)}.</p>
        </header>

        <section className="record-section" aria-labelledby="norms">
          <h2 id="norms">What winners spent</h2>
          <p>In the state house the figure has hardly moved: {listed(years.map(({ year, winner }) => `${fmtDollars(winner)} in ${year}`))}.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Spending by kind of primary">
            <table className="area-table money-figures cost-norms">
              <thead><tr><th scope="col">Contested primary for</th><th scope="col">Primaries</th><th scope="col">Middle winner</th><th scope="col">Half of winners</th><th scope="col">Middle runner-up</th><th scope="col">Bigger spender won</th><th scope="col">For each vote</th></tr></thead>
              <tbody>{norms.map((one) => <tr key={`${one.chamber}${one.held}`}><th scope="row">{COST_CHAMBERS[one.chamber]}, {one.held ? "member running" : "no Democratic member running"}</th><td>{one.primaries}</td><td><strong>{fmtDollars(one.winner)}</strong></td><td>{fmtDollars(one.low)} to {fmtDollars(one.high)}</td><td>{fmtDollars(one.second)}</td><td>{one.bigger} of {one.primaries}</td><td>${one.perVote.toFixed(0)}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">“For each vote” is what the middle winner spent for each vote they got. Money and support feed each other: people give to candidates who already look strong, so the bigger spender’s record is not proof that money won it.</p>
        </section>

        <section className="record-section" aria-labelledby="challengers">
          <h2 id="challengers">Running against a member</h2>
          <p>{bands.reduce((sum, { challengers }) => sum + challengers, 0)} people ran against a sitting member and reported what they spent. {most.challengers} spent over $50,000. The middle one of those got {most.share.toFixed(0)}% of the vote, and {most.won} won.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Challengers to members by what they spent">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Challenger spent</th><th scope="col">Challengers</th><th scope="col">Middle share of the vote</th><th scope="col">Won</th></tr></thead>
              <tbody>{bands.map((one) => <tr key={one.label}><th scope="row">{one.label}</th><td>{one.challengers}</td><td>{one.share.toFixed(0)}%</td><td>{one.won}</td></tr>)}</tbody>
            </table>
          </div>
          <h3 className="cost-beat">The {beaten.length} who beat a member</h3>
          <p>{cheapest.winner.name} did it on the least, {fmtDollars(cheapest.winner.spent!)}. {outspent} of the {beaten.length} spent less than the member they beat.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Challengers who beat a member">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Challenger</th><th scope="col">Spent</th><th scope="col">Share</th><th scope="col">Member</th><th scope="col">Spent</th></tr></thead>
              <tbody>{beaten.map(({ race, winner, member }) => <tr key={race.id}><th scope="row">{winner.name}<small>{race.label}, {race.year}</small></th><td>{spent(winner.spent)}</td><td>{winner.share.toFixed(1)}%</td><td>{member.name}</td><td>{spent(member.spent)}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="use">
          <h2 id="use">Use it for your own seat</h2>
          <p><PrivateLink href="/tools/campaign-math">Count the votes</PrivateLink> works out a budget from the doors and mail a plan needs. Hold it against these figures. If yours is far under the lower half, ask which part of the plan is missing. Districts differ. A Massachusetts house seat has about 44,000 people. A Texas one has over 190,000, so plan on more there.</p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Every primary</h2>
          <form key={search} className="finder-filters" method="get" action="/legislative-costs#list">
            <label>Year<select name="year" defaultValue={query.year}><option value="">Every year</option>{COST_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label>Chamber<select name="chamber" defaultValue={query.chamber}><option value="">Both chambers</option>{Object.entries(COST_CHAMBERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Kind of primary<select name="kind" defaultValue={query.kind}><option value="">Any</option>{Object.entries(COST_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions"><button>Show primaries</button><Link prefetch={false} href="/legislative-costs#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "primary" : "primaries"}</h3>
            {found.length > 0 && <div><a className="button" href={`/legislative-costs/primaries.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Primaries with what each candidate spent">
              <table className="calendar-table money-table cost-races">
                <thead><tr><th scope="col">Primary</th><th scope="col">What each candidate spent and got</th></tr></thead>
                <tbody>{view.rows.map((race) => <RaceRow key={race.id} race={race} />)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Primary pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/legislative-costs${costQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Primaries {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/legislative-costs${costQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No primary here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>Massachusetts is the only state here. It publishes every candidate’s totals, which most states do not, and it sets no limit we know of on how they are used, which some states do. {fmtCount(ACCOUNT_SEATS)} of its legislative seats show what each campaign reported in 2026.</li>
            <li>“Spent” is what the candidate’s own campaign spent in the whole year. It includes the general election, which few of these seats contest. Money that outside groups spent is not in it.</li>
            <li>The figures by kind of primary use the {COST_COUNTED} primaries where both of the first two candidates filed totals. “Middle” is the median: half spent more and half less.</li>
            <li>A candidate counts as the member if they won the seat’s last election, or a special election since. Special primaries are left out.</li>
            <li>Totals are from the <a href={COST_SOURCE.url}>{COST_SOURCE.name}</a>, read on {fmtDate(COSTS_READ_ON)}. Votes are from the state’s election statistics. Every state has its own limits and reporting rules, and a campaign needs its own treasurer or lawyer for those.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
