import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { daysUntil, filingCalendar } from "@/lib/filing-calendar";
import { flippedByLines, marginWords, NEW_LINES_PAGE, newLinesRows, oldParts, TIED, type NewLinesRow } from "@/lib/new-lines";
import { listed } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata(NEW_LINES_PAGE, "How Mississippi’s new districts voted", "Mississippi drew its 174 legislative districts again in December 2026. How each one voted for president in 2024, on the old lines and on the new ones, and where its people come from.");

/** Rows shown before the rest of the table goes under a button. */
const SHOWN = 20;
const CHAMBERS = [["lower", "House"], ["upper", "Senate"]] as const;

function Districts({ rows, label }: { rows: readonly NewLinesRow[]; label: string }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="browse-table short-table lines-table">
        <thead><tr><th scope="col">Seat</th><th scope="col">Old lines, 2024</th><th scope="col">New lines, 2024</th><th scope="col">Where its people lived before</th></tr></thead>
        <tbody>{rows.map(({ label: name, seat, lines, president }) => (
          <tr key={name}>
            <th scope="row">{seat ? <><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{name}</Link><small>{seat.holder} <span className={`party-letter holder-${seat.party[0]}`}>{seat.party === "Other" ? "Ind." : seat.party[0]}</span></small></> : <>{name}<small>Empty when members were last listed</small></>}</th>
            <td data-label="Old">{marginWords(lines.formerMargin)}</td><td data-label="New"><strong>{marginWords(president.margin)}</strong></td><td>{oldParts(lines)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function MississippiDistricts() {
  const rows = newLinesRows(), changed = rows.filter(({ lines }) => lines.changed), same = rows.filter(({ lines }) => !lines.changed), flipped = flippedByLines(rows), others = changed.filter((row) => !flipped.includes(row)), { adopted } = rows[0]!.lines;
  const chamber = (office: string, from = rows): readonly NewLinesRow[] => from.filter((row) => row.chamber === office), number = ({ lines }: NewLinesRow): number => Number(lines.district), sorted = (from: readonly NewLinesRow[]): string => listed([...from].sort((left, right) => number(left) - number(right)).map(({ lines }) => lines.district));
  const maps = (office: string) => chamber(office)[0]!.lines, toTrump = flipped.filter(({ lines }) => lines.formerMargin > 0);
  const entry = filingCalendar().find(({ stateCode, year }) => stateCode === "MS" && year === 2027)!, last = entry.deadline.date, closed = last !== null && daysUntil(last, new Date()) < 0, tied = rows.filter(({ lines, president }) => Math.min(Math.abs(lines.formerMargin), Math.abs(president.margin)) < TIED && lines.formerMargin * president.margin < 0);
  return (
    <Shell>
      <main id="content" className="page finder-page short-page lines-page">
        <header className="tool-hero">
          <p className="eyebrow">MISSISSIPPI, 2027</p>
          <h1>How Mississippi’s new districts voted</h1>
          <p className="lede">The Legislature drew its own {rows.length} districts again on {fmtDate(adopted)}. The elections of 2027 use them{last && (closed ? <>, and filing closed on {fmtDate(last)}</> : <>, and filing closes on {fmtDate(last)}</>)}. This is how each district voted for president in 2024, on the old lines and on the new ones.</p>
          <p><a className="button" href={`${NEW_LINES_PAGE}/districts.csv`} download>Download all {rows.length} as CSV</a></p>
        </header>

        <section className="short-group" aria-labelledby="lines-count">
          <h2 id="lines-count">What changed</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Districts Harris carried, before and after">
            <table className="area-table">
              <thead><tr><th scope="col">Chamber</th><th scope="col">Districts</th><th scope="col">Drawn again</th><th scope="col">Harris carried, old lines</th><th scope="col">Harris carried, new lines</th></tr></thead>
              <tbody>{CHAMBERS.map(([office, name]) => <tr key={office}><th scope="row">{name}</th><td>{fmtCount(chamber(office).length)}</td><td>{fmtCount(chamber(office, changed).length)}</td><td>{fmtCount(chamber(office).filter(({ lines }) => lines.formerMargin > 0).length)}</td><td>{fmtCount(chamber(office).filter(({ president }) => president.margin > 0).length)}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">The old lines are those of November 2026. {tied.map(({ label, lines, president }) => <span key={label}>{label} is too close for an estimate to call: {marginWords(lines.formerMargin)} on the old lines and {marginWords(president.margin)} on the new ones. </span>)}{CHAMBERS.map(([office, name]) => { const kept = chamber(office, same); return kept.length === 0 ? null : <span key={office}>{name} {kept.length === 1 ? "District" : "Districts"} {sorted(kept)} kept their lines, or all but a few homes. </span>; })}</p>
        </section>

        {flipped.length > 0 && (
          <section className="short-group" aria-labelledby="lines-flipped">
            <h2 id="lines-flipped">Seats that change sides</h2>
            <p className="seat-note">{toTrump.length === flipped.length ? `Harris carried these ${flipped.length} districts on the old lines, and Trump carried them on the new ones.` : `${toTrump.length} of these ${flipped.length} districts go from Harris to Trump.`}</p>
            <Districts rows={flipped} label="Seats that change sides" />
          </section>
        )}

        <section className="short-group" aria-labelledby="lines-others">
          <h2 id="lines-others">The other districts drawn again</h2>
          <p className="seat-note">The largest changes in the presidential vote come first.</p>
          <Districts rows={others.slice(0, SHOWN)} label="The largest changes" />
          <details className="more-seats"><summary>{fmtCount(others.length - SHOWN)} more districts</summary><Districts rows={others.slice(SHOWN)} label="The rest of the districts drawn again" /></details>
        </section>

        <section className="finder-reading" aria-labelledby="lines-reading">
          <h2 id="lines-reading">How this was worked out</h2>
          <ul>
            <li>The state publishes a map of every new district. Left Field placed each 2020 census block on those maps, and checked the result against the precincts the two resolutions name: <a href={maps("lower").page}>House</a> and <a href={maps("upper").page}>Senate</a>. The maps are here: <a href={maps("lower").maps}>House</a> and <a href={maps("upper").maps}>Senate</a>.</li>
            <li>The votes are the state’s 2024 precinct returns, as collected by the MIT Election Data and Science Lab. A precinct that two districts share is divided by where its adults live, so every figure is an estimate.</li>
            <li>A map of the plan that was put online gives the 2024 vote in nine of the new districts. These figures are within half a point of all nine. The same steps on the old lines come within half a point on average of the 61 districts whose vote could be added up directly, and 3 points in the worst of them.</li>
            <li>“Where its people lived before” counts residents in the 2020 census. Someone who runs again in a district with many new people is a stranger to them.</li>
            <li>A seat’s last elections, and the Census figures on its page, are still for the old district. <Link href={`/2027#${entry.id}`}>Every Mississippi seat, sorted by whether to run for it</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
