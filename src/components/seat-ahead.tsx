import Link from "next/link";

import { fmtDate } from "@/components/presentational";
import { dsaFor, dsaSource, dsaWords } from "@/lib/dsa-officeholders";
import { houseDemocratFor, mayOpenWords } from "@/lib/house-departures";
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

/** For a House Democrat who will be 80 or over in 2028: how often members that age have left. Nothing here is about the member's own plans. */
export function MayOpenLine({ seat }: { seat: SeatFacts }) {
  const one = houseDemocratFor(seat.id), words = one && mayOpenWords(one);
  return words ? <p className="outcome-line"><strong>May open:</strong> {words} <span className="screen-links"><Link prefetch={false} href="/may-open">Who leaves, and when they say so</Link></span></p> : null;
}

/** Whether the person who will hold the seat is on the list of DSA's members and endorsees. A seat that is not on it gets no line, because the list misses people. */
export function DsaLine({ seat }: { seat: SeatFacts }) {
  const dsa = dsaFor(seat.id);
  if (!dsa) return null;
  const { label, url, date, list } = dsaSource(dsa);
  return <p className="outcome-line"><strong>Democratic Socialists of America:</strong> {dsaWords(dsa, nextHolder(seat).isNew)} From <a href={url}>{label}</a>, {list ? "read on " : ""}{fmtDate(date)}. <span className="screen-links"><Link prefetch={false} href="/find?party=S">{list ? "Every seat on it" : "Every seat like this"}</Link></span></p>;
}
