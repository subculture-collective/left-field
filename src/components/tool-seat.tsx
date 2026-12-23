import Link from "next/link";

import { PrivateLink } from "@/components/private-page";
import { SeatSearch } from "@/components/seat-search";

/** The strip above a planning tool that says which seat its numbers come from, or asks for one. */
export interface ToolSeatFacts { readonly id: string; readonly label: string; readonly office: string; readonly holder: string; readonly party: "Democratic" | "Republican" | "Other"; readonly nextElection: number | null }

export function ToolSeat({ seat, missing, start, help, action, q }: { seat: ToolSeatFacts | null; missing: boolean; start: string; help: string; action: "/tools/campaign-math" | "/tools/polling"; q: string }) {
  if (seat) return (
    <p className="tool-seat">
      <Link href={`/priorities/${seat.id}`}><strong>{seat.label}</strong></Link>{" "}
      <span>{seat.office}, held by {seat.holder}{seat.party === "Other" ? "" : ` (${seat.party === "Democratic" ? "D" : "R"})`}{seat.nextElection ? `. Next elected in ${seat.nextElection}` : ""}.</span>{" "}
      <PrivateLink href={action}>Choose a different seat</PrivateLink>
    </p>
  );
  return (
    <>
      {missing && <p className="plan-warning">No seat has that address. Search for it instead.</p>}
      <SeatSearch action={action} q={q} label={start} help={help} link={(found, words) => <PrivateLink href={`${action}?seat=${encodeURIComponent(found.id)}`}>{words}</PrivateLink>} />
    </>
  );
}
