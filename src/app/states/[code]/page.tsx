import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";

import { MarginChart } from "@/components/margin-chart";
import { NewsList } from "@/components/news-list";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { DeclaredList } from "@/components/declared-line";
import { listed } from "@/components/registered-line";
import { Gap, GeneralCell, NextCell, PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { People } from "@/components/seat-intelligence";
import { UnionTable, UnionWinners, unionSpanWords } from "@/components/union-elections";
import { VoterList } from "@/components/voter-list";
import { ballotHref, ballotRule, ballotWords } from "@/lib/ballot-access";
import { citiesInState, cityHref, deadlineTime, seatsUp } from "@/lib/city-elections";
import { DECLARED_YEAR, declaredSeats } from "@/lib/declared-candidates";
import { areaName, coversState, type LargestPlace } from "@/lib/district-areas";
import { daysUntil, type FilingEntry } from "@/lib/filing-calendar";
import { profileForSeat } from "@/lib/seat-facts";
import { linesUsed, NEW_LINES_PAGE } from "@/lib/new-lines";
import { fateWords, findNewMembers, newQuerySearch } from "@/lib/new-members";
import { openQuerySearch, openSeats } from "@/lib/open-seats";
import { seatQuerySearch, type SeatQuery } from "@/lib/seat-finder";
import { partyNoun, presidentWords } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";
import { stateOverview, type OfficeSummary } from "@/lib/state-overview";
import { filingShut, specialElections } from "@/lib/special-elections";
import { stateResearchFor } from "@/lib/state-research";
import { LATER_CITIES } from "@/rapid-acquisition/city-elections";
import { tally, unionElections, unionQuerySearch } from "@/lib/union-elections";
import { findNews, latest, NEWS_DAYS, newsQuerySearch } from "@/lib/whats-new";
import { QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ code: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const state = stateOverview((await params).code.toUpperCase());
  return state ? pageMetadata(`/states/${state.code}`, `${state.name}: seats, filing dates and research`, `Every seat Left Field covers in ${state.name}: who holds it, how contested its primaries are, when to file, what voters decided on the issues and where to find the records.`) : { title: "State not found", robots: { index: false, follow: false } };
}

const PEOPLE_HOLDING: Readonly<Record<OfficeSummary["chamber"], readonly [string, string]>> = { senate: ["U.S. senator", "U.S. senators"], house: ["House member", "House members"], governor: ["governor", "governors"], state_senate: ["state senator", "state senators"], state_house: ["member of the lower house", "members of the lower house"] };
const daysLeft = (date: string, now: Date): string => { const left = daysUntil(date, now); return left < 0 ? "closed" : left === 0 ? "today" : left === 1 ? "tomorrow" : `${fmtCount(left)} days`; };

function Offices({ code, offices }: { code: string; offices: readonly OfficeSummary[] }) {
  const link = (office: OfficeSummary, count: number, query: Partial<SeatQuery>): ReactNode => count === 0 ? "0" : <Link prefetch={false} href={`/find${seatQuerySearch({ state: code, chamber: office.chamber, ...query })}`}>{fmtCount(count)}</Link>;
  const primary = (office: OfficeSummary, count: number, key: string): ReactNode => office.primaries === 0 ? <Gap reason={office.democratic === 0 ? "No Democrat holds one of these seats." : "Left Field has no primary results for these seats."} /> : link(office, count, { party: "D", primary: key });
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Seats by office">
      <table className="area-table office-table">
        <thead>
          <tr><th scope="col">Office</th><th scope="col">Democrats</th><th scope="col">Republicans</th><th scope="col">Democrats with a primary opponent</th><th scope="col">Democrats who won one with under 60%</th><th scope="col">Republicans where Harris won</th><th scope="col">Votes to win a typical primary</th></tr>
        </thead>
        <tbody>
          {offices.map((office) => (
            <tr key={office.chamber}>
              <th scope="row"><Link prefetch={false} href={`/find${seatQuerySearch({ state: code, chamber: office.chamber })}`}>{code === "DC" ? "Council" : office.name}</Link><small>{fmtCount(office.seats)} {office.seats === 1 ? "seat" : "seats"}{office.other > 0 ? `, ${fmtCount(office.other)} held by neither party` : ""}</small></th>
              <td>{link(office, office.democratic, { party: "D" })}</td><td>{link(office, office.republican, { party: "R" })}</td>
              <td>{primary(office, office.opposed, "contested")}{office.primaries > 0 && <small>of {fmtCount(office.primaries)}{office.under60 === null ? ", all parties on one ballot" : ""}</small>}</td><td>{office.under60 === null ? <Gap reason="Every party’s candidates share one primary ballot here, so a share of it is not a share of the party." /> : primary(office, office.under60, "under60")}</td>
              <td>{link(office, office.crossed, { party: "R", president: "harris" })}</td>
              <td>{office.votesToWin === null ? <Gap reason={office.contests === 0 ? "Left Field has no contested Democratic primary here with a vote count." : `Left Field has only ${office.contests} contested Democratic ${office.contests === 1 ? "primary" : "primaries"} here, too few to call one typical.`} /> : <strong>{fmtCount(office.votesToWin)}</strong>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Filing({ entry, now }: { entry: FilingEntry; now: Date }) {
  return (
    <li>
      <p className="state-date">{entry.deadline.date ? <><strong>{fmtDate(entry.deadline.date)}</strong> <span>{daysLeft(entry.deadline.date, now)}</span></> : <strong>Not set</strong>}</p>
      <p>To run for {entry.offices.replace(/^(State|Governor)/, (word) => word.toLowerCase())} in {entry.year}. {entry.primary.date ? `The primary is ${fmtDate(entry.primary.date)}.` : "The primary date is not set."}{entry.deadline.basis === "law" ? " Worked out from the state’s election law; the state has not published it." : ""} <Link href={`/calendar#${entry.id}`}>The rule</Link></p>
    </li>
  );
}

/** The fee and signatures for each office here, then how long a candidate has to have been a Democrat. */
function HandIn({ code, offices }: { code: string; offices: readonly OfficeSummary[] }) {
  const rules = offices.flatMap(({ chamber, name }) => { const rule = ballotRule(code, chamber); return rule ? [{ rule, name: code === "DC" ? "Council" : name }] : []; }), party = rules[0]?.rule.party;
  return (
    <>
      <dl className="ballot-detail">{rules.map(({ rule, name }) => <div key={rule.chamber}><dt><Link prefetch={false} href={ballotHref(code, rule.chamber)}>{name}<span className="sr-only">: the rule and its sources</span></Link></dt><dd>{ballotWords(rule)}</dd></div>)}</dl>
      <p className="seat-note">{party ? `${party} ` : ""}Each office opens the rest of its rule: when to start collecting, who can run and where it comes from.</p>
    </>
  );
}

/** Seats a special election fills this year, and those whose holder will not be on the next ballot. */
function OpenAndSpecial({ code, name, now }: { code: string; name: string; now: Date }) {
  const races = specialElections(now).filter(({ stateCode }) => stateCode === code), open = openSeats().filter(({ seat, year }) => seat.stateCode === code && year <= 2028);
  if (races.length === 0 && open.length === 0) return null;
  // Races on one day with one deadline share a line, as when a state fills six seats at once.
  const days = [...races.reduce((byDay, race) => { const key = `${race.date}|${race.filingDeadline}`; return byDay.set(key, [...(byDay.get(key) ?? []), race]); }, new Map<string, (typeof races)[number][]>()).values()];
  const lead = (margin: number | undefined): number => margin ?? -999, shown = [...open].sort((left, right) => lead(right.seat.president?.margin) - lead(left.seat.president?.margin) || Number(right.seat.party === "Democratic") - Number(left.seat.party === "Democratic")).slice(0, 8), democratic = open.filter(({ seat }) => seat.party === "Democratic").length, partisan = open.some(({ seat }) => seat.party !== "Other");
  return (
    <section className="record-section" aria-labelledby="open-title">
      <h2 id="open-title">Seats with no incumbent</h2>
      {days.length > 0 && <ul className="state-filings">{days.map((group) => {
        const race = group[0]!;
        return (
          <li key={race.id}>
            <p className="state-date"><strong>{race.date ? fmtDate(race.date) : "Not called yet"}</strong>{race.date && <> <span>{daysLeft(race.date, now)}</span></>}</p>
            <p>Special {group.length === 1 ? "election" : "elections"} for {listed(group.map(({ office }) => office.replace(`${name} `, "")))}.{race.filingDeadline ? filingShut(race, now) ? " Filing has closed." : ` File by ${fmtDate(race.filingDeadline)}.` : ""} <Link prefetch={false} href={`/special-elections#${race.id}`}>Dates and candidates{group.length === 1 && <span className="sr-only"> for {race.office}</span>}</Link></p>
          </li>
        );
      })}</ul>}
      {open.length > 0 && <>
        <p className="state-open-count">{open.length === 1 ? "One holder" : `${fmtCount(open.length)} holders`} cannot or will not run in {[...new Set(open.map(({ year }) => year))].sort().join(" or ")}{partisan ? `. Democrats hold ${democratic === 0 ? "none" : democratic === open.length ? (open.length === 1 ? "it" : "all") : fmtCount(democratic)} of ${open.length === 1 ? "it" : "them"}` : ""}.</p>
        <ul className="state-open">{shown.map(({ seat, year }) => <li key={seat.id}><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link> <span>{seat.holder}, {year}{seat.president ? `, ${presidentWords(seat.president)}` : ""}</span></li>)}</ul>
        <p className="seat-note">{open.length > shown.length ? shown.every(({ seat }) => seat.president) ? `The ${shown.length} with Harris’s best results. ` : `${shown.length} of the ${open.length}. ` : ""}<Link prefetch={false} href={`/open-seats${openQuerySearch({ state: code, party: "all" })}#list`}>Why each one is open</Link>.</p>
      </>}
    </section>
  );
}

/** Who won a seat in Congress or the governorship in November 2026 that somebody else held. */
function NewHere({ code, name }: { code: string; name: string }) {
  const people = findNewMembers({ kind: "", office: "", state: code, sort: "seat" });
  if (people.length === 0) return null;
  return (
    <section className="record-section" aria-labelledby="new-title">
      <h2 id="new-title">New since November 2026</h2>
      <ul className="state-open state-new">{people.map((one) => <li key={one.seat.id}><Link prefetch={false} href={`/priorities/${encodeURIComponent(one.seat.id)}`}>{one.name}</Link> <span>{one.seat.label}, {partyNoun(one.party)}. {one.from} {fateWords(one)}.</span></li>)}</ul>
      <p className="seat-note"><Link prefetch={false} href={`/new-members${newQuerySearch({ state: code })}#list`}>How {people.length === 1 ? "they" : "each of them"} won in {name}</Link></p>
    </section>
  );
}

function Cities({ code, name, now }: { code: string; name: string; now: Date }) {
  const cities = citiesInState(code), later = LATER_CITIES.filter(({ stateCode }) => stateCode === code);
  const years = [...new Set(later.map(({ next }) => next))].sort(), waiting = years.map((year) => `Next in ${year}: ${listed(later.filter(({ next }) => next === year).map(({ city }) => city))}.`).join(" ");
  if (cities.length === 0) return <p className="seat-gap">{later.length === 0 ? `We have not checked any city in ${name} yet.` : `${later.length === 1 ? `The one city we checked in ${name} does not vote` : `None of the ${later.length} cities we checked in ${name} votes`} for mayor or council in 2027. ${waiting}`}</p>;
  return (
    <>
      <ul className="state-cities">{cities.map((city) => {
        const { date } = city.deadline, time = deadlineTime(city), left = date ? daysLeft(date, now) : "";
        return (
          <li key={city.id}>
            <Link prefetch={false} href={cityHref(city, now)}>{city.city}</Link>
            <span>{city.offices.map((office) => seatsUp(office) ? `${office.name} (${seatsUp(office)})` : office.name).join(", ")}</span>
            <span>{date === null ? "Filing date not confirmed" : left === "closed" ? `Filing closed ${fmtDate(date)}` : `File by ${[time, fmtDate(date)].filter(Boolean).join(" on ")}`}{date && city.deadline.basis === "law" ? ", worked out from the law" : date && city.deadline.basis === "reported" ? ", from a news report" : ""}</span>
          </li>
        );
      })}</ul>
      <p className="seat-note">These are the cities we checked and not every one. Confirm a date with the city clerk.{waiting && ` ${waiting}`} <Link prefetch={false} href={`/cities?state=${code}&when=all`}>Rules and sources</Link>.</p>
    </>
  );
}

const Places = ({ title, places }: { title: string; places: readonly LargestPlace[] }) => (
  <table className="area-table">
    <thead><tr><th scope="col">{title}</th><th scope="col">Share of people</th><th scope="col">Seats</th></tr></thead>
    <tbody>{places.map(({ area, ofState, seats }) => <tr key={area.code}><th scope="row"><Link prefetch={false} href={`/find${seatQuerySearch({ area: area.code })}`}>{areaName(area)}</Link></th><td>{ofState < 1 ? "under 1%" : `${Math.round(ofState)}%`}</td><td>{fmtCount(seats)}</td></tr>)}</tbody>
  </table>
);

export default async function StatePage({ params }: Props) {
  const { code } = await params, state = stateOverview(code.toUpperCase());
  if (!state) notFound();
  if (code !== state.code) permanentRedirect(`/states/${state.code}`);
  const now = new Date(), { name, seats, offices } = state, news = findNews({ state: state.code, kind: "" }, now), district = state.code === "DC", nonpartisan = offices.some(({ chamber, seats: all, other }) => chamber === "state_senate" && other === all), research = stateResearchFor(state.code), unions = tally(unionElections().filter((row) => row.stateCode === state.code)), whole = seats.find(coversState), democratic = offices.reduce((sum, office) => sum + office.democratic, 0), active = state.registered.filter(({ people }) => people.some((row) => row.active));
  return (
    <Shell>
      <main id="content" className="page state-page">
        <header className="tool-hero">
          <Link prefetch={false} className="back-link" href="/states">← All states</Link>
          <h1>{name}</h1>
          <p className="lede">Left Field covers {fmtCount(seats.length)} {district ? "council seats here" : `seats here: ${listed(offices.map(({ chamber, seats: count }) => chamber === "governor" ? "the governor" : `${fmtCount(count)} ${PEOPLE_HOLDING[chamber][count === 1 ? 0 : 1]}`))}`}. Democrats hold {democratic === 0 ? "none" : fmtCount(democratic)}.{nonpartisan ? " The legislature is elected without party labels." : ""}</p>
        </header>

        {news.length > 0 && <section className="record-section" aria-labelledby="state-news-title">
          <h2 id="state-news-title">New here</h2>
          <NewsList items={latest(news, 5)} />
          <p className="spaced-link"><Link prefetch={false} href={`/new${newsQuerySearch({ state: state.code })}`}>{news.length > 5 ? `All ${fmtCount(news.length)} from the last ${NEWS_DAYS} days` : `Follow ${name}’s news`}</Link></p>
        </section>}

        <section className="record-section" aria-labelledby="offices-title">
          <h2 id="offices-title">Office by office</h2>
          {state.code === "MS" && <p>The Legislature drew its own districts again in December 2026, for the elections of 2027. <Link prefetch={false} href={NEW_LINES_PAGE}>How the new districts voted</Link>.</p>}
          <Offices code={state.code} offices={offices} />
          <p className="seat-note">Each count opens the seats behind it. Primaries are the last one on record for each current holder. A typical primary is the middle one of those a Democratic holder had to contest, and the figure is one vote more than half of it.</p>
        </section>

        <section className="record-section" aria-labelledby="leads-title">
          <h2 id="leads-title">Where to look first</h2>
          {state.leads.length > 0 && (
            <div className="table-wrap" tabIndex={0} role="region" aria-label={`The highest-ranked seats in ${name}`}>
              <table className="browse-table finder-table">
                <thead><tr><th scope="col">Seat</th><th scope="col">Last primary</th><th scope="col">Last general</th><th scope="col">President, 2024</th><th scope="col">Next</th><th scope="col">Priority</th></tr></thead>
                <tbody>{state.leads.map((seat) => (
                  <tr key={seat.id}>
                    <th scope="row"><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><small>{seat.holder} <span className={`party-letter holder-${seat.party[0]}`}>{seat.party === "Other" ? "Ind." : seat.party[0]}</span></small></th>
                    <td><PrimaryCell seat={seat} /></td><td><GeneralCell seat={seat} /></td><td><PresidentCell seat={seat} /></td><td><NextCell seat={seat} /></td><td><strong>{seat.score!.toFixed(1)}</strong><small>#{fmtCount(seat.rank!)}</small></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <p className="seat-note">{state.leads.length === 0 ? "No seat here scores in the upper half of the national list." : "The highest priority scores here, at most ten, from the upper half of the national list."}{state.replaced > 0 && <> {fmtCount(state.replaced)} more {state.replaced === 1 ? "was" : "were"} left out because <Link prefetch={false} href={`/new-members?state=${state.code}`}>somebody new won {state.replaced === 1 ? "it" : "them"} in 2026</Link>, and the score describes the person leaving.</>} A score says where to look first and is not a forecast.{state.unranked > 0 ? ` ${fmtCount(state.unranked)} of these seats ${state.unranked === 1 ? "has" : "have"} no score, and each one’s page says why.` : ""} <Link prefetch={false} href={`/find${seatQuerySearch({ state: state.code })}`}>All {fmtCount(seats.length)} seats</Link>. <Link prefetch={false} href={`/in-the-news?state=${state.code}#list`}>What papers wrote about its Democrats</Link>.</p>
        </section>

        {!district && <section className="record-section" aria-labelledby="margin-title">
          <h2 id="margin-title">How its legislative districts voted for president</h2>
          {state.legislature.placed > 0 ? <>
            <MarginChart data={state.legislature} name={name} />
            <p className="seat-note">{fmtCount(state.legislature.placed)} legislative seats by who carried the district in 2024{nonpartisan ? "" : " and who holds it now"}{state.legislature.missing > 0 ? `. ${fmtCount(state.legislature.missing)} more have no presidential figure for their district` : ""}.{nonpartisan ? "" : ` Toward the right, ${state.code === "LA" ? "another Democrat is usually the main opponent" : "the Democratic primary usually decides the seat"}. A seat held against the vote stands on the other party’s side of the middle.`}</p>
          </> : <p className="seat-gap">Left Field has no 2024 vote for president by legislative district for {name}.</p>}
        </section>}

        <section className="record-section" aria-labelledby="filing-title">
          <h2 id="filing-title">When to file</h2>
          {state.filings.length > 0 ? <ul className="state-filings">{state.filings.map((entry) => <Filing key={entry.id} entry={entry} now={now} />)}</ul> : <p className="seat-gap">The filing calendar covers the 50 states’ 2027 and 2028 elections and not {district ? "the District of Columbia" : name}.</p>}
          {state.filings.length > 0 && <p><a href={`/calendar/filing-deadlines.ics?state=${state.code}`}>Add {name}’s dates to your calendar</a></p>}
          <h3>What to hand in for the Democratic primary</h3>
          <HandIn code={state.code} offices={offices} />
        </section>

        <OpenAndSpecial code={state.code} name={name} now={now} />
        <NewHere code={code} name={name} />

        {!district && <section className="record-section" aria-labelledby="state-cities-title">
          <h2 id="state-cities-title">City elections in 2027</h2>
          <Cities code={state.code} name={name} now={now} />
        </section>}

        {!district && <section className="record-section" aria-labelledby="state-issues-title">
          <h2 id="state-issues-title">What its voters decided</h2>
          {state.issues.length > 0 ? <ul className="state-issues">{state.issues.map(({ question, statewideShare, placed }) => (
            <li key={question.id}>
              <p><strong>{statewideShare.toFixed(1)}%</strong> {question.stand}<small>{question.year}, {QUESTION_TOPICS[question.topic]}. {question.name}</small></p>
              {placed ? <p>It won in {fmtCount(placed.wonBy)} of {fmtCount(placed.seats)} districts. {placed.crossover > 0 ? `Trump carried ${fmtCount(placed.crossover)} of those.` : ""} <Link prefetch={false} href={`/find${seatQuerySearch({ state: state.code, chamber: placed.chamber, issue: question.id, sort: "issue" })}`}>The districts</Link></p> : <p className="seat-gap">Too few of the state’s precincts can be placed in its districts, so only the statewide count is kept.</p>}
            </li>
          ))}</ul> : <p className="seat-gap">Left Field has no statewide ballot question since 2022 for {name}. A seat’s page shows how similar districts elsewhere voted.</p>}
        </section>}

        {!district && <section className="record-section" aria-labelledby="run-title">
          <h2 id="run-title">Who has registered to run for Congress</h2>
          {state.registered.length > 0 ? <ul className="state-registered">{state.registered.map(({ seat, people }) => <li key={seat.id}><strong><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link></strong> {listed(people.map((row) => `${row.name} (${row.party}${row.active ? ", over $5,000" : ""})`))}</li>)}</ul> : <p className="seat-gap">Nobody but the holders has registered with the Federal Election Commission for these seats’ next elections.</p>}
          {state.registered.length > 0 && <p className="seat-note">{active.length === 0 ? "None of them has passed $5,000 yet, the mark at which the law counts a candidate. " : ""}Anyone can register. <Link href="/registered">How to read this</Link>.</p>}
        </section>}

        {declaredSeats(seats).length > 0 && <section className="record-section" aria-labelledby="declared-title">
          <h2 id="declared-title">Who says they are running in {DECLARED_YEAR}</h2>
          <DeclaredList seats={seats} />
          <p className="seat-note"><Link href={`/2027#${state.filings.find(({ year }) => year === DECLARED_YEAR)?.id ?? ""}`}>Every seat on the {DECLARED_YEAR} ballot in {name}</Link></p>
        </section>}

        <section className="record-section" aria-labelledby="state-places-title">
          <h2 id="state-places-title">Its largest places</h2>
          <div className="area-tables"><Places title={state.code === "LA" ? "Parish" : state.code === "AK" ? "Borough or census area" : "County"} places={state.counties} /><Places title="City or town" places={state.communities} /></div>
          <p className="seat-note">Each name opens every seat its residents vote for. Seats counts House and legislative seats and leaves out the statewide ones. Residents of all ages in the 2020 census, on {linesUsed(state.code)}.</p>
        </section>

        {whole && <section className="record-section" aria-labelledby="state-people-title"><h2 id="state-people-title">Who lives here</h2><People seat={whole} profile={profileForSeat(whole)} /></section>}

        <section className="record-section" aria-labelledby="state-unions-title">
          <h2 id="state-unions-title">Where workers voted on a union</h2>
          {unions.elections > 0 ? <>
            <p>Private workplaces here held <strong>{fmtCount(unions.elections)}</strong> union elections in cases that closed {unionSpanWords()}. The union won {fmtCount(unions.won)}, at workplaces where {fmtCount(unions.workers)} people could vote.</p>
            <UnionWinners tally={unions} />
            {unions.largest.length > 0 && <UnionTable rows={unions.largest} label={`Largest workplaces in ${name} that voted a union in`} state={false} />}
            <p className="seat-note">The table shows the largest workplaces that voted a union in. The National Labor Relations Board covers most private employers and leaves out public workers, railroads and airlines. <Link prefetch={false} href={`/unions${unionQuerySearch({ state: state.code })}`}>All {fmtCount(unions.elections)} elections</Link>.</p>
          </> : <p className="seat-gap">The National Labor Relations Board closed no union election here {unionSpanWords()}.</p>}
        </section>

        <section className="record-section" aria-labelledby="research-title">
          <h2 id="research-title">Where the records are</h2>
          {research && <ul className="state-links">
            <li><a href={research.campaignFinance.url}>Campaign finance reports</a><small>{research.campaignFinance.agency}</small></li>
            <li><a href={research.bills}>Bills and votes</a><small>The legislature’s own site</small></li>
            {research.ethics.url && <li><a href={research.ethics.url}>Officeholders’ financial disclosures</a><small>{research.ethics.agency}</small></li>}
          </ul>}
          <h3>Getting the voter list</h3>
          <p>A campaign needs the list to know whose doors to knock on, and a poll needs it to draw a fair sample.</p>
          <VoterList stateCode={state.code} stateName={district ? "The District of Columbia" : name} />
        </section>
      </main>
    </Shell>
  );
}
