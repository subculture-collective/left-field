import Link from "next/link";

import type { SeatFacts } from "@/lib/seat-facts";
import { seatAhead } from "@/lib/seat-ahead";

/** One line above a seat's filing dates: a special election, a seat its holder is leaving, or a term limit further off. */
export function SeatAheadLine({ seat }: { seat: SeatFacts }) {
  const ahead = seatAhead(seat);
  if (!ahead) return null;
  return (
    <p className="outcome-line">
      <strong>{ahead.label}:</strong> {ahead.text}{ahead.source && <> <a href={ahead.source.url}>{ahead.source.label}</a>.</>} <span className="screen-links"><Link prefetch={false} href={ahead.page}>{ahead.kind === "special" ? "Dates and candidates" : ahead.kind === "open" ? "Every open seat" : "How the limits work"}</Link></span>
    </p>
  );
}
