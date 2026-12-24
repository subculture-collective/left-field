import Link from "next/link";
import { Fragment } from "react";

import { fmtDate } from "@/components/presentational";
import { DECLARED_READ, DECLARED_YEAR, declaredFor, declaredSeats, STEP_WORDS, type Declared, type SeatDeclared } from "@/lib/declared-candidates";
import type { SeatFacts } from "@/lib/seat-facts";

const AGAIN: Readonly<Record<Declared["step"], string>> = { running: "is running again", registered: "has registered a committee for the next election", expected: "is expected to run again", considering: "is considering another run" };

/** One person, what they do, how far they have gone, and the report that says so. */
export function DeclaredPerson({ row, party = true }: { row: Declared; party?: boolean }) {
  const { name, who, step, source } = row, said = [party && row.party !== "Undecided" ? row.party : "", who].filter(Boolean).join(", ");
  return <><b>{name}</b>{said && ` (${said})`}: {STEP_WORDS[step]}, <a href={source.url}>{source.publisher}<span className="sr-only"> on {name}</span></a>{source.date && `, ${fmtDate(source.date)}`}</>;
}

/** Who has said they are running for a state seat in 2027. Nothing for a seat whose candidates nobody has listed. */
export function DeclaredLine({ seat, declared = declaredFor(seat) }: { seat: SeatFacts; declared?: SeatDeclared | null }) {
  if (!declared) return null;
  const { page, others, holder } = declared;
  return (
    <p className="outcome-line">
      <strong>Running in {DECLARED_YEAR}:</strong>{" "}
      {others.length > 0 ? others.map((row, at) => <Fragment key={`${row.name} ${row.party}`}>{at > 0 && "; "}<DeclaredPerson row={row} /></Fragment>) : "nobody else has said they are running"}
      {page && <>{others.length > 0 ? ". From" : ", going by"} <a href={page.url}>Wikipedia’s list</a> of {fmtDate(page.at)}</>}.
      {holder && ` ${seat.holder} ${AGAIN[holder.step]}.`}
      {" "}The state’s own list comes after filing closes.
    </p>
  );
}

/** The seats somebody besides the holder is after, with a link to the report on each person. Nothing where there are none. */
export function DeclaredList({ seats }: { seats: readonly SeatFacts[] }) {
  const rows = declaredSeats(seats), pages = [...new Map(rows.flatMap(({ page }) => page ? [[page.url, page] as const] : [])).values()];
  if (rows.length === 0) return null;
  return (
    <>
      <ul className="state-registered declared-list">{rows.map(({ seat, others }) => <li key={seat.id}><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.label}</Link><ul>{others.map((row) => <li key={row.name}><DeclaredPerson row={row} /></li>)}</ul></li>)}</ul>
      <p className="seat-note">What people have said or filed so far, not a list of candidates: the state prints that after filing closes, and a seat without a name here may still have one. {pages.length > 0 && <>Most of it is from Wikipedia’s {pages.length === 1 ? "page" : "pages"} on {pages.map((page, at) => <Fragment key={page.url}>{at > 0 && (at === pages.length - 1 ? " and " : ", ")}<a href={page.url}>{page.title.replace(/^\d+ /, "the ")}</a></Fragment>)}, read on {fmtDate(DECLARED_READ)}.</>}</p>
    </>
  );
}
