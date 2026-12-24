import Link from "next/link";

import { fmtDate } from "@/components/presentational";
import { DSA_LIST, dsaFor, dsaWords } from "@/lib/dsa-officeholders";
import { nextHolder } from "@/lib/next-holder";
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

/** Whether the person who will hold the seat is on the list of DSA's members and endorsees. A seat that is not on it gets no line, because the list misses people. */
export function DsaLine({ seat }: { seat: SeatFacts }) {
  const dsa = dsaFor(seat.id);
  if (!dsa) return null;
  return <p className="outcome-line"><strong>Democratic Socialists of America:</strong> {dsaWords(dsa, nextHolder(seat).isNew)} From <a href={DSA_LIST.url}>Wikipedia’s list</a>, read on {fmtDate(DSA_LIST.readOn)}. <span className="screen-links"><Link prefetch={false} href="/find?party=S">Every seat on it</Link></span></p>;
}
