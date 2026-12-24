import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { BackerLines, BackerNames } from "@/components/primary-endorsements";
import { backingRecords, CONTESTED, ENDORSED_RACES, ENDORSED_YEARS, ENDORSEMENT_KINDS, ENDORSEMENT_STATES, ENDORSEMENT_YEARS, ENDORSEMENTS_READ_ON, endorsementQuerySearch, ENDORSER_RECORDS, ENDORSERS, FIELDS, findEndorsements, leftBackers, otherBackers, parseEndorsementQuery, splits, unionBackers, UNIONS_WITH_THE_LEFT, WINNING_CHALLENGERS, type Backing, type EndorsedRace, type EndorserRecord, type Field, type Tally } from "@/lib/endorsements";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/endorsements", "Whose endorsement goes with winning", "Who endorsed whom in Democratic primaries for the US House since 2018, how often each endorser’s candidates won, and which unions have backed challengers.");

/** Below this many candidates a percentage says more than the record does. */
const ENOUGH = 10;
const share = ({ won, backed }: Tally): number => (100 * won) / backed;
const FIRST = ENDORSED_YEARS[0]!.year, LAST = ENDORSED_YEARS.at(-1)!.year;
const BACKINGS: readonly (readonly [Backing, string])[] = [["both", "A group on the left and a union"], ["left", "A group on the left, no union"], ["union", "A union, nobody on the left"], ["other", "Only somebody else"], ["none", "Nobody we follow"]];
const REST: readonly Field[] = ["left", "union", "party", "israel", "issue", "person", "paper"];
const recordHref = (by: string): string => `/endorsements${endorsementQuerySearch({ by })}#list`;

/** The share that won, with a tick where even odds would have put it. */
const WinBar = ({ tally }: { tally: Tally }) => <span className="win-bar" aria-hidden="true"><i style={{ width: `${Math.max(share(tally), 0.6)}%` }} /><b style={{ left: `${(100 * tally.even) / tally.backed}%` }} /></span>;
function Won({ tally, bar = false }: { tally: Tally; bar?: boolean }) {
  if (tally.backed === 0) return <>None</>;
  return <><strong>{fmtCount(tally.won)} of {fmtCount(tally.backed)}</strong>{tally.backed >= ENOUGH && <small>{Math.round(share(tally))}%{bar && `, even odds ${Math.round((100 * tally.even) / tally.backed)}%`}</small>}{bar && tally.backed >= ENOUGH && <WinBar tally={tally} />}</>;
}

function Records({ rows, label }: { rows: readonly EndorserRecord[]; label: string }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="area-table money-figures win-table">
        <thead><tr><th scope="col">Endorser</th><th scope="col">No sitting Democrat running</th><th scope="col">Against a sitting Democrat</th><th scope="col">Sitting Democrats</th></tr></thead>
        <tbody>{rows.map(({ endorser, open, against, member }) => <tr key={endorser.id}><th scope="row"><Link prefetch={false} href={recordHref(endorser.id)}>{endorser.name}</Link></th><td><Won tally={open} bar /></td><td><Won tally={against} /></td><td><Won tally={member} /></td></tr>)}</tbody>
      </table>
    </div>
  );
}

function RaceRow({ race, by }: { race: EndorsedRace; by: string }) {
  const name = `${race.seat}, ${race.year}`, people = race.candidates.filter(({ backers }, index) => index < 2 || backers.length > 0), rest = race.candidates.length - people.length;
  return (
    <tr id={race.id}>
      <th scope="row">{name}<small>{race.held ? "Sitting member ran" : "No sitting member"}{race.runoff ? ", went to a runoff" : ""}</small></th>
      <td>
        <ul>{people.map((person) => <li key={person.name}><b>{person.name}</b>{person.standing === "member" ? " (member)" : ""} {person.share.toFixed(1)}%{person.won ? ", won" : ""}{by !== "" && person.backers.some(({ endorser }) => endorser.id === by) && <em> · {ENDORSERS.get(by)!.name}</em>}<small><BackerLines person={person} /></small></li>)}</ul>
        {rest > 0 && <p>{rest === 1 ? "One other candidate had" : `${rest} other candidates had`} nobody we follow.</p>}
        <details><summary>Sources<span className="sr-only"> for {name}</span></summary>
          {people.filter(({ backers }) => backers.length > 0).map((person) => <p key={person.name}><b>{person.name}:</b> {person.backers.map(({ endorser, source }, index) => <span key={endorser.id}>{index > 0 && ", "}{source ? <a href={source}>{endorser.name}</a> : endorser.name}</span>)}.</p>)}
          <p><a href={race.page}>Wikipedia’s list, as we read it</a></p>
        </details>
      </td>
    </tr>
  );
}

export default async function Endorsements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseEndorsementQuery(params), found = findEndorsements(query), search = endorsementQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const open = backingRecords("open"), against = backingRecords("against"), apart = splits(), sides = apart.find(({ names, held }) => !held && names[1] === "unions"), first = ENDORSED_YEARS[0]!, last = ENDORSED_YEARS.at(-1)!;
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">{FIRST} TO {LAST} · {fmtCount(ENDORSED_RACES.length)} HOUSE PRIMARIES · {ENDORSERS.size} ENDORSERS</p>
          <h1>Whose endorsement goes with winning</h1>
          <p className="lede">When no sitting Democrat was running, candidates backed by a group on the left and by a union won {open.both.won} of {open.both.backed} primaries. With a group on the left but no union, they won {open.left.won} of {open.left.backed}.</p>
        </header>

        <section className="record-section" aria-labelledby="backed-by">
          <h2 id="backed-by">The left does better with a union</h2>
          <p>The gap shows in each of the five election years. Against a sitting Democrat almost everyone loses, but {against.both.won} of the {against.both.backed} challengers with both kinds of backing won, against {against.left.won} of {against.left.backed} with the left alone. None of the {fmtCount(against.none.backed)} with nobody we follow behind them won.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Results by who backed the candidate">
            <table className="area-table money-figures win-table">
              <thead><tr><th scope="col">Backed by</th><th scope="col">No sitting Democrat running</th><th scope="col">Against a sitting Democrat</th></tr></thead>
              <tbody>{BACKINGS.map(([backing, label]) => <tr key={backing}><th scope="row">{label}</th><td><Won tally={open[backing]} bar /></td><td><Won tally={against[backing]} /></td></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">Each cell is candidates who won, of all with that backing. The tick on each bar marks even odds: what they would have won if everyone on each ballot had the same chance. Endorsers choose people they think can win, so a good record is not proof the endorsement did it. It is a guide to whom to ask first.</p>
        </section>

        <section className="record-section" aria-labelledby="apart">
          <h2 id="apart">When they backed different people</h2>
          {sides && <p>In {sides.primaries} primaries without a sitting Democrat, the left and the unions had no candidate in common. The left’s candidate won {sides.first} of them and a union’s won {sides.second}.</p>}
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Primaries where two sides backed different candidates">
            <table className="area-table money-figures win-table split-table">
              <thead><tr><th scope="col">Who backed different people</th><th scope="col">Primaries</th><th scope="col">The first’s candidate won</th><th scope="col">The second’s won</th><th scope="col">Somebody else won</th></tr></thead>
              {[false, true].map((held) => (
                <tbody key={String(held)}>
                  <tr className="money-group"><th scope="colgroup" colSpan={5}>{held ? ENDORSEMENT_KINDS.against : ENDORSEMENT_KINDS.open}</th></tr>
                  {apart.filter((row) => row.held === held).map(({ names, primaries, first: one, second: two }) => <tr key={names.join()}><th scope="row">{names[0]} and {names[1]}</th><td>{primaries}</td><td>{one}</td><td>{two}</td><td>{primaries - one - two}</td></tr>)}
                </tbody>
              ))}
            </table>
          </div>
          <p className="seat-note">AIPAC’s allies here are Democratic Majority for Israel and Pro-Israel America.</p>
        </section>

        <section className="record-section" aria-labelledby="unions">
          <h2 id="unions">Which unions have backed the left’s candidates</h2>
          <p>These are the ones to ask first. Each row counts the times a union, or one of its locals, backed someone a group on the left backed too.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Unions that backed the same candidates as the left">
            <table className="area-table money-figures win-table union-left">
              <thead><tr><th scope="col">Union</th><th scope="col">No sitting Democrat running</th><th scope="col">Against a sitting Democrat</th><th scope="col">Everyone it backed who was not in office</th></tr></thead>
              <tbody>{UNIONS_WITH_THE_LEFT.map(({ endorser, open: free, against: held, all }) => <tr key={endorser.id}><th scope="row"><Link prefetch={false} href={recordHref(endorser.id)}>{endorser.name}</Link></th><td>{free.backed === 0 ? "None" : <><strong>{free.backed}</strong>, {free.won} won</>}</td><td>{held.backed === 0 ? "None" : <><strong>{held.backed}</strong>, {held.won} won</>}</td><td>{all}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="winners">
          <h2 id="winners">Who backed the people who beat a sitting Democrat</h2>
          <p>{WINNING_CHALLENGERS.length} challengers have won since {FIRST}. For what they raised, see <Link href="/challengers">what it takes to beat a sitting House Democrat</Link>. For what separated the left’s winners in open seats, see <Link href="/open-seat-primaries#left">candidates the left backed</Link>.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Endorsers of challengers who won">
            <table className="calendar-table money-table backer-winners">
              <thead><tr><th scope="col">Challenger</th><th scope="col">The left</th><th scope="col">Unions</th><th scope="col">Others</th></tr></thead>
              <tbody>{WINNING_CHALLENGERS.map(({ race, winner, beaten }) => <tr key={race.id}><th scope="row">{winner.name}<small>Beat {beaten.name}, {race.seat}, {race.year}</small></th><td data-label="The left"><BackerNames backers={leftBackers(winner)} /></td><td data-label="Unions"><BackerNames backers={unionBackers(winner)} /></td><td data-label="Others"><BackerNames backers={otherBackers(winner)} most={8} /></td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="records">
          <h2 id="records">Each endorser’s record</h2>
          <p>How many of the candidates each one backed won their primary. A name opens those primaries.</p>
          {REST.map((field) => {
            const rows = ENDORSER_RECORDS.filter(({ endorser }) => endorser.field === field);
            return <details className="money-more" key={field} open={field === "left"}><summary>{FIELDS[field]} ({rows.length})</summary><Records rows={rows} label={`Records: ${FIELDS[field]}`} /></details>;
          })}
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Every primary with an endorsement</h2>
          <form key={search} className="finder-filters" method="get" action="/endorsements#list">
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{ENDORSEMENT_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Year<select name="year" defaultValue={query.year}><option value="">Every year</option>{ENDORSEMENT_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label>Endorser<select name="by" defaultValue={query.by}><option value="">Any endorser</option>{REST.map((field) => <optgroup key={field} label={FIELDS[field]}>{[...ENDORSERS.values()].filter((one) => one.field === field).sort((left, right) => left.name.localeCompare(right.name)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</optgroup>)}</select></label>
            <label>Kind of primary<select name="kind" defaultValue={query.kind}><option value="">Any</option>{Object.entries(ENDORSEMENT_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions wide"><button>Show primaries</button><Link prefetch={false} href="/endorsements#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "primary" : "primaries"}</h3>
            {found.length > 0 && <div><a className="button" href={`/endorsements/endorsements.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Primaries with endorsements">
              <table className="calendar-table money-table backer-races">
                <thead><tr><th scope="col">Primary</th><th scope="col">Candidates and who backed them</th></tr></thead>
                <tbody>{view.rows.map((race) => <RaceRow key={race.id} race={race} by={query.by} />)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Primary pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/endorsements${endorsementQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Primaries {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/endorsements${endorsementQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No primary here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>The endorsements come from the lists Wikipedia’s editors keep on each state’s election page, read on {fmtDate(ENDORSEMENTS_READ_ON)}. Most entries link to a news report or the endorser’s own page. Editors miss some, more so for lesser-known candidates and in earlier years: {fmtCount(first.listed)} of {fmtCount(first.contested)} contested primaries in {first.year} name someone we follow, and {fmtCount(last.listed)} of {fmtCount(last.contested)} in {last.year}. “None listed” does not mean nobody endorsed them.</li>
            <li>We follow {ENDORSERS.size} endorsers: national groups, unions, the party’s bodies in Congress and well-known politicians. A chapter or a union local counts for the body it belongs to, so two locals of one union can back different people.</li>
            <li>“The left” is the groups under that heading plus Bernie Sanders and Alexandria Ocasio-Cortez, who endorse as often as a group does.</li>
            <li>An endorsement counts only if it came before the primary. We drop those marked as later, and those whose source is dated after primary day. Some sources carry no date, so a few late ones may remain. A winner’s list often moves on to the general election; from there we take only what is dated before the primary.</li>
            <li>These are the {fmtCount(CONTESTED)} Democratic primaries for the US House since {FIRST} with two or more candidates on the ballot. They include seats a Republican holds. California, Washington and Louisiana put every party on one ballot, as Alaska has since 2022, so they are left out. So are special elections.</li>
            <li>Where a primary went to a runoff, the winner is whoever won the runoff. Shares are from the first round.</li>
            <li><Link href="/corrections">Tell us if anything is wrong</Link>. If the list itself is wrong, it can be corrected on Wikipedia and will change here the next time we read it.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
