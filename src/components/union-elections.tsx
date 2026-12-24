import Link from "next/link";

import { fmtCount, fmtDate } from "@/components/presentational";
import { Gap } from "@/components/seat-cells";
import { listed } from "@/components/registered-line";
import { areaLabel } from "@/lib/district-areas";
import type { SeatFacts } from "@/lib/seat-facts";
import { seatQuerySearch } from "@/lib/seat-finder";
import { NO_FAMILY, unionElectionSpan, unionQuerySearch, unionsFor, type PlacedElection, type UnionTally } from "@/lib/union-elections";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

/** "October 2020" for a date in it. */
const month = (date: string): string => new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
export const unionSpanWords = (): string => { const { from, to } = unionElectionSpan(); return `from ${month(from)} to ${month(to)}`; };
const elections = (count: number): string => `${fmtCount(count)} ${count === 1 ? "union election" : "union elections"}`;
const MOST_SHARED = 4, MOST_UNIONS = 6;

export function UnionWinners({ tally }: { tally: UnionTally }) {
  const named = tally.unions.filter(({ family }) => family !== NO_FAMILY), shown = named.slice(0, MOST_UNIONS), rest = tally.won - shown.reduce((sum, { won }) => sum + won, 0);
  if (shown.length === 0) return null;
  return <ul className="union-winners" aria-label="Elections won, by union">{shown.map(({ family, won }) => <li key={family}><strong>{fmtCount(won)}</strong> {family}</li>)}{rest > 0 && <li><strong>{fmtCount(rest)}</strong> others</li>}</ul>;
}

/** With `seats`, each city opens the seats its residents vote for. */
export function UnionTable({ rows, label, state = true, seats = false }: { rows: readonly PlacedElection[]; label: string; state?: boolean; seats?: boolean }) {
  const cityOf = (row: PlacedElection): string => `${row.city}${state ? `, ${row.stateCode}` : ""}`, count = (value: number, more: boolean) => more ? <strong>{fmtCount(value)}</strong> : fmtCount(value);
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="area-table union-table">
        <thead><tr><th scope="col">Workplace</th><th scope="col">Union</th><th scope="col">For</th><th scope="col">Against</th><th scope="col">Could vote</th><th scope="col">Vote held</th></tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.caseNumber}-${index}`}>
              <th scope="row"><a href={`https://www.nlrb.gov/case/${row.caseNumber}`}>{row.employer}</a><small>{seats && row.place ? <Link prefetch={false} href={`/find${seatQuerySearch({ area: row.place.code })}`} aria-label={`Seats that ${row.city}, ${row.stateCode} votes for`}>{cityOf(row)}</Link> : cityOf(row)}{row.kind === "RD" ? " · vote on ending the union" : ""}</small></th>
              <td>{row.union}</td><td>{count(row.votesFor, row.votesFor > row.votesAgainst)}</td><td>{count(row.votesAgainst, row.votesAgainst > row.votesFor)}</td><td>{row.eligible === 0 ? <Gap reason="The report does not say how many could vote." /> : fmtCount(row.eligible)}</td><td>{row.held ? fmtDate(row.held) : `Closed ${fmtDate(row.closed)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Who has been organizing at private workplaces in a seat's district, and in the cities it shares. */
export function DistrictUnions({ seat, most = 5, links = true }: { seat: SeatFacts; most?: number; links?: boolean }) {
  const found = unionsFor(seat, most);
  if (!found) return <p className="seat-gap">The Census gives this seat no district, so its workplaces cannot be placed.</p>;
  const { inside, shared, statewide } = found, where = statewide ? `in ${US_STATE_NAMES[seat.stateCode] ?? seat.stateCode}` : "in the cities and towns wholly inside this district";
  if (inside.elections === 0 && shared.length === 0) return <p className="seat-gap">The National Labor Relations Board closed no union election in this district’s cities and towns {unionSpanWords()}.</p>;
  return (
    <div className="district-unions">
      {inside.elections > 0
        ? <><p>Private workplaces {where} held <strong>{elections(inside.elections)}</strong> in cases that closed {unionSpanWords()}. The union {inside.elections === 1 ? inside.won ? "won it" : "lost it" : `won ${inside.won === inside.elections ? "all of them" : inside.won === 0 ? "none of them" : fmtCount(inside.won)}`}{inside.won > 0 ? `, ${inside.won === 1 ? "at a workplace" : "at workplaces"} where ${fmtCount(inside.workers)} ${inside.workers === 1 ? "person" : "people"} could vote` : ""}.</p>{inside.won > 1 && <UnionWinners tally={inside} />}</>
        : <p>No union election closed {where} {unionSpanWords()}.</p>}
      {inside.largest.length > 0 && <><h4>{inside.largest.length === 1 ? "The workplace that voted a union in" : "The largest workplaces that voted a union in"}</h4><UnionTable rows={inside.largest} label="Largest workplaces that voted a union in" state={false} /></>}
      {shared.length > 0 && <p>{inside.elections > 0 ? "The district also shares" : "The district shares"} {listed(shared.slice(0, MOST_SHARED).map(({ area, tally: { elections: held, won } }) => `${areaLabel(area)} (${fmtCount(held)} ${held === 1 ? "election" : "elections"}, ${fmtCount(won)} won)`))}{shared.length > MOST_SHARED ? ` and ${fmtCount(shared.length - MOST_SHARED)} more places` : ""} with other districts. The reports name a workplace’s city and nothing closer, so those elections cannot be placed on one side of a district line.</p>}
      {inside.elections === 0 && shared[0]!.tally.won > 1 && <><h4>Who won in {areaLabel(shared[0]!.area)}</h4><UnionWinners tally={shared[0]!.tally} /></>}
      <p className="seat-note">National Labor Relations Board election reports. They cover most private employers and leave out teachers and other public workers, railroads and airlines. A vote for a union is not yet a contract.{links && <> <Link prefetch={false} href={`/unions${unionQuerySearch({ state: seat.stateCode })}`}>Every union election in {US_STATE_NAMES[seat.stateCode]}</Link></>}</p>
    </div>
  );
}
