import { BallotLine } from "@/components/ballot-access";
import { SeatFilingLine } from "@/components/filing-line";
import { LeftCongress, OutcomeLine } from "@/components/outcome-line";
import { DeclaredLine } from "@/components/declared-line";
import { RegisteredLine } from "@/components/registered-line";
import { DsaLine, MayOpenLine, SeatAheadLine } from "@/components/seat-ahead";
import { outcomeFor } from "@/lib/outcome-ledger-view";
import { briefFindings } from "@/lib/seat-brief";
import { holderPersonId, type SeatFacts } from "@/lib/seat-facts";

/** The first thing on a seat's page: what its record says, then the dates and people ahead. */
export function SeatSummary({ seat, service }: { seat: SeatFacts; service?: string | null }) {
  const outcome = outcomeFor(seat.id), leaving = seat.general?.winner?.holds === false;
  return (
    <section className="brief-columns seat-summary">
      <article aria-labelledby="short-title">
        <h2 id="short-title">In short</h2>
        <ul>{[...briefFindings(seat), ...(service && !leaving ? [service] : [])].map((line) => <li key={line}>{line}</li>)}</ul>
      </article>
      <article aria-labelledby="ahead-title">
        <h2 id="ahead-title">What comes next</h2>
        <LeftCongress seat={seat} />
        <SeatAheadLine seat={seat} />
        <DsaLine seat={seat} />
        {outcome && <OutcomeLine row={outcome} currentHolderId={holderPersonId(seat.id) ?? undefined} seat={seat} />}
        <MayOpenLine seat={seat} />
        <SeatFilingLine seat={seat} />
        <BallotLine seat={seat} />
        <RegisteredLine seat={seat} />
        <DeclaredLine seat={seat} />
      </article>
    </section>
  );
}
