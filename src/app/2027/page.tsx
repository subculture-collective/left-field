import type { Metadata } from "next";
import Link from "next/link";

import { DeclaredList } from "@/components/declared-line";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { CLOSE_GENERAL, NEW_LEAD, SHORTLIST_GROUPS, type ShortlistGroup, type ShortlistSeat } from "@/lib/area-shortlist";
import { CLOSE_BELOW } from "@/lib/close-primaries";
import { declaredFor, declaredSeats, type Step } from "@/lib/declared-candidates";
import { daysUntil } from "@/lib/filing-calendar";
import { chosenByParty } from "@/lib/mid-term-entries";
import { NEW_LINES_PAGE } from "@/lib/new-lines";
import { filingDates, openCityRaces, openSpecials, stateRaces, type StateRaces } from "@/lib/races-2027";
import { votesToWin } from "@/lib/seat-brief";
import { listed, presidentWords } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";
import { specialFor } from "@/lib/special-elections";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/2027", "What you can still run for in 2027", "Every legislative seat, governor, special election and large city on a 2027 ballot, with the last day to file and the seats to look at first in Mississippi, New Jersey, Virginia, Louisiana and Kentucky.");

/** Lines shown before the rest of a list goes under a button. */
const DAYS = 8, UNTESTED = 6, LISTED = 3;
const COLUMNS = ["look", "untested", "general"] as const;
const seatHref = ({ seat }: ShortlistSeat): string => `/priorities/${encodeURIComponent(seat.id)}`;
/** "Trump +4.2", and the last general election where that is what makes the seat close. */
const closeWords = ({ seat: { president, general } }: ShortlistSeat): string => [...(president ? [presidentWords(president)] : []), ...(general?.democraticMargin != null && (!president || Math.abs(president.margin) > CLOSE_GENERAL) ? [`decided by ${Math.abs(general.democraticMargin).toFixed(1)} points in ${general.year}`] : [])].join(", ");
const left = (days: number): string => days === 0 ? "today" : days === 1 ? "tomorrow" : `${fmtCount(days)} days left`;

const IN: Readonly<Record<Step, string>> = { running: "", registered: "", expected: " (expected)", considering: " (considering)" };
/** Democrats who have said they want a seat that leans Democratic. */
const alsoIn = ({ seat }: ShortlistSeat): string => (declaredFor(seat)?.others ?? []).filter(({ party }) => party === "Democratic").map(({ name, step }) => `${name}${IN[step]}`).join(", ");

function SeatTable({ rows, label, why, now }: { rows: readonly ShortlistSeat[]; label: string; why: boolean; now: Date }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="browse-table short-table year-seats">
        <thead><tr><th scope="col">Seat</th><th scope="col">President, 2024</th>{why && <th scope="col">Why</th>}<th scope="col">Votes to win</th></tr></thead>
        <tbody>{rows.map((row) => {
          const { seat, next, openings } = row, race = votesToWin(seat)[0]?.rows[0], special = specialFor(seat.id, now);
          return (
            <tr key={seat.id}>
              <th scope="row"><Link prefetch={false} href={seatHref(row)}>{seat.label}</Link><small>{next.name ?? "A new member"} <span className={`party-letter holder-${next.party[0]}`}>{next.party === "Other" ? "Ind." : next.party[0]}</span></small>{alsoIn(row) && <small className="year-in">Also in: {alsoIn(row)}</small>}</th>
              <td>{seat.president ? presidentWords(seat.president) : "No figure"}</td>
              {why && <td>{openings.map(({ text }) => text).join(" ")}{special?.filingDeadline && <> <Link prefetch={false} className="short-from" href={`/special-elections#${special.id}`}>Special election<span className="sr-only"> for {seat.label}</span></Link></>}</td>}
              <td className="short-votes">{race ? <><PrivateLink href={`${seatHref(row)}/goals`}>{fmtCount(race.votesToWin)}<span className="sr-only"> votes to win {seat.label}, by precinct</span></PrivateLink><small>{race.evidence.label}</small></> : seat.primary?.line?.lastIn ? <><strong>{fmtCount(seat.primary.line.lastIn)}</strong><small>won the last of {seat.primary.places} places in {seat.primary.year}</small></> : "No count to work from"}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

function State({ state, now }: { state: StateRaces; now: Date }) {
  const { entry, closed, groups, seats } = state, { look, untested } = groups, general = groups.general.filter(({ seat }, at, all) => all.findIndex((one) => one.seat.label === seat.label) === at), id = entry.id, rest = untested.slice(UNTESTED), all = Object.values(groups).flat().map(({ seat }) => seat), running = declaredSeats(all);
  const days = entry.deadline.date ? daysUntil(entry.deadline.date, now) : null;
  return (
    <section className="short-group" id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{entry.stateName} <small>{closed ? "filing has closed" : entry.deadline.date ? `file by ${fmtDate(entry.deadline.date)}, ${left(days!)}` : "no filing day yet"}</small></h2>
      <p className="seat-note">{seats === 1 ? "One seat Left Field covers" : `${fmtCount(seats)} seats`}: {entry.offices.charAt(0).toLowerCase()}{entry.offices.slice(1)}. {entry.primary.date ? `${entry.stateCode === "LA" ? "Every candidate meets on one ballot on" : "The primary is on"} ${fmtDate(entry.primary.date)}.` : entry.primary.text} {entry.notes.join(" ")} <Link prefetch={false} className="short-from" href={`/ballot-access?office=${entry.chambers.includes("state_house") ? "state_house" : "governor"}#${entry.stateCode}`}>What to hand in<span className="sr-only"> in {entry.stateName}</span></Link> <Link prefetch={false} className="short-from" href={`/states/${entry.stateCode}`}>{entry.stateName} overview</Link></p>
      {entry.stateCode === "MS" && <p>These seats are on districts the Legislature drew in December 2026. <Link prefetch={false} href={NEW_LINES_PAGE}>How each new district voted</Link>.</p>}
      {look.length > 0 && <><h3 className="short-rest">{SHORTLIST_GROUPS.look}</h3><SeatTable rows={look} label={`${entry.stateName}: ${SHORTLIST_GROUPS.look}`} why now={now} /></>}
      {untested.length > 0 && <>
        <h3 className="short-rest">{SHORTLIST_GROUPS.untested}</h3>
        <p className="seat-note">In {untested.length === 1 ? "one seat that leans" : `${fmtCount(untested.length)} seats that lean`} Democratic, the holder faced no other Democrat on a regular ballot last time: nobody else ran{untested.some(({ seat }) => chosenByParty(seat)) && ", or the party chose the holder itself between elections"}. Harris’s largest leads come first.</p>
        <SeatTable rows={untested.slice(0, UNTESTED)} label={`${entry.stateName}: ${SHORTLIST_GROUPS.untested}`} why={false} now={now} />
        {rest.length > 0 && <details className="more-seats"><summary>{rest.length === 1 ? "One more" : `${fmtCount(rest.length)} more`} in {entry.stateName}</summary><SeatTable rows={rest} label={`${entry.stateName}: the rest nobody has tested`} why={false} now={now} /></details>}
      </>}
      {general.length > 0 && <><h3 className="short-rest">{SHORTLIST_GROUPS.general}</h3><p>{general.length === 1 ? "One race was close enough last time, for president or for the office itself: " : `${fmtCount(general.length)} races were close enough last time, for president or for the office itself. The closest for president come first: `}{general.slice(0, 12).map((row, at) => <span key={row.seat.id}>{at > 0 && ", "}<Link prefetch={false} className="year-seat" href={seatHref(row)}>{row.seat.label}</Link>{closeWords(row) && ` (${closeWords(row)})`}</span>)}{general.length > 12 ? <>, and <a href="/2027/seats.csv" download>{fmtCount(general.length - 12)} more in the CSV file</a></> : ""}.</p></>}
      {running.length > 0 && <><h3 className="short-rest">Who says they are running</h3>{running.length > LISTED ? <details className="more-seats"><summary>{fmtCount(running.reduce((sum, { others }) => sum + others.length, 0))} people for {fmtCount(running.length)} seats, besides the holders</summary><DeclaredList seats={all} now={now} /></details> : <DeclaredList seats={all} now={now} />}</>}
    </section>
  );
}

export default function Year2027() {
  const now = new Date(), states = stateRaces(now), dates = filingDates(now), specials = openSpecials(now), cities = openCityRaces(now), open = states.filter(({ closed }) => !closed);
  const legislative = open.reduce((sum, { groups }) => sum + Object.values(groups).flat().filter(({ seat }) => seat.chamber !== "governor").length, 0), governors = open.filter(({ entry }) => entry.chambers.includes("governor")).length, count = (group: ShortlistGroup): number => open.reduce((sum, { groups }) => sum + groups[group].length, 0);
  const parts = [...(legislative > 0 ? [`${fmtCount(legislative)} seats in ${listed(open.filter(({ entry }) => entry.chambers.includes("state_house")).map(({ entry }) => entry.stateName))}`] : []), ...(governors > 0 ? [`${governors === 1 ? "one governor" : `${["two", "three"][governors - 2] ?? governors} governors`}`] : []), ...(specials.length > 0 ? [`${fmtCount(specials.length)} special elections`] : []), ...(cities.length > 0 ? [`the mayor or council of ${fmtCount(cities.length)} large cities`] : [])];
  const line = ({ date, label, href, kind }: (typeof dates)[number]) => <li key={`${kind} ${href} ${label}`}><strong>{fmtDate(date)}</strong><span>{href.startsWith("#") ? <a href={href}>{label}</a> : <Link prefetch={false} href={href}>{label}</Link>} <small>{left(daysUntil(date, now))}</small></span></li>;
  return (
    <Shell>
      <main id="content" className="page finder-page short-page year-page">
        <header className="tool-hero">
          <p className="eyebrow">ELECTIONS IN 2027</p>
          <h1>What you can still run for in 2027</h1>
          <p className="lede">{parts.length > 0 ? <>Filing is still open for {listed(parts)}. {count("look") > 0 && <>{fmtCount(count("look"))} of the state seats are worth looking at first, and nobody has tested the Democrat in {fmtCount(count("untested"))} more.</>}</> : "Filing has closed for every 2027 election kept here."}</p>
        </header>

        {dates.length > 0 && (
          <section className="short-group" aria-labelledby="year-days">
            <h2 id="year-days">The next days to file</h2>
            <ul className="short-days year-days">{dates.slice(0, DAYS).map(line)}</ul>
            {dates.length > DAYS && <details className="more-seats"><summary>{fmtCount(dates.length - DAYS)} later days in 2027</summary><ul className="short-days year-days">{dates.slice(DAYS).map(line)}</ul></details>}
            <p className="seat-note">{specials.filter(({ filingDeadline }) => !filingDeadline).length > 0 && <>{fmtCount(specials.filter(({ filingDeadline }) => !filingDeadline).length)} special elections have no filing day yet. </>}See <Link href="/special-elections">special elections</Link>, <Link href="/cities">city elections</Link> and <Link href="/calendar">the filing calendar</Link>, which goes on through 2028.</p>
          </section>
        )}

        <section className="short-group" aria-labelledby="year-states">
          <h2 id="year-states">States that vote in 2027</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="States that vote in 2027">
            <table className="area-table year-table">
              <thead><tr><th scope="col">State</th><th scope="col">File by</th><th scope="col">Primary</th><th scope="col">Seats</th>{COLUMNS.map((group) => <th key={group} scope="col">{group === "look" ? "Look first" : group === "untested" ? "Nobody tested" : "Contest the general"}</th>)}</tr></thead>
              <tbody>{states.map(({ entry, groups, seats, closed }) => <tr key={entry.id}><th scope="row"><a href={`#${entry.id}`}>{entry.stateName}</a></th><td>{entry.deadline.date ? fmtDate(entry.deadline.date) : "Not set"}{closed ? ", closed" : ""}</td><td>{entry.primary.date ? fmtDate(entry.primary.date) : "Not set"}</td><td>{fmtCount(seats)}</td>{COLUMNS.map((group) => <td key={group}>{fmtCount(groups[group].length)}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="year-file"><a className="button" href="/2027/seats.csv" download>Download all {fmtCount(states.reduce((sum, { seats }) => sum + seats, 0))} seats as CSV</a></p>
        </section>

        {states.map((state) => <State key={state.entry.id} state={state} now={now} />)}

        <section className="finder-reading" aria-labelledby="year-reading">
          <h2 id="year-reading">How to read this</h2>
          <ul>
            <li>“{SHORTLIST_GROUPS.look}” means Harris carried the district and something is open: nobody defends it, or the holder had under {CLOSE_BELOW}% against other Democrats last time, or a new member won by less than {NEW_LEAD} points. These are the same rules as the <Link href="/shortlist">area shortlist</Link>, which adds what speaks for and against each seat.</li>
            <li>An untested member is not a weak one. It means the last election says nothing about how they would do against another Democrat.</li>
            <li>The votes to win come from an earlier turnout, named under each number. Follow the number for the same goal split by precinct.</li>
            <li>“Also in” names Democrats who have said they are running or registered a committee, so far as Wikipedia’s pages and the news show. A seat without one may still have a candidate.</li>
            <li>Dates come from each state’s own calendar or its election law. Check with the election office before you rely on one. <Link href="/corrections">Tell us about a mistake</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
