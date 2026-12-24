import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PrecinctSummary, PrecinctTable } from "@/components/seat-precincts";
import { fmtCount, Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { primariesFor } from "@/lib/primary-precincts";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";
import { CHAMBER_NAMES, seatFactsFor } from "@/lib/seat-facts";
import { isOrder, orderPrecincts, precinctsFor, precinctSource, PRECINCT_ORDERS, type PrecinctOrder } from "@/lib/seat-precincts";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const LONGEST = 60;
const one = (value: string | string[] | undefined): string => (typeof value === "string" ? value : "").trim().slice(0, LONGEST);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const seat = seatFactsFor((await params).id);
  return seat ? { ...pageMetadata(`/priorities/${encodeURIComponent(seat.id)}/precincts`, `Precincts: ${seat.label}`, `Where the 2024 votes in ${seat.label} came from, precinct by precinct.`), robots: { index: false, follow: true } } : { title: "Seat not found", robots: { index: false, follow: false } };
}

export default async function PrecinctsPage({ params, searchParams }: Props) {
  const seat = seatFactsFor((await params).id);
  if (!seat) notFound();
  const { list, reason } = precinctsFor(seat), given = await searchParams, home = `/priorities/${encodeURIComponent(seat.id)}`;
  const q = one(given.q), race = list?.race != null, asked = isOrder(given.sort) ? given.sort : "harris", sort: PrecinctOrder = asked === "behind" && !race ? "harris" : asked;
  const found = list ? orderPrecincts(list.precincts, sort, q) : [], view = paginate(found, one(given.page));
  const href = (page: number): string => { const out = new URLSearchParams(); if (q) out.set("q", q); if (sort !== "harris") out.set("sort", sort); if (page > 1) out.set("page", String(page)); return `${home}/precincts${out.size ? `?${out}` : ""}`; };
  return (
    <Shell>
      <main id="content" className="page finder-page precincts-page">
        <Link className="back-link" prefetch={false} href={home}>← {seat.label}</Link>
        <header className="tool-hero">
          <p className="eyebrow">PRECINCTS · 2024 GENERAL ELECTION</p>
          <h1>Where the votes are in {seat.label.replace(/-/g, "\u2011")}</h1>
          <p className="lede">{CHAMBER_NAMES[seat.chamber]}, held by {seat.holder}. A small campaign cannot knock on every door. This list shows which precincts to walk first.</p>
        </header>
        {!list ? <section className="empty"><h2>There is no list for this seat.</h2><p>{reason}</p></section> : (
          <>
            <section className="precinct-summary" aria-label="Summary"><PrecinctSummary list={list} /></section>
            <form key={href(1)} className="finder-filters" method="get">
              <label className="wide">Search<input name="q" defaultValue={q} maxLength={LONGEST} placeholder="Precinct, city or county" /></label>
              <label>Order<select name="sort" defaultValue={sort}>{Object.entries(PRECINCT_ORDERS).filter(([value]) => value !== "behind" || race).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <div className="finder-actions wide"><button>Show precincts</button><Link prefetch={false} href={`${home}/precincts`}>Clear</Link></div>
            </form>
            <div className="finder-count">
              <h2>{fmtCount(found.length)} {found.length === 1 ? "precinct" : "precincts"}</h2>
              <div><a className="button" href={`${home}/precincts/precincts.csv`} download>Download all as CSV</a></div>
            </div>
            {found.length > 0 ? (
              <>
                <PrecinctTable rows={view.rows} label="The district’s precincts" race={race} running={sort === "harris" && q === ""} />
                <nav className="pagination" aria-label="Precinct pages">
                  {view.page > 1 ? <Link prefetch={false} className="button" href={href(view.page - 1)} rel="prev">← Previous 50</Link> : <span />}
                  <p>Precincts {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
                  {view.page < view.pageCount ? <Link prefetch={false} className="button" href={href(view.page + 1)} rel="next">Next 50 →</Link> : <span />}
                </nav>
              </>
            ) : <section className="empty"><h2>No precinct matches “{q}”.</h2><p>Names are as the county wrote them, and many are only numbers. <Link prefetch={false} href={`${home}/precincts`}>Show them all</Link>.</p></section>}
            <p className="finder-note"><PrivateLink href={`${home}/goals`}>Split a vote goal over these precincts</PrivateLink>.</p>
            {primariesFor(seat).contests && <p className="finder-note">These are votes in a general election. <Link prefetch={false} href={`${home}/primary`}>See how the same places voted in Democratic primaries</Link>.</p>}
            {list.central.length > 0 && <section className="record-section" aria-labelledby="central-title"><h2 id="central-title">Votes counted centrally</h2><p>These are the district’s too, but the file gives no neighborhood for them.</p><PrecinctTable rows={list.central.slice(0, 50)} label="Votes counted centrally" race={race} />{list.central.length > 50 && <p className="seat-note">The largest 50 of {fmtCount(list.central.length)}. The download has the rest.</p>}</section>}
          </>
        )}
        <section className="finder-reading" aria-labelledby="precincts-reading">
          <h2 id="precincts-reading">How to use this</h2>
          <ul>
            <li>{seat.stateCode === "LA" ? "Louisiana puts every party’s candidates on one October ballot. Start with the most Harris votes: that is where most Democrats live. The returns do not say who votes in October." : "For a Democratic primary, start with the most Harris votes: that is where most Democrats live. The returns do not say who is registered or who votes in primaries."} The state’s voter list does, and it is the next thing to get.</li>
            {race && <li>For a general election, look at “Behind Harris”. It counts people who voted for Harris but not for a Democrat for this seat, so they already vote and already lean your way.</li>}
            <li>A precinct marked “this district’s part” is shared with another district. Its votes are divided by {seat.stateCode === "LA" ? "how many registered voters live in each" : seat.stateCode === "MS" ? "how many adults live in each" : "how people there voted in the legislative and congressional races"}, which makes them an estimate.</li>
            <li>Counties renumber, merge and split precincts between elections. Check the names against the county’s current map before printing walk lists.</li>
          </ul>
          <p>Source: {seat.stateCode === "LA" || seat.stateCode === "MS" ? precinctSource(seat.stateCode) : <>2024 precinct returns from the states and counties, <a href="https://electionlab.mit.edu/data">collected by the MIT Election Data and Science Lab</a>.</>} <Link prefetch={false} href="/methodology#district-votes">How precincts are placed in districts</Link>.</p>
        </section>
      </main>
    </Shell>
  );
}
