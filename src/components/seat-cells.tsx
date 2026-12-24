import type { ReactNode } from "react";

import { fmtCount, fmtDate } from "@/components/presentational";
import { openSeatFor } from "@/lib/open-seats";
import type { SeatContest, SeatFacts } from "@/lib/seat-facts";
import { generalWords, presidentWords } from "@/lib/seat-words";
import { specialFor } from "@/lib/special-elections";

/** Short table cells for one seat's elections. A gap prints a dash with its reason for readers who ask, never a zero. */
export function Gap({ reason, children = "—" }: { reason: string; children?: ReactNode }) {
  return <span className="fact-gap" title={reason}>{children}<span className="sr-only"> {reason}</span></span>;
}
const percent = (value: number): string => `${value.toFixed(1)}%`;
const votes = (contest: SeatContest): ReactNode => contest.totalVotes === null ? null : <small>{fmtCount(contest.totalVotes)} votes cast</small>;

export function PrimaryCell({ seat }: { seat: Pick<SeatFacts, "primary" | "primaryReason"> }) {
  const { primary } = seat;
  if (!primary) return <Gap reason={seat.primaryReason ?? "Left Field has no primary result here."} />;
  const where = `${primary.year}${primary.kind === "all_party_primary" ? ", all parties" : ""}`;
  if (!primary.contested) return <><span>Unopposed{primary.holderReason ? ", not the holder" : ""}</span><small>{where}</small>{votes(primary)}</>;
  if (primary.share === null) return <><Gap reason={primary.holderReason ?? "The holder's share is not on record."}>Holder not on the ballot</Gap><small>{where}</small>{votes(primary)}</>;
  return <><span>{primary.won === false ? "Lost with " : ""}<strong>{percent(primary.share)}</strong></span><small>{where}{primary.places > 1 ? `, ${primary.places} places` : ""}</small>{votes(primary)}</>;
}

export function GeneralCell({ seat }: { seat: Pick<SeatFacts, "general" | "generalReason"> }) {
  const { general } = seat;
  if (!general) return <Gap reason={seat.generalReason ?? "Left Field has no general election result here."} />;
  return <><span>{generalWords(general)}</span><small>{general.year}{general.won === false ? ", holder lost" : ""}</small>{votes(general)}</>;
}

export function PresidentCell({ seat }: { seat: Pick<SeatFacts, "president" | "presidentReason"> }) {
  if (!seat.president) return <Gap reason={seat.presidentReason ?? "Left Field has no figure for this seat."} />;
  return <><span>{presidentWords(seat.president)}</span>{seat.president.quality === "estimate" && <small>Estimate</small>}</>;
}

/** The seat's next regular election, and what is already known about its ballot. */
export function NextCell({ seat }: { seat: Pick<SeatFacts, "id" | "nextElection"> }) {
  const race = specialFor(seat.id), open = openSeatFor(seat.id);
  return <>{seat.nextElection ?? <Gap reason="The seat’s next election is not recorded." />}{race ? <small>Special {race.date ? fmtDate(race.date) : "election due"}</small> : open && <small>No incumbent</small>}</>;
}
