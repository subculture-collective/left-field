import Link from "next/link";

import { fmtCount } from "@/components/presentational";
import { Gap } from "@/components/seat-cells";
import type { SeatFacts } from "@/lib/seat-facts";
import { primariesFor } from "@/lib/primary-precincts";
import { precinctsFor, precinctSource, type PrecinctList, type SeatPrecinct } from "@/lib/seat-precincts";

const precincts = (count: number): string => `${fmtCount(count)} ${count === 1 ? "precinct" : "precincts"}`;
const share = (value: number): string => `${value.toFixed(value >= 99.95 || value === 0 ? 0 : 1)}%`;

/** How concentrated the district's Harris votes are, and what the seat's own Democrats did against them. */
export function PrecinctSummary({ list }: { list: PrecinctList }) {
  const { half, race, harris, centralShare } = list, count = list.precincts.length, behind = race ? race.harris - race.democratic : 0, percent = race && race.harris > 0 ? Math.abs(behind / race.harris) * 100 : 0;
  return (
    <>
      <p className="seat-say">{count === 1 ? <>The district is one precinct, with <strong>{fmtCount(harris)}</strong> votes for Harris.</> : <><strong>{fmtCount(harris)}</strong> people here voted for Harris in 2024. {centralShare >= 1 ? "Of the votes counted by precinct, half" : "Half"} came from <strong>{fmtCount(half)}</strong> of the district’s {precincts(count)}.</>}</p>
      {race && percent >= 0.5 && <p>{race.all ? "Democrats running for this seat" : "In the precincts with a count for this seat, its Democrats"} got <strong>{fmtCount(Math.abs(behind))}</strong> {behind > 0 ? "fewer" : "more"} votes than Harris, {percent.toFixed(percent < 10 ? 1 : 0)}% {behind > 0 ? "fewer. Those people left this line blank or chose someone else." : "more."}{behind < 0 && !race.opposed ? " No Republican was on the ballot, so some of them came from Trump voters." : ""}</p>}
      {list.stateCount !== null && <p className="seat-gap">The state’s own count gives Harris {fmtCount(list.stateCount)} votes in this district. The precinct returns add up to {fmtCount(harris)}, because they leave out some mail votes or do not say on which side of the line they fall. Use the order of the precincts more than the numbers.</p>}
      {list.earlyEstimated && <p className="seat-gap">Louisiana counts early votes, about half of all, for each parish and not for each precinct. The early votes in these figures are an estimate from how many people of each precinct voted. Use the order of the precincts more than the numbers.</p>}
      {centralShare >= 1 && <p className="seat-gap">{centralShare.toFixed(0)}% of the district’s votes, mostly early and mail ballots, were counted centrally and reported under one heading. They cannot be placed in a neighborhood, so the figures by precinct are lower than the number of people who live and vote there.</p>}
    </>
  );
}

export function PrecinctTable({ rows, label, race, running = false }: { rows: readonly SeatPrecinct[]; label: string; race: boolean; running?: boolean }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className={`area-table precinct-table${race ? " with-race" : ""}`}>
        <thead><tr><th scope="col">Precinct</th><th scope="col">Harris</th><th scope="col">Trump</th><th scope="col">Harris share</th>{race && <><th scope="col">Democrats for this seat</th><th scope="col">Behind Harris</th></>}{running && <th scope="col">Running total</th>}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.published}-${row.area}-${index}`}>
              <th scope="row">{row.name}<small>{row.area}{row.split ? " · this district’s part" : ""}</small></th>
              <td><strong>{fmtCount(row.harris)}</strong></td><td>{fmtCount(row.trump)}</td><td>{row.votes > 0 ? share(row.share) : "—"}</td>
              {race && <><td>{row.race ? fmtCount(row.race.democratic) : <Gap reason="The file has no usable count for this seat in this precinct." />}</td><td>{row.behind === null ? <Gap reason="The file has no usable count for this seat in this precinct." /> : row.behind < 0 ? `${fmtCount(-row.behind)} ahead` : fmtCount(row.behind)}</td></>}
              {running && <td>{share(row.runningTotal)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The precincts to start with, on a seat page or in a brief. */
export function DistrictPrecincts({ seat, most = 5, links = true }: { seat: SeatFacts; most?: number; links?: boolean }) {
  const { list, reason } = precinctsFor(seat);
  if (!list) return <p className="seat-gap">{reason}</p>;
  const shown = list.precincts.slice(0, most);
  return (
    <div className="district-precincts">
      <PrecinctSummary list={list} />
      {shown.length > 1 && <><h4>The {shown.length} with the most Harris votes</h4><PrecinctTable rows={shown} label="Precincts with the most Harris votes" race={false} running /></>}
      {shown.length > 1 && <p>{seat.stateCode === "LA" ? "A contested October election for the legislature in 2023 drew about half as many votes as the presidential election in the same district in 2024. Check the order against a voter list." : primariesFor(seat).contests ? "This order suits a general election. For a primary, go by the votes in Democratic primaries below: many people who voted for Harris do not vote in one." : "This order suits a general election. Many people who voted for Harris do not vote in a Democratic primary, and Left Field has no primary votes by precinct here, so for a primary check the order against a voter list."}</p>}
      <p className="seat-note">{precinctSource(seat.stateCode)} Running total is the percent of the district’s Harris votes in that precinct and the ones above it.{links && <> <Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}/precincts`}>{list.precincts.length > shown.length ? `All ${precincts(list.precincts.length)}, with a download` : "The full table, with a download"}</Link></>}</p>
    </div>
  );
}
