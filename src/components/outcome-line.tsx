import Link from "next/link";

import { fmtDate } from "@/components/presentational";
import { leftCongress } from "@/lib/congress-record";
import { candidacyLabel, contestStatusLabel, evidenceLabel, outcomeLabel } from "@/lib/outcome-ledger-view";
import type { SeatFacts } from "@/lib/seat-facts";
import { electedWords } from "@/lib/seat-words";
import { GENERAL_RESULTS_READ_ON } from "@/rapid-acquisition/general-results";
import type { SeatOutcomeRow } from "@/rapid-acquisition/seat-outcome-ledger";

/**
 * One line on a brief: the seat's 2026 stage and outcome with the evidence
 * it rests on, or the plain statement that nothing settling is retained yet.
 * Until the ledger's own source is out, `seat` gives November's winner from
 * the count the rest of the page uses.
 * The ledger row describes the pre-election holder; when the brief now
 * belongs to someone else, the line says whose outcome it is.
 */
export function outcomeNotes(row: SeatOutcomeRow): string[] {
  return [
    // "No filing observed" is a fact only where a filing source exists, which is the House.
    row.candidacy === "filed_for_other_office" || row.candidacy === "not_on_primary_ballot" ? `holder ${candidacyLabel(row.candidacy)}` : null,
    row.primary.status === "pending" || row.primary.status === "won" ? `primary ${contestStatusLabel(row.primary.status)}` : null,
    row.newSeatLabel !== undefined ? `now holds ${row.newSeatLabel}` : null,
    row.successorParty !== null && row.outcome === "unknown" ? `roster now names a ${row.successorParty} holder` : null,
  ].filter((note): note is string => note !== null);
}

export function OutcomeLine({ row, currentHolderId, seat }: { row: SeatOutcomeRow | undefined; currentHolderId?: string; seat?: SeatFacts }) {
  if (!row) return <p className="outcome-line">This seat is not in the 2026 outcome ledger.</p>;
  const whose = currentHolderId !== undefined && currentHolderId !== row.holderId ? ` For the pre-election holder ${row.holderName}:` : "";
  if (row.stage === "not_up_in_2026") return <p className="outcome-line"><strong>2026:</strong>{whose} {outcomeLabel(row.outcome)}; its next regular election is in {row.nextElectionYear ?? "a later year"}.</p>;
  // The ledger knows no more than that the roster has a new name; November's count says how it got there.
  const unsettled = row.outcome === "unknown" || row.outcome === "seat_changed_hands";
  const notes = outcomeNotes(row), general = seat?.general, elected = general?.year === 2026 && general.winner && (unsettled || !general.winner.holds) ? electedWords(seat!) : null;
  const won = elected && <> {elected}{general!.page && <> <a href={general!.page}>Wikipedia’s count</a>, read {fmtDate(GENERAL_RESULTS_READ_ON)}.</>}</>;
  if (won && unsettled) return <p className="outcome-line"><strong>2026:</strong>{won}{whose && general!.winner!.holds && ` ${row.holderName} held the seat before.`} <Link className="screen-links" href="/outcomes">How the index did</Link></p>;
  return (
    <p className="outcome-line">
      <strong>2026:</strong>{whose} {row.outcome === "unknown" ? "No November result recorded yet" : outcomeLabel(row.outcome)}
      {row.outcome !== "unknown" ? ` (${evidenceLabel(row.evidence)})` : ""}
      {notes.length > 0 ? ` · ${notes.join(" · ")}` : ""}
      {` · as of ${fmtDate(row.observedAt)}`}.{won} <Link className="screen-links" href="/outcomes">How the index did</Link>
    </p>
  );
}

/** Congress no longer lists the holder, so the seat is empty until the next member is seated. */
export function LeftCongress({ seat }: { seat: SeatFacts }) {
  const asOf = leftCongress(seat);
  return asOf ? <p className="outcome-line"><strong>Vacant:</strong> the list of members of Congress read on {fmtDate(asOf)} no longer includes {seat.holder}. This page keeps their record until the next member is sworn in.</p> : null;
}
