import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fragment } from "react";

import { wholeShare } from "@/components/key-votes";
import { roundShare } from "@/components/money-mix";
import { Shell, fmtCount, fmtDate, fmtDollars } from "@/components/presentational";
import { KeepTicked } from "@/components/keep-seat";
import { listed } from "@/components/registered-line";
import { Gap, GeneralCell, NextCell, PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { cityHref, cityOfArea, filingClosed } from "@/lib/city-elections";
import { areaLabel, MOST_REGIONS, onlyArea, regionLabel, searchAreas } from "@/lib/district-areas";
import { paginate } from "@/lib/priority-index-view";
import { CHAMBER_NAMES, seatFacts, type SeatFacts } from "@/lib/seat-facts";
import { recordForSeat } from "@/lib/congress-record";
import { votesForSeat } from "@/lib/key-votes";
import { moneyForSeat } from "@/lib/member-money";
import { BALLOT_CHOICES, BILL_CHOICES, findSeats, GENERAL_CHOICES, ISSUE_CHOICES, MONEY_CHOICES, parseSeatQuery, PARTY_CHOICES, PEOPLE_CHOICES, PRESIDENT_CHOICES, PRIMARY_CHOICES, SCORED_CHOICES, SEAT_PRESETS, seatQuerySearch, SHARE_STEPS, SIGNED_CHOICES, SORT_CHOICES, SUPPORT_STEPS, VOTES_CHOICES } from "@/lib/seat-finder";
import { pageMetadata } from "@/lib/seo";
import { QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/find", "Find a seat", "Every U.S. House, Senate, governor and state-legislative seat, filtered by how the holder won, how the district voted and who lives there. Download any list as a spreadsheet.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const options = (choices: Readonly<Record<string, string | Readonly<{ label: string }>>>) =>
  Object.entries(choices).map(([value, choice]) => <option key={value} value={value}>{typeof choice === "string" ? choice : choice.label}</option>);

/** Whole percents, but a district that only touches the area never reads as none or all of it. */
const share = (value: number): string => value < 1 ? "under 1%" : value > 99 && value < 99.95 ? "over 99%" : `${Math.round(value)}%`;
const questions = Object.fromEntries(Object.entries(ISSUE_CHOICES).filter(([key]) => !(key in QUESTION_TOPICS)));

const MoneyFrom = ({ seat }: { seat: SeatFacts }) => {
  const row = moneyForSeat(seat);
  if (!row) return <Gap reason={seat.chamber === "house" || seat.chamber === "senate" ? "The holder has left Congress." : "Only members of Congress report to the FEC."} />;
  return <>{row.raised ? <><strong>{roundShare(row.raised.share.small)}</strong><small>from small donors, {roundShare(row.raised.share.pacs)} from PACs</small></> : "No total for 2026"}<small>{row.aipac.since > 0 ? `${fmtDollars(row.aipac.since)} through AIPAC’s PAC` : "None through AIPAC’s PAC"}</small></>;
};
const Voted = ({ seat }: { seat: SeatFacts }) => {
  const row = votesForSeat(seat);
  if (!row) return <Gap reason={seat.chamber === "house" || seat.chamber === "senate" ? "The holder has left Congress." : "Only members of Congress have roll-call votes here."} />;
  return row.side === "D" ? <><strong>{row.against} of {row.counted}</strong><small>against the left{row.crossedShare !== null && `, ${wholeShare(row.crossedShare)} with most Republicans`}</small></> : <Gap reason="These votes split Democrats. Republicans were against the left on almost all of them." />;
};
const BillsSigned = ({ seat }: { seat: SeatFacts }) => { const found = recordForSeat(seat); return found ? <>{found.signed} of {found.open}</> : <Gap reason={seat.chamber === "house" || seat.chamber === "senate" ? "The holder has left Congress." : "Only members of Congress have a bill record here."} />; };

export default async function FindSeat({ searchParams }: Props) {
  const params = await searchParams, query = parseSeatQuery(params), regions = query.area ? query.area.split(",") : [];
  const withRegions = (codes: readonly string[]): string => seatQuerySearch({ ...query, area: codes.join(","), sort: query.sort === "area" && codes.length === 0 ? "rank" : query.sort });
  // A name that can mean only one place goes straight to its seats, so the address always holds the place itself.
  const place = typeof params.place === "string" ? params.place.trim().slice(0, 80) : "", only = place ? onlyArea(place) : null;
  if (only) redirect(`/find${withRegions([...regions, only.code])}`);
  const now = new Date(), cities = regions.flatMap((code) => cityOfArea(code) ?? []);
  const choices = place ? searchAreas(place) : [], chosen = regions.map((code) => ({ code, label: regionLabel(code) }));
  const seats = seatFacts(), found = findSeats(seats, query);
  const view = paginate(found, typeof params.page === "string" ? params.page : ""), search = seatQuerySearch(query);
  const states = [...new Set(seats.map((seat) => seat.stateCode))].sort();
  const years = [...new Set(seats.map((seat) => seat.nextElection).filter((year): year is number => year !== null))].sort();
  const presets = SEAT_PRESETS.map((preset) => { const target = parseSeatQuery(Object.fromEntries(new URLSearchParams(seatQuerySearch({ ...preset.query, area: query.area })))); return { preset, href: seatQuerySearch(target), count: findSeats(seats, target).length }; }).filter(({ count }) => count > 0);
  const showMoney = Boolean(query.money) || query.sort === "small_donors" || query.sort === "aipac";
  const showVotes = Boolean(query.votes) || query.sort === "against_left";
  const extras = [query.people, query.issue, query.bill, query.money, query.votes, query.scored, query.share, query.support].some(Boolean);
  return (
    <Shell>
      <main id="content" className="page finder-page">
        <header className="tool-hero">
          <p className="eyebrow">SEAT FINDER · {fmtCount(seats.length)} SEATS</p>
          <h1>Find a seat</h1>
          <p className="lede">
            Every seat Left Field covers, scored or not. Start from a county, city or town, or filter by how the holder won, how the district voted for president and on ballot questions, and who lives there. The address of this page keeps your choices, so a list can be shared.
          </p>
        </header>

        <section className="finder-place" aria-labelledby="place-title">
          <form className="tool-start" method="get">
            <h2 id="place-title"><label htmlFor="place">{chosen.length ? "Add another place" : "Start from your area"}</label></h2>
            {[...new URLSearchParams(search)].map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
            <span><input id="place" name="place" defaultValue={place} placeholder="County, city or town" autoComplete="off" disabled={chosen.length >= MOST_REGIONS} /><button className="button">{chosen.length ? "Add it" : "Show its seats"}</button></span>
            <small>{chosen.length >= MOST_REGIONS ? `${MOST_REGIONS} places is the most one list can hold.` : <>Every seat its residents vote for, from the legislature to Congress. Add places to cover a chapter’s whole territory, or <Link prefetch={false} href={query.state ? `/states/${query.state}` : "/states"}>read the whole state</Link>.</>}</small>
          </form>
          {place && (choices.length > 0
            ? <div role="status"><p>Which “{place}”?</p><ul className="seat-search-found">{choices.map((area) => <li key={area.code}><Link prefetch={false} href={`/find${withRegions([...regions, area.code])}`}><strong>{areaLabel(area)}</strong> <span>{fmtCount(area.people)} people</span></Link></li>)}</ul></div>
            : <p className="seat-gap" role="status">No county, city or town matches “{place}”. Try the county, or add the state: “Springfield, IL”.</p>)}
          {chosen.length > 0 && <ul className="finder-regions" aria-label="Chosen places">{chosen.map(({ code, label }) => <li key={code}>{label} <Link prefetch={false} href={`/find${withRegions(regions.filter((other) => other !== code))}`} aria-label={`Remove ${label}`}>Remove</Link></li>)}</ul>}
        </section>

        {presets.length > 0 && <section aria-labelledby="presets-title" className="finder-presets">
          <h2 id="presets-title">{query.area ? "Questions about this area" : "Start from a question"}</h2>
          <ul>
            {presets.map(({ preset, href, count }) => {
              return (
                <li key={preset.title}>
                  <Link prefetch={false} href={`/find${href}`} aria-current={href === search ? "true" : undefined}>
                    <strong>{fmtCount(count)}</strong>
                    <span>{preset.title}</span>
                  </Link>
                  <p>{preset.why}</p>
                </li>
              );
            })}
          </ul>
        </section>}

        {/* Keyed, so the choices follow a link that changes them without a new document. */}
        <form key={search} className="finder-filters" method="get">
          {query.area && <input type="hidden" name="area" value={query.area} />}
          <label className="wide">Search<input name="q" defaultValue={query.q} placeholder="State, district or holder" /></label>
          <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{states.map((code) => <option key={code}>{code}</option>)}</select></label>
          <label>Office<select name="chamber" defaultValue={query.chamber}><option value="">All offices</option>{options(CHAMBER_NAMES)}</select></label>
          <label>Held by<select name="party" defaultValue={query.party}><option value="">Any party</option>{options(PARTY_CHOICES)}</select></label>
          <label>Next election<select name="next" defaultValue={query.next}><option value="">Any year</option>{years.map((year) => <option key={year}>{year}</option>)}</select></label>
          <label>Open or special<select name="ballot" defaultValue={query.ballot}><option value="">Any seat</option>{options(BALLOT_CHOICES)}</select></label>
          <label>Last primary<select name="primary" defaultValue={query.primary}><option value="">Any result</option>{options(PRIMARY_CHOICES)}</select></label>
          <label>Last general<select name="general" defaultValue={query.general}><option value="">Any result</option>{options(GENERAL_CHOICES)}</select></label>
          <label>President, 2024<select name="president" defaultValue={query.president}><option value="">Any result</option>{options(PRESIDENT_CHOICES)}</select></label>
          <label>Order<select name="sort" defaultValue={query.sort}>{options(SORT_CHOICES)}</select></label>
          <details className="wide" open={extras}>
            <summary>Issues, bills, votes, donors, people and score</summary>
            <div>
              <label>Voted on<select name="issue" defaultValue={query.issue}><option value="">Any issue</option>{options(QUESTION_TOPICS)}<optgroup label="One question">{options(questions)}</optgroup></select></label>
              <label>With at least<select name="support" defaultValue={query.support ?? ""}><option value="">Any share</option>{SUPPORT_STEPS.map((step) => <option key={step} value={step}>{step}% on the left’s side</option>)}</select></label>
              <label>Bill in Congress<select name="bill" defaultValue={query.bill}><option value="">Any bill</option>{options(BILL_CHOICES)}</select></label>
              <label>The member<select name="signed" defaultValue={query.signed}><option value="">Signed or not</option>{options(SIGNED_CHOICES)}</select></label>
              <label>Votes in Congress<select name="votes" defaultValue={query.votes}><option value="">Any record</option>{options(VOTES_CHOICES)}</select></label>
              <label>Who pays the member<select name="money" defaultValue={query.money}><option value="">Anyone</option>{options(MONEY_CHOICES)}</select></label>
              <label>Who lives there<select name="people" defaultValue={query.people}><option value="">Anyone</option>{options(PEOPLE_CHOICES)}</select></label>
              <label>At least<select name="share" defaultValue={query.share ?? ""}><option value="">Any share</option>{SHARE_STEPS.map((step) => <option key={step} value={step}>{step}%</option>)}</select></label>
              <label>Priority score<select name="scored" defaultValue={query.scored}><option value="">Scored or not</option>{options(SCORED_CHOICES)}</select></label>
            </div>
          </details>
          <div className="finder-actions wide">
            <button>Show seats</button>
            <Link prefetch={false} href="/find">Clear</Link>
          </div>
        </form>

        <div className="finder-count">
          <h2>{fmtCount(found.length)} {found.length === 1 ? "seat" : "seats"}{chosen.length > 0 && <small> with voters in {chosen.length > 3 ? `${chosen.length} places` : chosen.map(({ label }) => label).join(" or ")}</small>}</h2>
          {/* A download must not be fetched ahead of the click, so this is a plain link. */}
          {found.length > 0 && <div><button className="button" form="compare-seats">Compare ticked seats</button><KeepTicked form="compare-seats" /><a className="button" href={`/find/seats.csv${search}`} download>Download as CSV</a></div>}
        </div>
        {cities.length > 0 && <p className="finder-note">{cities.map((city, index) => <Fragment key={city.id}>{index > 0 && " "}{city.city} votes for {listed(city.offices.map(({ name }) => name.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase())))} in 2027. <Link prefetch={false} href={cityHref(city, now)}>{city.deadline.date === null ? "What is known about filing" : filingClosed(city, now) ? `Filing closed ${fmtDate(city.deadline.date)}` : `File by ${fmtDate(city.deadline.date)}`}<span className="sr-only"> in {city.city}</span></Link>.</Fragment>)}</p>}
        {(query.bill || query.sort === "signed") && <p className="finder-note">{query.bill ? `Only members of Congress who could have signed ${BILL_CHOICES[query.bill]} are listed. ` : ""}A member who has not signed a bill has not voted against it. <Link prefetch={false} href="/congress">Every bill, and what each would do</Link>.</p>}
        {showVotes && <p className="finder-note">Counted on votes that split Democrats in Congress, which Left Field chose. <Link prefetch={false} href="/votes">Every vote, and who counts as the left</Link>.</p>}
        {showMoney && <p className="finder-note">Only members of Congress report their campaign money here. Small donors are people who gave $200 or less in all. <Link prefetch={false} href="/member-money">Who pays every member, and how to read it</Link>.</p>}
        {query.issue && <p className="finder-note">Only districts whose own precincts voted on {query.issue in questions ? `${questions[query.issue]},` : ISSUE_CHOICES[query.issue]!.toLocaleLowerCase("en-US")} are listed. <Link prefetch={false} href="/issues">Every question and its result</Link>. Questions differ between states, so compare a district with its statewide result before comparing two states.</p>}

        {found.length > 0 ? (
          <>
            <form id="compare-seats" action="/compare" />
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Seats that match">
              <table className="browse-table finder-table">
                <thead>
                  <tr>
                    <th scope="col">Seat</th><th scope="col">Last primary</th><th scope="col">Last general</th><th scope="col">President, 2024</th>
                    {query.area && <th scope="col">Voters in the area</th>}
                    {query.issue && <th scope="col">{ISSUE_CHOICES[query.issue]}</th>}
                    {query.bill && <th scope="col">{BILL_CHOICES[query.bill]}</th>}
                    {(query.bill || query.sort === "signed") && <th scope="col">Bills signed</th>}
                    {showVotes && <th scope="col">Votes</th>}
                    {showMoney && <th scope="col">Campaign money</th>}
                    {query.people && <th scope="col">{PEOPLE_CHOICES[query.people]}</th>}
                    <th scope="col">Next</th><th scope="col">Priority</th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map(({ seat, answer, area, bill }) => (
                    <tr key={seat.id}>
                      <th scope="row">
                        <input className="finder-pick" type="checkbox" name="seats" value={seat.id} form="compare-seats" aria-label={`Choose ${seat.label}, ${seat.holder}`} />
                        <Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link>
                        <small>{seat.holder} <span className={`party-letter holder-${seat.party[0]}`}>{seat.party === "Other" ? "Ind." : seat.party[0]}</span></small>
                      </th>
                      <td><PrimaryCell seat={seat} /></td>
                      <td><GeneralCell seat={seat} /></td>
                      <td><PresidentCell seat={seat} /></td>
                      {query.area && <td>{area && <><strong>{share(area.ofRegion)}</strong> of the area<small>{share(area.ofDistrict)} of the {seat.chamber === "senate" || seat.chamber === "governor" ? "state" : "district"}</small></>}</td>}
                      {query.issue && <td>{answer && <><strong>{answer.share.toFixed(1)}%</strong> {answer.question.stand}<small>{answer.statewideShare.toFixed(1)}% statewide, {answer.question.year}{answer.quality === "estimate" ? ", estimate" : ""}</small></>}</td>}
                      {query.bill && <td>{bill && (bill.signed === "yes" ? <><strong>Signed</strong>{bill.since && <small>{fmtDate(bill.since)}</small>}</> : "Not signed")}</td>}
                      {(query.bill || query.sort === "signed") && <td><BillsSigned seat={seat} /></td>}
                      {showVotes && <td><Voted seat={seat} /></td>}
                      {showMoney && <td><MoneyFrom seat={seat} /></td>}
                      {query.people && <td>{seat.people?.[query.people] == null ? <Gap reason={seat.peopleReason ?? "The Census Bureau publishes no estimate."} /> : `${seat.people[query.people]!.toFixed(1)}%`}</td>}
                      <td><NextCell seat={seat} /></td>
                      <td>{seat.score === null ? <Gap reason={seat.unscoredReason ?? "The seat is not scored."}>Not scored</Gap> : <><strong>{seat.score.toFixed(1)}</strong><small>#{fmtCount(seat.rank!)}</small></>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="pagination" aria-label="Seat finder pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/find${seatQuerySearch(query, view.page - 1)}`} rel="prev">← Previous 50</Link> : <span />}
              <p>Seats {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/find${seatQuerySearch(query, view.page + 1)}`} rel="next">Next 50 →</Link> : <span />}
            </nav>
          </>
        ) : (
          <section className="empty"><h2>No seats match all of these.</h2><p>Remove one filter at a time, or <Link prefetch={false} href="/find">start again</Link>.</p></section>
        )}

        <section className="finder-reading">
          <h2>How to read this list</h2>
          <ul>
            <li>The holder is whoever holds the seat now. Winners of the 2026 elections take office in January 2027, so a holder who lost is still listed until then.</li>
            <li>“Won with under 60%” counts only primaries of one party for one nominee with more than one candidate. A share in a top-two or multi-member race means something else.</li>
            <li>“Voters in the area” compares where people lived in the 2020 census with the district lines used in November 2026. Districts that hold under 1% of the area, and have under 1% of their own people in it, are left out.</li>
            <li>A low primary share is a reason to look closer, not a forecast. Most holders who win with under 60% keep their seat, and most are not close to losing the next time.</li>
            <li>The 2024 presidential vote in state-legislative districts is placed from precinct returns. “Estimate” marks districts where shared precincts make it less certain. <Link prefetch={false} href="/methodology#district-votes">How that works</Link></li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
