import type { Metadata } from "next";
import Link from "next/link";

import { Shell, fmtCount } from "@/components/presentational";
import { Gap, GeneralCell, PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { paginate } from "@/lib/priority-index-view";
import { CHAMBER_NAMES, seatFacts } from "@/lib/seat-facts";
import { findSeats, GENERAL_CHOICES, ISSUE_CHOICES, parseSeatQuery, PARTY_CHOICES, PEOPLE_CHOICES, PRESIDENT_CHOICES, PRIMARY_CHOICES, SCORED_CHOICES, SEAT_PRESETS, seatQuerySearch, SHARE_STEPS, SORT_CHOICES, SUPPORT_STEPS } from "@/lib/seat-finder";
import { pageMetadata } from "@/lib/seo";
import { electionHeld } from "@/lib/election-years";
import { QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/find", "Find a seat", "Every U.S. House, Senate, governor and state-legislative seat, filtered by how the holder won, how the district voted and who lives there. Download any list as a spreadsheet.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const options = (choices: Readonly<Record<string, string | Readonly<{ label: string }>>>) =>
  Object.entries(choices).map(([value, choice]) => <option key={value} value={value}>{typeof choice === "string" ? choice : choice.label}</option>);

const questions = Object.fromEntries(Object.entries(ISSUE_CHOICES).filter(([key]) => !(key in QUESTION_TOPICS)));

export default async function FindSeat({ searchParams }: Props) {
  const params = await searchParams, seats = seatFacts(), query = parseSeatQuery(params), found = findSeats(seats, query);
  const view = paginate(found, typeof params.page === "string" ? params.page : ""), search = seatQuerySearch(query);
  const states = [...new Set(seats.map((seat) => seat.stateCode))].sort();
  const years = [...new Set(seats.map((seat) => seat.nextElection).filter((year): year is number => year !== null && !electionHeld(year)))].sort();
  const extras = [query.people, query.issue, query.scored, query.share, query.support].some(Boolean);
  return (
    <Shell>
      <main id="content" className="page finder-page">
        <header className="tool-hero">
          <p className="eyebrow">SEAT FINDER · {fmtCount(seats.length)} SEATS</p>
          <h1>Find a seat</h1>
          <p className="lede">
            Every seat Left Field covers, scored or not. Filter by how the holder won, how the district voted for president and on ballot questions, and who lives there. The address of this page keeps your choices, so a list can be shared.
          </p>
        </header>

        <section aria-labelledby="presets-title" className="finder-presets">
          <h2 id="presets-title">Start from a question</h2>
          <ul>
            {SEAT_PRESETS.map((preset) => {
              const target = parseSeatQuery(Object.fromEntries(new URLSearchParams(seatQuerySearch(preset.query))));
              return (
                <li key={preset.title}>
                  <Link prefetch={false} href={`/find${seatQuerySearch(preset.query)}`} aria-current={seatQuerySearch(target) === search ? "true" : undefined}>
                    <strong>{fmtCount(findSeats(seats, target).length)}</strong>
                    <span>{preset.title}</span>
                  </Link>
                  <p>{preset.why}</p>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Keyed, so the choices follow a link that changes them without a new document. */}
        <form key={search} className="finder-filters" method="get">
          <label className="wide">Search<input name="q" defaultValue={query.q} placeholder="State, district or holder" /></label>
          <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{states.map((code) => <option key={code}>{code}</option>)}</select></label>
          <label>Office<select name="chamber" defaultValue={query.chamber}><option value="">All offices</option>{options(CHAMBER_NAMES)}</select></label>
          <label>Held by<select name="party" defaultValue={query.party}><option value="">Any party</option>{options(PARTY_CHOICES)}</select></label>
          <label>Next election<select name="next" defaultValue={query.next}><option value="">Any year</option>{years.map((year) => <option key={year}>{year}</option>)}</select></label>
          <label>Last primary<select name="primary" defaultValue={query.primary}><option value="">Any result</option>{options(PRIMARY_CHOICES)}</select></label>
          <label>Last general<select name="general" defaultValue={query.general}><option value="">Any result</option>{options(GENERAL_CHOICES)}</select></label>
          <label>President, 2024<select name="president" defaultValue={query.president}><option value="">Any result</option>{options(PRESIDENT_CHOICES)}</select></label>
          <label>Order<select name="sort" defaultValue={query.sort}>{options(SORT_CHOICES)}</select></label>
          <details className="wide" open={extras}>
            <summary>Issues, people and score</summary>
            <div>
              <label>Voted on<select name="issue" defaultValue={query.issue}><option value="">Any issue</option>{options(QUESTION_TOPICS)}<optgroup label="One question">{options(questions)}</optgroup></select></label>
              <label>With at least<select name="support" defaultValue={query.support ?? ""}><option value="">Any share</option>{SUPPORT_STEPS.map((step) => <option key={step} value={step}>{step}% on the left’s side</option>)}</select></label>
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
          <h2>{fmtCount(found.length)} {found.length === 1 ? "seat" : "seats"}</h2>
          {/* A download must not be fetched ahead of the click, so this is a plain link. */}
          {found.length > 0 && <div><button className="button" form="compare-seats">Compare ticked seats</button><a className="button" href={`/find/seats.csv${search}`} download>Download as CSV</a></div>}
        </div>
        {query.issue && <p className="finder-note">Only districts whose own precincts voted on {query.issue in questions ? `${questions[query.issue]},` : ISSUE_CHOICES[query.issue]!.toLocaleLowerCase("en-US")} are listed. <Link prefetch={false} href="/issues">Every question and its result</Link>. Questions differ between states, so compare a district with its statewide result before comparing two states.</p>}

        {found.length > 0 ? (
          <>
            <form id="compare-seats" action="/compare" />
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Seats that match">
              <table className="browse-table finder-table">
                <thead>
                  <tr>
                    <th scope="col">Seat</th><th scope="col">Last primary</th><th scope="col">Last general</th><th scope="col">President, 2024</th>
                    {query.issue && <th scope="col">{ISSUE_CHOICES[query.issue]}</th>}
                    {query.people && <th scope="col">{PEOPLE_CHOICES[query.people]}</th>}
                    <th scope="col">Next</th><th scope="col">Priority</th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map(({ seat, answer }) => (
                    <tr key={seat.id}>
                      <th scope="row">
                        <input className="finder-pick" type="checkbox" name="seats" value={seat.id} form="compare-seats" aria-label={`Compare ${seat.label}, ${seat.holder}`} />
                        <Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link>
                        <small>{seat.holder} <span className={`party-letter holder-${seat.party[0]}`}>{seat.party === "Other" ? "Ind." : seat.party[0]}</span></small>
                      </th>
                      <td><PrimaryCell seat={seat} /></td>
                      <td><GeneralCell seat={seat} /></td>
                      <td><PresidentCell seat={seat} /></td>
                      {query.issue && <td>{answer && <><strong>{answer.share.toFixed(1)}%</strong> {answer.question.stand}<small>{answer.statewideShare.toFixed(1)}% statewide, {answer.question.year}{answer.quality === "estimate" ? ", estimate" : ""}</small></>}</td>}
                      {query.people && <td>{seat.people?.[query.people] == null ? <Gap reason={seat.peopleReason ?? "The Census Bureau publishes no estimate."} /> : `${seat.people[query.people]!.toFixed(1)}%`}</td>}
                      <td>{seat.nextElection === null ? <Gap reason="The seat's next election is not recorded." /> : electionHeld(seat.nextElection) ? <Gap reason={`The seat was on the ${seat.nextElection} ballot and its result is not retained.`}>{seat.nextElection}, no result yet</Gap> : seat.nextElection}</td>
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
            <li>A low primary share is a reason to look closer, not a forecast. Most holders who win with under 60% keep their seat, and most are not close to losing the next time.</li>
            <li>The 2024 presidential vote in state-legislative districts is placed from precinct returns. “Estimate” marks districts where shared precincts make it less certain. <Link prefetch={false} href="/methodology#district-votes">How that works</Link></li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
