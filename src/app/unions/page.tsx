import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, Shell } from "@/components/presentational";
import { UnionTable, UnionWinners, unionSpanWords } from "@/components/union-elections";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";
import { findUnionElections, OUTCOMES, parseUnionQuery, tally, unionElections, UNION_FAMILIES, UNION_SORTS, unionQuerySearch, unionStates } from "@/lib/union-elections";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/unions", "Where workers voted on a union", "Union elections at private workplaces since October 2020, by state, city and union, with the count at each. Seat pages show the ones in that district.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const options = (choices: Readonly<Record<string, string>>) => Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const stateName = (code: string): string => US_STATE_NAMES[code] ?? ({ PR: "Puerto Rico", GU: "Guam", VI: "U.S. Virgin Islands" } as Readonly<Record<string, string>>)[code] ?? code;

export default async function UnionsPage({ searchParams }: Props) {
  const params = await searchParams, query = parseUnionQuery(params), found = findUnionElections(query), view = paginate(found, typeof params.page === "string" ? params.page : ""), search = unionQuerySearch(query), counted = tally(found), all = unionElections();
  return (
    <Shell>
      <main id="content" className="page finder-page unions-page">
        <header className="tool-hero">
          <p className="eyebrow">{fmtCount(all.length)} ELECTIONS</p>
          <h1>Where workers voted on a union</h1>
          <p className="lede">Every union election at a private workplace in cases the National Labor Relations Board closed {unionSpanWords()}. A union that has just won an election knows how to find people and turn them out, so look for one before starting a campaign. Each city here opens the seats it votes for, and each seat’s page lists the elections in its district.</p>
        </header>

        <form key={search} className="finder-filters" method="get">
          <label className="wide">Search<input name="q" defaultValue={query.q} placeholder="Workplace, city or local" /></label>
          <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{unionStates().map((code) => <option key={code} value={code}>{stateName(code)}</option>)}</select></label>
          <label>Union<select name="union" defaultValue={query.union}><option value="">Any union</option>{UNION_FAMILIES.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label>Result<select name="outcome" defaultValue={query.outcome}><option value="">Won or lost</option>{options(OUTCOMES)}</select></label>
          <label>Order<select name="sort" defaultValue={query.sort}>{options(UNION_SORTS)}</select></label>
          <div className="finder-actions wide"><button>Show elections</button><Link prefetch={false} href="/unions">Clear</Link></div>
        </form>

        <div className="finder-count">
          <h2>{fmtCount(found.length)} {found.length === 1 ? "election" : "elections"}{found.length > 0 && <small> {fmtCount(counted.won)} won by the union</small>}</h2>
          {found.length > 0 && <div><a className="button" href={`/unions/union-elections.csv${search}`} download>Download as CSV</a></div>}
        </div>
        {!query.union && <UnionWinners tally={counted} />}
        {found.length > 0 ? (
          <>
            <UnionTable rows={view.rows} label="Union elections that match" seats />
            <nav className="pagination" aria-label="Union election pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/unions${unionQuerySearch(query, view.page - 1)}`} rel="prev">← Previous 50</Link> : <span />}
              <p>Elections {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/unions${unionQuerySearch(query, view.page + 1)}`} rel="next">Next 50 →</Link> : <span />}
            </nav>
          </>
        ) : <section className="empty"><h2>No elections match all of these.</h2><p>Remove one filter at a time, or <Link prefetch={false} href="/unions">start again</Link>.</p></section>}

        <section className="finder-reading" aria-labelledby="unions-reading">
          <h2 id="unions-reading">How to read this</h2>
          <ul>
            <li>The Board runs elections at most private employers. Teachers, state and city workers, railroads and airlines vote under other laws, so a union that is strong in those jobs looks weaker here than it is.</li>
            <li>A union is counted as the winner when the Board certified it, or when more votes were cast for it than against. Winning a vote is not yet winning a contract, and the reports do not say which came later.</li>
            <li>“Vote on ending the union” means workers petitioned to remove one they already had. A win there means it stayed.</li>
            <li>The reports name the city of the workplace. In a city that several districts share, a seat’s page gives the city’s count and does not guess which side of the line a workplace is on.</li>
            <li>Locals are grouped under their national union by name. The union’s name in the table is as the Board printed it.</li>
          </ul>
          <p>Source: <a href="https://www.nlrb.gov/reports/agency-performance/election-reports">National Labor Relations Board election reports</a>, read each week.</p>
        </section>
      </main>
    </Shell>
  );
}
