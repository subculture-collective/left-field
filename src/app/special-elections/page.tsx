import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { Gap } from "@/components/seat-cells";
import { daysUntil } from "@/lib/filing-calendar";
import { presidentWords } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";
import { CONFIDENCE_WORDS, filingShut, type RaceCandidate, runoffName, type SpecialElection, specialElections, SPECIALS_PAGES, SPECIALS_READ } from "@/lib/special-elections";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/special-elections", "Special elections ahead", "Empty seats in Congress and state legislatures that voters fill early: when each votes, the last day to file, who is running and how the district voted for president.");

const daysLeft = (date: string, now: Date): string => { const days = daysUntil(date, now); return days < 0 ? "Closed" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`; };
const host = (url: string): string => new URL(url).hostname.replace(/^www\./, "");

const PARTY_ORDER = ["Democratic", "Republican"];
/** Names under their party, Democrats first and people whose party no source gives last. */
function byParty(candidates: readonly RaceCandidate[]): readonly (readonly [string, readonly string[]])[] {
  const at = (party: string): number => { const index = PARTY_ORDER.indexOf(party); return party === NO_PARTY ? 9 : index < 0 ? 5 : index; };
  const parties = [...new Set(candidates.map(({ party }) => party ?? NO_PARTY))].sort((left, right) => at(left) - at(right) || left.localeCompare(right));
  return parties.map((party) => [party, candidates.filter((one) => (one.party ?? NO_PARTY) === party).map(({ name }) => name)]);
}
const NO_PARTY = "Party not given";
const shortOffice = ({ office, stateName }: SpecialElection): string => office.replace(`${stateName} `, "").replace("DC Council, ", "");

function Row({ race, now }: { race: SpecialElection; now: Date }) {
  const report = race.source && !race.sources.includes(race.source.url) && race.source.url !== race.official ? race.source : null;
  return (
    <tr id={race.id} className={filingShut(race, now) ? "date-past" : undefined}>
      <th scope="row">{race.filingDeadline ? fmtDate(race.filingDeadline) : "Not set"}{race.filingDeadline && <small>{daysLeft(race.filingDeadline, now)}</small>}</th>
      <td className="city-name">{race.seat ? <Link prefetch={false} href={`/priorities/${encodeURIComponent(race.seat.id)}`}><strong>{race.office}</strong></Link> : <strong>{race.office}</strong>}<small>{race.president ? presidentWords(race.president) : <Gap reason={race.presidentReason ?? "Left Field has no figure for this seat."}>No 2024 figure</Gap>}</small></td>
      <td className="city-dates">{race.date ? fmtDate(race.date) : "Not set"}{race.primary && <small>Primary {fmtDate(race.primary)}</small>}{race.runoff && <small>{runoffName(race)} {fmtDate(race.runoff)}</small>}</td>
      <td className="race-running">{race.candidates.length === 0 ? "Nobody named yet" : byParty(race.candidates).map(([party, names]) => <p key={party}><b>{party}</b> {names.join(", ")}</p>)}</td>
      <td className="race-more">
        <details>
          <summary>Rules and sources<span className="sr-only"> for {race.office}</span></summary>
          <p><strong>Why it is empty.</strong> {race.holder} ({race.party}). {race.why}{race.note && ` ${race.note}`}</p>
          {race.dateNote && <p><strong>Election.</strong> {race.dateNote}</p>}
          {race.filingNote && <p><strong>Filing.</strong> {race.filingNote}</p>}
          {race.endorsed.length > 0 && <><p><strong>Union endorsements we found.</strong></p><ul>{race.endorsed.map(({ who, group, url }) => <li key={`${who} ${group}`}>{who}: <a href={url}>{group}</a></li>)}</ul></>}
          <p><strong>Date.</strong> {CONFIDENCE_WORDS[race.confidence]}.</p>
          <ul>
            {race.official && <li><a href={race.official}>{host(race.official)}</a> <small>official</small></li>}
            {report && <li><a href={report.url}>{report.title}</a> <small>{report.publisher}</small></li>}
            {race.sources.map((url) => <li key={url}><a href={url}>{host(url)}</a></li>)}
          </ul>
          {race.date && <p><a href={`/special-elections/special-elections.ics?race=${race.id}`}>Add these dates to your calendar<span className="sr-only">: {race.office}</span></a></p>}
        </details>
      </td>
    </tr>
  );
}

function Races({ races, label, now }: { races: readonly SpecialElection[]; label: string; now: Date }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="calendar-table cities-table races-table">
        <thead><tr><th scope="col">File by</th><th scope="col">Seat</th><th scope="col">Election</th><th scope="col">Who is running</th><th scope="col">More</th></tr></thead>
        <tbody>{races.map((race) => <Row key={race.id} race={race} now={now} />)}</tbody>
      </table>
    </div>
  );
}

export default function SpecialElections() {
  const now = new Date(), races = specialElections(now), shut = races.filter((race) => filingShut(race, now)), open = races.filter((race) => !filingShut(race, now));
  const dated = open.filter(({ filingDeadline }) => filingDeadline !== null), waiting = open.filter(({ filingDeadline }) => filingDeadline === null);
  const harris = races.filter(({ president }) => (president?.margin ?? 0) >= 10), next = dated.filter(({ filingDeadline }) => daysUntil(filingDeadline!, now) <= 60);
  const groups = [...new Set(next.map((race) => `${race.filingDeadline} ${race.stateCode}`))].map((key) => next.filter((race) => `${race.filingDeadline} ${race.stateCode}` === key)).slice(0, 6);
  return (
    <Shell>
      <main id="content" className="page calendar-page races-page">
        <header className="tool-hero">
          <p className="eyebrow">{fmtCount(races.length)} EMPTY SEATS · CHECKED {fmtDate(SPECIALS_READ).toUpperCase()}</p>
          <h1>Special elections ahead</h1>
          <p className="lede">Members who died, resigned or won another office leave seats that voters fill early. {fmtCount(open.length)} of these {fmtCount(races.length)} can still be filed for, and {fmtCount(harris.length)} are in places Harris won by 10 points or more.</p>
        </header>

        {groups.length > 0 && <section className="calendar-next" aria-labelledby="next-title">
          <h2 id="next-title">Next to close</h2>
          <ol>{groups.map((group) => <li key={group[0]!.id}><a href={`#${group[0]!.id}`}><strong>{daysUntil(group[0]!.filingDeadline!, now)}</strong> <span>days</span> {group.length === 1 ? group[0]!.office : `${group[0]!.stateCode === "DC" ? "DC Council" : group[0]!.stateName}, ${group.length} seats`}</a><small>{fmtDate(group[0]!.filingDeadline)}. {group.length === 1 ? `Election ${fmtDate(group[0]!.date)}.` : `${group.map(shortOffice).join(", ")}.`}</small></li>)}</ol>
          <p><a className="button" href="/special-elections/special-elections.ics">Add every date to your calendar</a> <small>An .ics file for Google, Apple or Outlook calendars.</small></p>
        </section>}

        <section className="record-section" aria-labelledby="open-title">
          <div className="finder-count"><h2 id="open-title">Still open to candidates</h2><div><a className="button" href="/special-elections/races.csv" download>Download all as CSV</a></div></div>
          {dated.length > 0 && <Races races={dated} label="Special elections with a filing deadline ahead" now={now} />}
        </section>
        {waiting.length > 0 && <section className="record-section" aria-labelledby="waiting-title">
          <h2 id="waiting-title">Not called yet</h2>
          <p>The seat is empty or soon will be, and the filing deadline is not set. Some states leave only a few weeks between the call and the vote.</p>
          <Races races={waiting} label="Special elections without a filing deadline" now={now} />
        </section>}
        {shut.length > 0 && <section className="record-section" aria-labelledby="shut-title">
          <h2 id="shut-title">Filing has closed</h2>
          <Races races={shut} label="Special elections where filing has closed" now={now} />
        </section>}

        <section className="finder-reading" aria-labelledby="races-reading">
          <h2 id="races-reading">How to read this</h2>
          <ul>
            <li>The list of seats and candidates comes from Wikipedia ({SPECIALS_PAGES.map(({ title, url }, index) => <span key={url}>{index > 0 && " and "}<a href={url}>{title}</a></span>)}), used under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. We looked up dates and deadlines on state pages where there was one, and each row says where its date is from. Its lists leave out the U.S. Senate, so we enter those races by hand.</li>
            <li>“Who is running” is people who filed or said they would. It misses some, and a person can drop out.</li>
            <li>Dates move, and governors add races through the year. Call the state or county election office before you rely on one.</li>
            <li>The winner serves only the rest of the term, so the seat is on the ballot again soon. <Link href="/open-seats">Seats with no incumbent next time</Link> lists the regular elections ahead.</li>
            <li>City elections are on <Link href="/cities">their own page</Link>. <Link href="/corrections">Tell us about a race we missed or a date that is wrong</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
