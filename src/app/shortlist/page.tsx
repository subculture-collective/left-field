import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fragment } from "react";

import { AreaPicker, chosenPlace, placeOf } from "@/components/area-picker";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { WordButton } from "@/components/word-button";
import { AHEAD_OF_HARRIS, CHALLENGER_FLOOR, CLOSE_GENERAL, costFor, FEW_OF_DISTRICT, filingDays, LAST_YEAR, NEW_LEAD, openCities, parseOffice, shortlist, SHORTLIST_GROUPS, SHORTLIST_OFFICES, shortlistHref, type Reason, type ShortlistGroup, type ShortlistSeat } from "@/lib/area-shortlist";
import { cityHref, deadlineText } from "@/lib/city-elections";
import { CLOSE_BELOW, SAFE_LEAD } from "@/lib/close-primaries";
import { COMPARE_LIMIT, compareHref } from "@/lib/compare-seats";
import { coversState, regionCodes, regionLabel } from "@/lib/district-areas";
import { DSA_LIST, dsaFor, dsaLocalsIn } from "@/lib/dsa-officeholders";
import { filingEntryFor } from "@/lib/filing-calendar";
import { planSeat } from "@/lib/planning-norms";
import { leftVoteNote } from "@/lib/primary-precincts";
import { votesToWin, votesToWinWords } from "@/lib/seat-brief";
import { CHAMBER_NAMES, type SeatFacts } from "@/lib/seat-facts";
import { seatQuerySearch } from "@/lib/seat-finder";
import { listed, presidentWords } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";
import { specialFor } from "@/lib/special-elections";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/shortlist", "A shortlist for your area", "Name your county, city or town and get every seat it votes for, sorted into the ones to look at first and the ones to leave alone, with the case for and against each.");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
/** Seats told in full before the rest of their group goes into a table. */
const FULL: Readonly<Partial<Record<ShortlistGroup, number>>> = { look: 8, general: 4 };
const EXAMPLES = [["P1714000", "Chicago, IL"], ["C42003", "Allegheny County, PA"], ["P2511000", "Cambridge, MA"]] as const;

const INTRO: Readonly<Record<ShortlistGroup, string>> = {
  look: `Harris carried these, or a Democrat won them last, and something is open: nobody defends the seat, the holder had under ${CLOSE_BELOW}% in the last primary or, if new, won it by less than ${NEW_LEAD} points, or a member of Congress votes against the left more than most.`,
  general: `Republicans hold these, or a Democrat is leaving one that Trump carried. Either the vote for president or the last general election was within ${CLOSE_GENERAL} points, or Harris carried the district.`,
  defend: "These are members or endorsees of the Democratic Socialists of America (DSA), or members of Congress whom other left groups endorsed or who vote with the left nearly every time. Their own last primary was close, or the general election could be.",
  untested: "Safe or leaning Democratic, and no other Democrat ran last time. That says nothing about how the holder would do against one. These take the most asking around.",
  unknown: "A fact the sorting needs is missing, so these are set apart and not judged. The reason beside each says what to find out.",
  leave: "Each has one main reason. If you know something the record does not, trust that over this list.",
};

const Because = ({ reason, strong }: { reason: Reason; strong?: boolean }) => <li>{strong ? <strong>{reason.text}</strong> : reason.text} <Link prefetch={false} className="short-from" href={reason.href}>{reason.page}</Link></li>;
const SeatName = ({ row: { seat, next } }: { row: ShortlistSeat }) => <><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><small>{next.name ?? "A new member"} <span className={`party-letter holder-${next.party[0]}`}>{next.party === "Other" ? "Ind." : next.party[0]}</span></small></>;
const inArea = ({ seat, area }: ShortlistSeat): string => coversState(seat) ? "statewide" : area.ofDistrict >= 99.5 ? "all of it in your area" : `${area.ofDistrict < 1 ? "under 1" : Math.round(area.ofDistrict)}% of it in your area`;

function Filing({ seat }: { seat: SeatFacts }) {
  const entry = specialFor(seat.id) ? null : filingEntryFor(seat);
  if (!entry) return null;
  return <li>{entry.deadline.date ? <>Candidates file by {fmtDate(entry.deadline.date)}{entry.primary.date && <> for the {fmtDate(entry.primary.date)} primary</>}.</> : <>The {entry.year} filing day is not set.</>} <Link prefetch={false} className="short-from" href={`/calendar#${entry.id}`}>Filing calendar</Link></li>;
}

function FullSeat({ row }: { row: ShortlistSeat }) {
  const { seat, next, openings, helps, against, group } = row, planned = planSeat(seat), votes = votesToWinWords(seat, votesToWin(seat, planned), planned.shared), id = encodeURIComponent(seat.id), open = openings.some(({ page }) => page === "Open seats" || page === "Special elections"), cost = costFor(seat, open), reasons = group === "general" ? [row.why, ...openings] : openings;
  return (
    <article className="short-seat" aria-labelledby={`short-${seat.id}`}>
      <header>
        <h3 id={`short-${seat.id}`}><Link prefetch={false} href={`/priorities/${id}`}>{seat.label}</Link></h3>
        <p>{CHAMBER_NAMES[seat.chamber]}, {inArea(row)}. {next.appointed ? <>{seat.holder} is leaving, and {next.name ? <>{next.name} is to serve</> : "somebody not yet named will serve"} until the election.</> : next.isNew ? <>{next.name ?? "A new member"} takes over from {seat.holder} after winning in 2026.</> : <>Held by {seat.holder}.</>}</p>
      </header>
      <div className="short-sides">
        <div><h4>For</h4><ul>{reasons.map((reason) => <Because key={reason.text} reason={reason} strong />)}{helps.map((reason) => <Because key={reason.text} reason={reason} />)}</ul></div>
        <div><h4>Against</h4>{against.length > 0 ? <ul>{against.map((reason) => <Because key={reason.text} reason={reason} />)}</ul> : <p>Nothing in the rules below. {next.isNew ? "Nobody knows yet how" : "The record does not say how"} {next.name ?? "the new member"} votes{next.isNew ? "" : " in the legislature"}, so ask people who follow it.</p>}</div>
        <div><h4>What it takes</h4><ul>{votes ? <li>{votes} <PrivateLink className="short-from" href={`/tools/campaign-math?seat=${id}`}>Count the votes</PrivateLink></li> : <li>No vote count is kept here to work from.</li>}{cost && <Because reason={cost} />}<Filing seat={seat} /></ul></div>
      </div>
      <p className="screen-links short-next"><PrivateLink href={`/priorities/${id}/brief`}>Write the brief<span className="sr-only"> for {seat.label}</span></PrivateLink></p>
    </article>
  );
}

function SeatTable({ rows, label, last }: { rows: readonly ShortlistSeat[]; label: string; last: "why" | "votes" }) {
  const left = last === "votes" && rows.some(({ leftVote }) => leftVote !== null);
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="browse-table short-table">
        <thead><tr><th scope="col">Seat</th><th scope="col">In your area</th><th scope="col">President, 2024</th>{left && <th scope="col">For Sanders’s candidate</th>}<th scope="col">{last === "why" ? "Reason" : "Votes to win"}</th></tr></thead>
        <tbody>{rows.map((row) => {
          const { seat, why, mayOpen, leftVote } = row, race = last === "votes" ? votesToWin(seat)[0] : undefined;
          return (
            <tr key={seat.id} data-statewide={coversState(seat) || undefined}>
              <th scope="row"><SeatName row={row} /></th>
              <td>{coversState(seat) ? "Statewide" : `${row.area.ofDistrict < 1 ? "Under 1" : Math.round(row.area.ofDistrict)}%`}</td>
              <td>{seat.president ? presidentWords(seat.president) : "No figure"}</td>
              {left && <td className="short-left">{leftVote ? <><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}/primary?contest=${leftVote.primary.id}`}>{Math.round(leftVote.here)}%<span className="sr-only"> in {seat.label}</span></Link><small>{leftVoteNote(leftVote)}</small></> : "Not counted here"}</td>}
              <td className={last === "votes" ? "short-votes" : undefined}>{last === "why" ? <>{why.text} <Link prefetch={false} className="short-from" href={why.href}>{why.page}</Link></> : race?.rows[0] ? <><strong>{fmtCount(race.rows[0].votesToWin)}</strong><small>{race.rows[0].evidence.label}</small></> : "No count to work from"}{mayOpen && <span className="short-may">{mayOpen.text} <Link prefetch={false} className="short-from" href={mayOpen.href}>{mayOpen.page}</Link></span>}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

function Group({ group, rows }: { group: ShortlistGroup; rows: readonly ShortlistSeat[] }) {
  if (rows.length === 0) return null;
  const full = FULL[group] ?? 0, rest = rows.slice(full);
  return (
    <section className="short-group" aria-labelledby={`group-${group}`}>
      <h2 id={`group-${group}`}>{SHORTLIST_GROUPS[group]} <small>{fmtCount(rows.length)} {rows.length === 1 ? "seat" : "seats"}</small></h2>
      <p className="seat-note">{INTRO[group]}{group === "untested" && rows.some(({ leftVote }) => leftVote !== null) && <> Seats mostly in your area come first, then those that voted most for the candidate Bernie Sanders endorsed in <Link prefetch={false} href="/primary-votes">a primary the whole state or city voted in</Link>.</>}</p>
      {rows.slice(0, full).map((row) => <FullSeat key={row.seat.id} row={row} />)}
      {rest.length > 0 && <>{full > 0 && <h3 className="short-rest">{rest.length === 1 ? "One more" : `${fmtCount(rest.length)} more`}</h3>}<SeatTable rows={rest} label={SHORTLIST_GROUPS[group]} last={group === "untested" ? "votes" : "why"} /></>}
    </section>
  );
}

/** "11 to look at first, 1 to contest in the general and 16 to leave alone for now". */
const PARTS: Readonly<Record<ShortlistGroup, (count: string, one: boolean) => string>> = {
  look: (count) => `${count} to look at first`, general: (count) => `${count} to contest in the general`, defend: (count, one) => `${count} where the holder may need ${one ? "help" : "help keeping it"}`,
  untested: (count) => `${count} where nobody has tested the holder`, unknown: (count) => `${count} where too little is known`, leave: (count) => `${count} to leave alone for now`,
};

export default async function Shortlist({ searchParams }: Props) {
  const params = await searchParams, regions = typeof params.area === "string" ? regionCodes(params.area) : [], office = parseOffice(params.office), place = placeOf(params.place), only = chosenPlace(place);
  if (only) redirect(shortlistHref([...regions, only], office));
  const now = new Date(), rows = regions.length > 0 ? shortlist(regions, office, now) : [], inside = (group: ShortlistGroup) => rows.filter((row) => row.group === group), groups = (Object.keys(SHORTLIST_GROUPS) as ShortlistGroup[]).map((group) => ({ group, rows: inside(group) })), names = regions.map(regionLabel), where = names.length > 3 ? `these ${names.length} places` : listed(names);
  const allies = rows.flatMap((row) => { const dsa = dsaFor(row.seat.id); return dsa ? [{ row, dsa }] : []; }), locals = regions.length > 0 ? dsaLocalsIn(regions) : [];
  const days = filingDays(rows, now), cities = openCities(regions, now), first = [...inside("look"), ...inside("general")].slice(0, COMPARE_LIMIT).map(({ seat }) => seat.id), specials = rows.flatMap(({ seat }) => { const race = specialFor(seat.id, now); return race ? [{ seat, race }] : []; });
  return (
    <Shell>
      <main id="content" className="page finder-page short-page">
        <header className="tool-hero">
          <p className="eyebrow">SHORTLIST</p>
          <h1>{regions.length > 0 ? <>Where to look first in {where}</> : "A shortlist for your area"}</h1>
          <p className="lede">{rows.length > 0 ? <>Voters here choose who holds {fmtCount(rows.length)} {office ? `seats in ${SHORTLIST_OFFICES[office].replace(/^T/, "t")}` : "seats"}: {listed(groups.filter((one) => one.rows.length > 0).map((one) => PARTS[one.group](fmtCount(one.rows.length), one.rows.length === 1)))}.</> : "Name the places your members live. Every seat they vote for is sorted into the ones to look at first and the ones to leave alone, with the case for and against."}</p>
        </header>

        <AreaPicker regions={regions} place={place} button="Sort its seats" href={(codes) => shortlistHref(codes, office)} keep={[...(regions.length > 0 ? [["area", regions.join(",")] as const] : []), ...(office ? [["office", office] as const] : [])]}
          help={<>Add places to cover a chapter’s whole territory{regions.length > 0 ? <>, or <Link prefetch={false} href={`/find${seatQuerySearch({ area: regions.join(",") })}`}>filter the same seats yourself</Link></> : null}. {regions.length === 0 && <>For example: {EXAMPLES.map(([code, name], index) => <Fragment key={code}>{index > 0 && ", "}<Link prefetch={false} href={shortlistHref([code])}>{name}</Link></Fragment>)}.</>}</>} />

        {regions.length > 0 && (
          <div className="short-bar screen-links">
            <p>Show: {([["", "Every office"], ...Object.entries(SHORTLIST_OFFICES)] as const).map(([value, label]) => value === office ? <strong key={value} aria-current="true">{label}</strong> : <Link key={value} prefetch={false} href={shortlistHref(regions, parseOffice(value))}>{label}</Link>)}</p>
            <div>{first.length > 1 && <Link prefetch={false} className="button" href={compareHref(first)}>Compare the first {["two", "three", "four"][first.length - 2]}</Link>}{rows.length > 0 && <WordButton className="button" fileName="seat-shortlist" title={`Where to look first in ${where}`} footer={`Shortlist for ${where}`} />}</div>
          </div>
        )}
        {regions.length > 0 && rows.length === 0 && <section className="empty"><h2>No seats here.</h2><p>Try another place, or <Link prefetch={false} href={`/find${seatQuerySearch({ area: regions.join(",") })}`}>find seats</Link> instead.</p></section>}

        {rows.length > 0 && inside("look").length === 0 && <p className="seat-gap">No seat here meets the rules for a first look. The next groups are where to start, or add the places around this one.</p>}
        {groups.map(({ group, rows: found }) => <Group key={group} group={group} rows={found} />)}

        {(allies.length > 0 || locals.length > 0) && (
          <section className="short-group" aria-labelledby="allies">
            <h2 id="allies">Already in office here <small>{fmtCount(allies.length + locals.length)} {allies.length + locals.length === 1 ? "person" : "people"}</small></h2>
            <p className="seat-note">DSA members and endorsees who hold office in your area or in a city or county that overlaps it, or won one in November 2026. They have won a local race and know who turned out for it. From <a href={DSA_LIST.url}>Wikipedia’s list</a>, read on {fmtDate(DSA_LIST.readOn)}. It misses people, and it does not follow other groups.</p>
            <ul className="short-days short-allies">
              {allies.map(({ row, dsa }) => <li key={row.seat.id}><strong>{dsa.name}</strong><span><Link prefetch={false} href={`/priorities/${encodeURIComponent(row.seat.id)}`}>{row.seat.label}</Link>{row.next.isNew ? ", from January 2027" : ""}</span></li>)}
              {locals.map((one) => <li key={one.area + one.name}><strong>{one.name}</strong><span>{one.office}, {regionLabel(one.area)}{one.elected ? ", newly elected" : ""}</span></li>)}
            </ul>
          </section>
        )}

        {(days.length > 0 || specials.length > 0 || cities.length > 0) && (
          <section className="short-group" aria-labelledby="days">
            <h2 id="days">Filing days in order</h2>
            <p className="seat-note">For the seats above that are not set aside. <Link prefetch={false} href="/ballot-access">What a candidate has to hand in</Link>.</p>
            <ul className="short-days">
              {specials.map(({ seat, race }) => <li key={race.id}><strong>{race.filingDeadline ? fmtDate(race.filingDeadline) : "Not set"}</strong><span>Special election for {seat.label}{race.date ? `, held ${fmtDate(race.date)}` : ""}. <Link prefetch={false} className="short-from" href={`/special-elections#${race.id}`}>Dates and candidates</Link></span></li>)}
              {cities.map((city) => <li key={city.id}><strong>{city.deadline.date ? fmtDate(city.deadline.date) : "Not set"}</strong><span>{city.city}: {listed(city.offices.map(({ name }) => name.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase())))} in 2027.{city.deadline.date ? "" : ` ${deadlineText(city)}`} <Link prefetch={false} className="short-from" href={cityHref(city, now)}>City elections</Link></span></li>)}
              {days.map(({ entry, seats }) => <li key={entry.id}><strong>{entry.deadline.date ? fmtDate(entry.deadline.date) : `Not set for ${entry.year}`}</strong><span>{entry.stateName}, {entry.offices.replace(/^S/, "s")}: {seats.length > 4 ? `${fmtCount(seats.length)} of these seats` : listed(seats.map(({ label }) => label))}.{entry.deadline.date ? entry.deadline.basis === "law" ? " Worked out from the law; the state has not printed the date yet." : "" : ` ${entry.deadline.text}`} <Link prefetch={false} className="short-from" href={`/calendar#${entry.id}`}>Filing calendar</Link></span></li>)}
            </ul>
          </section>
        )}

        <section className="finder-reading" aria-labelledby="rules">
          <h2 id="rules">How the sorting works</h2>
          <p>The same rules run for every seat in the country, in this order. The first that fits decides.</p>
          <ol>
            <li>A seat that is not on the ballot by {LAST_YEAR} is left alone, and so is one whose special election has closed its filing.</li>
            <li>A member or endorsee of DSA is not one to run against. Neither is a member of Congress whom another left group endorsed, or who voted against the left on a tenth or less of the votes that split Democrats. If their last primary was close, as the fourth rule counts it, or the district is within {CLOSE_GENERAL} points, they may need help.</li>
            <li>A seat Republicans hold is one to contest if Harris carried it, or if the vote for president or its last general election was within {CLOSE_GENERAL} points. Otherwise it is left alone. Any other Democrat’s seat that Trump carried is left alone unless the Democrat is leaving.</li>
            <li>A Democrat’s seat is one to look at first if nobody defends it next time, if the holder won their last primary with under {CLOSE_BELOW}%, if a new member won theirs by less than {NEW_LEAD} points, or if they vote against the left in Congress a third of the time or more. More of these reasons put it higher, then more of its people in your area.</li>
            <li>What is left is untested if no other Democrat ran last time, and left alone if one did and lost clearly.</li>
          </ol>
          <h2>What it cannot tell you</h2>
          <ul>
            <li>Everyone who is already on your side in a legislature. DSA’s members and endorsees are marked there, but votes and other endorsements are followed only for Congress. A state member you like can appear under “look first”. Take them off your list.</li>
            <li>Who would run, who would help and what people there are angry about. That takes asking.</li>
            <li>Who would win. A close primary once is a reason to look, not a forecast. Most people who win with under {CLOSE_BELOW}% keep the seat.</li>
          </ul>
          <p className="seat-note">Under {FEW_OF_DISTRICT}% of a district’s people in your area counts against it. So does a district Harris carried by less than {SAFE_LEAD} points, because the nominee then has a real general election. A ballot question is mentioned when it ran {AHEAD_OF_HARRIS} points or more ahead of Harris. The House figure counts everyone since 2018 whose reports show under ${fmtCount(CHALLENGER_FLOOR)} raised by three weeks before the primary.</p>
          <p>Want someone to do the asking with you? <Link href="/research">Seat research</Link>.</p>
        </section>
      </main>
    </Shell>
  );
}
