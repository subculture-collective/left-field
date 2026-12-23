import type { ReactNode } from "react";

import { fmtCount } from "@/components/presentational";
import { formatPartisanMargin } from "@/lib/house-priority-index";
import type { SeatContest, SeatFacts, SeatGeneral, SeatPresident } from "@/lib/seat-facts";

/** Short table cells for one seat's elections. A gap prints a dash with its reason for readers who ask, never a zero. */
export function Gap({ reason, children = "—" }: { reason: string; children?: ReactNode }) {
  return <span className="fact-gap" title={reason}>{children}<span className="sr-only"> {reason}</span></span>;
}
const percent = (value: number): string => `${value.toFixed(1)}%`;
const votes = (contest: SeatContest): ReactNode => contest.totalVotes === null ? null : <small>{fmtCount(contest.totalVotes)} votes cast</small>;

export function PrimaryCell({ seat }: { seat: Pick<SeatFacts, "primary" | "primaryReason"> }) {
  const { primary } = seat;
  if (!primary) return <Gap reason={seat.primaryReason ?? "No primary is retained."} />;
  const where = `${primary.year}${primary.kind === "all_party_primary" ? ", all parties" : ""}`;
  if (!primary.contested) return <><span>Unopposed</span><small>{where}</small>{votes(primary)}</>;
  if (primary.share === null) return <><Gap reason={primary.holderReason ?? "The holder's share is not retained."}>Holder not on the ballot</Gap><small>{where}</small>{votes(primary)}</>;
  return <><span>{primary.won === false ? "Lost with " : ""}<strong>{percent(primary.share)}</strong></span><small>{where}{primary.places > 1 ? `, ${primary.places} places` : ""}</small>{votes(primary)}</>;
}

/** What the general says about the parties, for a list; the seat's own page gives the holder's votes. */
export function generalWords(general: SeatGeneral): string {
  if (!general.contested) return general.democrats === 0 && general.republicans === 1 ? "Republican unopposed" : general.republicans === 0 && general.democrats === 1 ? "Democrat unopposed" : "Uncontested";
  if (general.democrats === 0 && general.republicans === 0) return "No Democrat or Republican";
  if (general.democrats === 0) return "No Democrat ran";
  if (general.republicans === 0) return "No Republican ran";
  return general.democraticMargin === null ? "No party margin" : formatPartisanMargin(general.democraticMargin);
}
export function GeneralCell({ seat }: { seat: Pick<SeatFacts, "general" | "generalReason"> }) {
  const { general } = seat;
  if (!general) return <Gap reason={seat.generalReason ?? "No general election is retained."} />;
  return <><span>{generalWords(general)}</span><small>{general.year}{general.won === false ? ", holder lost" : ""}</small>{votes(general)}</>;
}

export const presidentWords = (president: SeatPresident): string => president.margin === 0 ? "Tied" : `${president.margin > 0 ? "Harris" : "Trump"} +${Math.abs(president.margin).toFixed(1)}`;
export function PresidentCell({ seat }: { seat: Pick<SeatFacts, "president" | "presidentReason"> }) {
  if (!seat.president) return <Gap reason={seat.presidentReason ?? "No figure is retained."} />;
  return <><span>{presidentWords(seat.president)}</span>{seat.president.quality === "estimate" && <small>Estimate</small>}</>;
}
