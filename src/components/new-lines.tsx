import Link from "next/link";

import { fmtDate } from "@/components/presentational";
import { cameFrom, linesFor, NEW_LINES_PAGE, voteBefore } from "@/lib/new-lines";
import type { SeatFacts } from "@/lib/seat-facts";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

/** For a seat whose district was drawn again since its last election: who is in it now, and which figures below belong to the old one. */
export function NewLines({ seat }: { seat: SeatFacts }) {
  const lines = linesFor(seat);
  if (!lines) return null;
  const state = US_STATE_NAMES[seat.stateCode], year = seat.nextElection, vote = voteBefore(lines, seat);
  return (
    <section className="record-section" aria-labelledby="lines-title">
      <p className="eyebrow">DISTRICT LINES</p>
      <h2 id="lines-title">{lines.changed ? `This district changes in ${year}` : `This district stays the same in ${year}`}</h2>
      <p>{state}’s Legislature drew new districts on {fmtDate(lines.adopted)}. {lines.changed ? <>{cameFrom(lines)} {vote}</> : "This one kept its lines, or all but a few homes."}</p>
      {lines.changed && <p>The last elections and the Census figures below are for the old district. The presidential vote, the places and the precincts are for the new one.</p>}
      <p className="seat-note"><a href={lines.page}>The resolution</a> · <a href={lines.maps}>The state’s maps</a> · <Link prefetch={false} href={NEW_LINES_PAGE}>All of {state}’s districts, before and after</Link></p>
    </section>
  );
}
