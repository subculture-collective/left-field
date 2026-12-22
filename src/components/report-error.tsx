export const CONTACT_EMAIL = "info@subcult.tv";

/** A mail link whose subject names the seat the report is about. */
export function ReportByEmail({ seat }: { seat?: string }) {
  const subject = seat ? `Left Field correction: ${seat}` : "Left Field correction";
  return <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`}>{CONTACT_EMAIL}</a>;
}

/** The end of a seat record: the form when this deployment takes reports, the address when it does not. */
export function CorrectionCallout({ open, releaseId, seatId, seatName }: { open: boolean; releaseId: string; seatId: string; seatName: string }) {
  return <section className="record-section correction-callout" aria-labelledby="correction-heading">
    <p className="eyebrow">RECORD REVIEW</p>
    <h2 id="correction-heading">See something to correct?</h2>
    {open ? <>
      <p>Submit a correction for this release. The cited release remains immutable; reviewed changes may appear only in a later release.</p>
      <a className="button" href={`/corrections?release=${encodeURIComponent(releaseId)}&seat=${encodeURIComponent(seatId)}`}>Submit a correction</a>
    </> : <p>The correction form is off. Write to <ReportByEmail seat={`${seatName} (${seatId})`} /> and say what is wrong and where you saw the right figure.</p>}
  </section>;
}
