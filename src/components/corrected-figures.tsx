import Link from "next/link";

import { fmtCount } from "@/components/presentational";
import corrected from "@/lib/corrected-figures.json";

const margin = (points: number): string => points === 0 ? "Tied" : `${points > 0 ? "Harris" : "Trump"} +${Math.abs(points).toFixed(1)}`;

/** Published figures that were wrong, so somebody who used one can tell. */
export function CorrectedFigures() {
  const { president, scores, unopposed } = corrected;
  return (
    <section className="record-section" id="figures">
      <h2>Figures that were wrong</h2>
      <p>If you made a list or a brief with Left Field before {corrected.through}, make it again if it uses anything below.</p>
      <h3>The 2024 presidential vote in some legislative districts</h3>
      <p>Shown {corrected.shown}. Some county files leave out a legislative race, or print it under the wrong district. Left Field dropped those precincts without saying so and still called the figure measured. In {fmtCount(president.onePoint)} districts it was off by a point or more, and in {president.wrongWinner} it named the wrong winner. Votes on ballot questions and lists of precincts in those districts were wrong too.</p>
      <p>A district’s votes are now checked against what its counties cast and how many adult citizens live there. {fmtCount(president.gained)} more districts have a figure, and {president.lost} no longer have one. {fmtCount(scores.changed)} scores changed with them, {scores.fivePoints} of them by five points or more, and {fmtCount(scores.gained)} more seats have a score. <Link prefetch={false} href="/methodology#district-votes">How votes are placed in districts</Link></p>
      <details>
        <summary>The {president.districts.length} districts that moved by two points or more</summary>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Corrected districts. Scroll horizontally to view all columns."><table className="seat-people">
          <caption>Presidential vote in 2024, before and after the correction</caption>
          <thead><tr><th scope="col">District</th><th scope="col">Shown before</th><th scope="col">Now</th></tr></thead>
          <tbody>{president.districts.map(({ seat, label, before, after }) => <tr key={seat}><th scope="row"><Link prefetch={false} href={`/priorities/${seat}`}>{label}</Link></th><td>{margin(before)}</td><td>{margin(after)}</td></tr>)}</tbody>
        </table></div>
      </details>
      <h3>“Nobody ran against” a holder who was not on the ballot</h3>
      <p>Shown {corrected.shown}. {fmtCount(unopposed.seats)} seat pages said that nobody ran against the holder in the last primary. The holder was not in that primary. Those pages now say who was.</p>
    </section>
  );
}
