import Link from "next/link";

import { fmtCount } from "@/components/presentational";
import { contestTitle, percent, primariesFor, sharesInWords, type PrimaryContest, type PrimaryPrecinct } from "@/lib/primary-precincts";
import type { SeatFacts } from "@/lib/seat-facts";

const share = (value: number): string => `${value.toFixed(value >= 99.95 || value === 0 ? 0 : 1)}%`;
const CHAMBER_DISTRICTS: Readonly<Record<string, string>> = { house: "U.S. House districts", upper: "state senate districts", lower: "state house districts" };

/** Who won here and by how much, and how few places most of the votes came from. */
export function PrimarySummary({ contest, chamber }: { contest: PrimaryContest; chamber: string }) {
  const { people, totals, others, cast, whole, led, half, precincts, centralShare, units: [unit, units], last, partial, seats } = contest, count = precincts.filter(({ central }) => !central).length;
  return (
    <>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="The result here">
        <table className="area-table primary-result">
          <thead><tr><th scope="col">Candidate</th><th scope="col">Share here</th><th scope="col">Votes here</th>{whole && <><th scope="col">Share in {whole.area}</th><th scope="col">Place among {whole.of} {CHAMBER_DISTRICTS[chamber]}</th></>}{count > 1 && <th scope="col">{units[0]!.toUpperCase() + units.slice(1)} led</th>}</tr></thead>
          <tbody>
            {people.map((name, at) => <tr key={name}><th scope="row">{name}<span className="money-bar" aria-hidden="true"><i style={{ width: `${percent(totals[at]!, cast)}%` }} /></span></th><td><strong>{share(percent(totals[at]!, cast))}</strong></td><td>{fmtCount(totals[at]!)}</td>{whole && <><td>{share(percent(whole.totals[at]!, whole.cast))}</td><td>{whole.ranks[at]}</td></>}{count > 1 && <td>{fmtCount(led[at]!)}</td>}</tr>)}
            {others > 0 && <tr className="area-rest"><th scope="row">Everyone else</th><td>{share(percent(others, cast))}</td><td>{fmtCount(others)}</td>{whole && <><td /><td /></>}{count > 1 && <td />}</tr>}
          </tbody>
        </table>
      </div>
      <p>{count > 1 ? <>{centralShare >= 1 ? `Of the votes counted by ${unit}, half` : <>Half of the <strong>{fmtCount(cast)}</strong> votes</>} came from <strong>{fmtCount(half)}</strong> of the {fmtCount(count)} {units} here.</> : <>All {fmtCount(cast)} votes are from one {unit}.</>}{contest.choices ? ` These are ${contest.choices}.` : ""}{last && ` In the last round, between two, ${sharesInWords(last.people, last.here, last.here.reduce((sum, votes) => sum + votes, 0))}. In all of ${whole!.area} it was ${sharesInWords(last.people, last.whole, last.whole.reduce((sum, votes) => sum + votes, 0))}.`}</p>
      {seats > 1 && <p className="seat-gap">Each voter could choose up to {seats} people, so the shares are of votes, not of voters.</p>}
      {partial !== null && <p className="seat-gap">These counts cover the part of the district inside the city, where {partial}% of its votes for president were cast in 2024.</p>}
      {centralShare >= 1 && <p className="seat-gap">{centralShare.toFixed(0)}% of the votes were counted for a wider area under one heading, such as an early voting site or mail ballots. They belong to no {unit}, so the figures by {unit} are too low.</p>}
    </>
  );
}

export function PrimaryTable({ rows, contest, label, running = false }: { rows: readonly PrimaryPrecinct[]; contest: Pick<PrimaryContest, "people" | "units">; label: string; running?: boolean }) {
  const others = rows.some((row) => row.others > 0), unit = contest.units[0];
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="area-table precinct-table primary-table">
        <thead><tr><th scope="col">{unit[0]!.toUpperCase() + unit.slice(1)}</th><th scope="col">Votes cast</th>{contest.people.map((name) => <th key={name} scope="col">{name}</th>)}{others && <th scope="col">Everyone else</th>}{running && <th scope="col">Running total</th>}</tr></thead>
        <tbody>
          {rows.map((row, index) => {
            const most = Math.max(...row.votes);
            return (
              <tr key={`${row.area}-${row.name}-${index}`}>
                <th scope="row">{row.name}{!row.name.startsWith(row.area) && <small>{row.area}</small>}</th>
                <td>{fmtCount(row.cast)}</td>
                {row.votes.map((votes, at) => <td key={at}>{votes === most ? <strong>{fmtCount(votes)}</strong> : fmtCount(votes)}<small>{share(percent(votes, row.cast))}</small></td>)}
                {others && <td>{fmtCount(row.others)}</td>}
                {running && <td>{row.runningTotal === null ? "—" : share(row.runningTotal)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Each primary with precinct counts in one line, on a seat page or in a brief; nothing where there is none. */
export function DistrictPrimaries({ seat, links = true }: { seat: SeatFacts; links?: boolean }) {
  const { contests } = primariesFor(seat);
  if (!contests) return null;
  const [unit] = contests[0]!.units;
  return (
    <div className="district-primaries">
      <ul>
        {contests.map((contest) => {
          const { people, totals, cast, whole, half, precincts, units } = contest, count = precincts.filter(({ central }) => !central).length;
          return (
            <li key={contest.id}>
              <strong>{contestTitle(contest)}.</strong> {sharesInWords(people, totals, cast)}{contest.choices ? `, by ${contest.choices}` : ""}.{whole && ` In all of ${whole.area}: ${sharesInWords(people, whole.totals, whole.cast)}.`}{count > 3 && ` Half of the votes here came from ${fmtCount(half)} of ${fmtCount(count)} ${units[1]}.`}
            </li>
          );
        })}
      </ul>
      {links && <p className="seat-note"><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}/primary`}>These primaries, {unit} by {unit}, with a download</Link></p>}
    </div>
  );
}

