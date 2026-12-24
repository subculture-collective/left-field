import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PrimarySummary, PrimaryTable } from "@/components/primary-precincts";
import { fmtCount, Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { fmtDay } from "@/lib/dates";
import { contestTitle, FEW_VOTES, orderPrimaryPrecincts, primariesFor, primaryOrders, primarySources, sharesInWords, unitsOf } from "@/lib/primary-precincts";
import { paginate } from "@/lib/priority-index-view";
import { CHAMBER_NAMES, seatFactsFor } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const LONGEST = 60;
const one = (value: string | string[] | undefined): string => (typeof value === "string" ? value : "").trim().slice(0, LONGEST);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const seat = seatFactsFor((await params).id);
  return seat ? { ...pageMetadata(`/priorities/${encodeURIComponent(seat.id)}/primary`, `Primary votes by precinct: ${seat.label}`, `Who won each precinct of ${seat.label} in recent Democratic primaries.`), robots: { index: false, follow: true } } : { title: "Seat not found", robots: { index: false, follow: false } };
}

export default async function PrimaryPrecinctsPage({ params, searchParams }: Props) {
  const seat = seatFactsFor((await params).id);
  if (!seat) notFound();
  const { contests, ...answer } = primariesFor(seat), given = await searchParams, home = `/priorities/${encodeURIComponent(seat.id)}`;
  const contest = contests?.find(({ id }) => id === one(given.contest)) ?? contests?.[0], orders = contest ? primaryOrders(contest) : [], sort = orders.find(([value]) => value === given.sort)?.[0] ?? "votes", q = one(given.q);
  const [unit, units] = contest?.units ?? unitsOf(seat.stateCode), a = /^[aeiou]/.test(unit) ? "An" : "A", placed = contest?.precincts.filter(({ central }) => !central) ?? [], central = contest?.precincts.filter((row) => row.central) ?? [];
  const found = orderPrimaryPrecincts(placed, sort, q), view = paginate(found, one(given.page)), sources = primarySources(seat.stateCode);
  const href = (changes: Readonly<{ contest?: string; page?: number }> = {}): string => { const out = new URLSearchParams(), id = changes.contest ?? contest?.id; if (id && id !== contests?.[0]?.id) out.set("contest", id); if (!changes.contest) { if (q) out.set("q", q); if (sort !== "votes") out.set("sort", sort); } if ((changes.page ?? 1) > 1) out.set("page", String(changes.page)); return `${home}/primary${out.size ? `?${out}` : ""}`; };
  return (
    <Shell>
      <main id="content" className="page finder-page precincts-page primary-page">
        <Link className="back-link" prefetch={false} href={home}>← {seat.label}</Link>
        <header className="tool-hero">
          <p className="eyebrow">DEMOCRATIC PRIMARIES BY {unit.toUpperCase()}</p>
          <h1>How {seat.label.replace(/-/g, "\u2011")} votes in Democratic primaries</h1>
          <p className="lede">{CHAMBER_NAMES[seat.chamber]}, held by {seat.holder}. Far fewer people vote in a primary than in November. This shows where they live and whom they chose.</p>
        </header>
        {!contest || !contests ? <section className="empty"><h2>There is no count for this seat.</h2><p>{answer.reason}</p><p><Link prefetch={false} href={`${home}/precincts`}>Its precincts by the 2024 general election</Link>, or <Link href="/primary-votes">the districts that have one</Link>.</p></section> : (
          <>
            {contests.length > 1 && <nav className="contest-choice" aria-label="Which primary"><ul>{contests.map((each) => <li key={each.id}><Link prefetch={false} href={href({ contest: each.id })} aria-current={each.id === contest.id ? "true" : undefined}><strong>{contestTitle(each)}</strong><span>{sharesInWords(each.people, each.totals, each.cast)}</span></Link></li>)}</ul></nav>}
            {answer.reason === null && answer.gap && <p className="finder-note">{answer.gap}</p>}
            <section className="precinct-summary primary-summary" aria-labelledby="result-title"><h2 id="result-title">{contestTitle(contest)}</h2><PrimarySummary contest={contest} chamber={seat.chamber} /></section>
            {placed.length > 1 && <>
              <form key={href()} className="finder-filters" method="get">
                {contest.id !== contests[0]!.id && <input type="hidden" name="contest" value={contest.id} />}
                <label className="wide">Search<input name="q" defaultValue={q} maxLength={LONGEST} placeholder={`${unit[0]!.toUpperCase()}${unit.slice(1)}, city or county`} /></label>
                <label>Order<select name="sort" defaultValue={sort}>{orders.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <div className="finder-actions wide"><button>Show {units}</button><Link prefetch={false} href={href({ contest: contest.id })}>Clear</Link></div>
              </form>
              <div className="finder-count">
                <h2>{fmtCount(found.length)} {found.length === 1 ? unit : units}</h2>
                <div><a className="button" href={`${home}/primary/primary.csv?contest=${contest.id}`} download>Download all as CSV</a></div>
              </div>
              {(sort.startsWith("share") || sort === "close") && <p className="seat-note">{units[0]!.toUpperCase() + units.slice(1)} with fewer than {FEW_VOTES} votes come last, because so few votes say little.</p>}
            </>}
            {found.length > 0 ? (
              <>
                <PrimaryTable rows={view.rows} contest={contest} label={`Votes by ${unit}`} running={sort === "votes" && q === "" && placed.length > 1} />
                {view.pageCount > 1 && <nav className="pagination" aria-label={`${unit[0]!.toUpperCase()}${unit.slice(1)} pages`}>
                  {view.page > 1 ? <Link prefetch={false} className="button" href={href({ page: view.page - 1 })} rel="prev">← Previous 50</Link> : <span />}
                  <p>{units[0]!.toUpperCase() + units.slice(1)} {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
                  {view.page < view.pageCount ? <Link prefetch={false} className="button" href={href({ page: view.page + 1 })} rel="next">Next 50 →</Link> : <span />}
                </nav>}
              </>
            ) : q ? <section className="empty"><h2>No {unit} matches “{q}”.</h2><p>Names are as the elections office wrote them, and some are only numbers. <Link prefetch={false} href={href({ contest: contest.id })}>Show them all</Link>.</p></section> : null}
            {central.length > 0 && <section className="record-section" aria-labelledby="central-title"><h2 id="central-title">Votes counted for a wider area</h2><p>These are the district’s too, but the file does not say which {unit} they came from.</p><PrimaryTable rows={central.slice(0, 50)} contest={contest} label="Votes counted for a wider area" />{central.length > 50 && <p className="seat-note">The largest 50 of {fmtCount(central.length)}. The download has the rest.</p>}</section>}
          </>
        )}
        {contest && <section className="finder-reading" aria-labelledby="primary-reading">
          <h2 id="primary-reading">How to use this</h2>
          <ul>
            <li>Start where the votes are. {a} {unit} that casts many votes in a primary will most likely do so again, and people who vote in primaries are the ones who decide yours.</li>
            <li>{a} {unit} that favored somebody like your candidate is a base to turn out. One that cast many votes and split them evenly is where to persuade. <PrivateLink href={`${home}/goals${contest ? `?race=primary&from=${contest.id}~0` : ""}`}>Split a vote goal by these votes</PrivateLink>.</li>
            <li>A primary for another office shows taste, not loyalty. People vote for a name they know, and an incumbent’s own neighborhood often stays with them.</li>
            <li>Lines move. Ask the elections office for its current map before printing walk lists.</li>
          </ul>
          {sources.length > 0 && <p>Source: {sources.map(({ label, url }, index) => <span key={url}>{index > 0 ? "; " : ""}<a href={url}>{label}</a></span>)}. Read {fmtDay(sources[0]!.readOn)}. Candidates with less than 3% are counted under “everyone else”.</p>}
          <p><Link prefetch={false} href={`${home}/precincts`}>This district’s precincts by the 2024 general election</Link> · <Link href="/primary-votes">Compare districts by one primary</Link></p>
        </section>}
      </main>
    </Shell>
  );
}
