import Link from "next/link";

import { fmtDate } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { costFor, seatCase, verdictOf, type Reason, type ShortlistSeat } from "@/lib/area-shortlist";
import { filingEntryFor } from "@/lib/filing-calendar";
import { planSeat } from "@/lib/planning-norms";
import { votesToWin, votesToWinWords } from "@/lib/seat-brief";
import type { SeatFacts } from "@/lib/seat-facts";
import { specialFor } from "@/lib/special-elections";

const Because = ({ reason, strong }: { reason: Reason; strong?: boolean }) => <li>{strong ? <strong>{reason.text}</strong> : reason.text} <Link prefetch={false} className="short-from" href={reason.href}>{reason.page}</Link></li>;

function Filing({ seat }: { seat: SeatFacts }) {
  const entry = specialFor(seat.id) ? null : filingEntryFor(seat);
  if (!entry) return null;
  return <li>{entry.deadline.date ? <>Candidates file by {fmtDate(entry.deadline.date)}{entry.primary.date && <> for the {fmtDate(entry.primary.date)} primary</>}.</> : <>The {entry.year} filing day is not set.</>} <Link prefetch={false} className="short-from" href={`/calendar#${entry.id}`}>Filing calendar</Link></li>;
}

/** Whether the holder’s going is among the reasons already given. */
export const comesOpen = ({ openings }: ShortlistSeat): boolean => openings.some(({ page }) => page === "Open seats" || page === "Special elections");
/** What speaks for a seat and against it, by the rules on the shortlist, with the page each fact comes from. */
export function CaseSides({ row, takes = true }: { row: ShortlistSeat; /** Also what winning asks for; a brief has whole sections on that. */ takes?: boolean }) {
  const { seat, next, openings, helps, against, group } = row, planned = planSeat(seat), races = votesToWin(seat, planned), votes = votesToWinWords(seat, races, planned.shared), open = comesOpen(row), federal = seat.chamber === "house" || seat.chamber === "senate", primary = races[0]?.race === "primary" ? races[0].rows[0]?.votesToWin ?? null : null, cost = takes ? costFor(seat, open, primary) : null;
  const reasons = group === "general" || openings.length === 0 ? [row.why, ...openings] : openings, but = against.filter(({ text }) => text !== row.why.text);
  return (
    <div className={`short-sides${takes ? "" : " short-two"}`}>
      <div><h4>For</h4><ul>{reasons.map((reason) => <Because key={reason.text} reason={reason} strong />)}{helps.map((reason) => <Because key={reason.text} reason={reason} />)}</ul></div>
      <div><h4>Against</h4>{but.length > 0 ? <ul>{but.map((reason) => <Because key={reason.text} reason={reason} />)}</ul> : <p>Nothing in the rules. {open ? "They cannot say who else will run for it." : next.isNew ? <>Nobody knows yet how {next.name ?? "the new member"} votes, so ask people who follow it.</> : federal ? null : <>The record does not say how {next.name} votes in the legislature, so ask people who follow it.</>}</p>}</div>
      {takes && <div><h4>What it takes</h4><ul>{votes ? <li>{votes} <PrivateLink className="short-from" href={`/tools/campaign-math?seat=${encodeURIComponent(seat.id)}`}>Count the votes</PrivateLink></li> : <li>No vote count is kept here to work from.</li>}{cost && <Because reason={cost} />}<Filing seat={seat} /></ul></div>}
    </div>
  );
}

const RULES = "/shortlist#rules";
/** Groups whose one reason is the whole answer: there is no case for a challenge to weigh. */
export const settled = (group: ShortlistSeat["group"]): boolean => group === "leave" || group === "unknown" || group === "defend";
/** Whether the seat is worth a look, first thing on its page: the answer, the reasons for it and the strongest one against. */
export function SeatVerdict({ seat }: { seat: SeatFacts }) {
  const row = seatCase(seat), { group, why, openings, helps, against } = row, set = settled(group), reasons = group === "look" ? openings.slice(0, 3) : set ? [why] : [why, ...helps.slice(0, 2)], but = set ? [] : against.filter(({ text }) => text !== why.text).slice(0, 2);
  return (
    <section className="seat-verdict" aria-labelledby="verdict-title">
      <h2 id="verdict-title">{verdictOf(row)}</h2>
      <div>
        <p>{reasons.map(({ text }) => text).join(" ")}</p>
        {but.length > 0 && <p><b>Against it:</b> {but.map(({ text }) => text).join(" ")}</p>}
        <p className="seat-note">The same rules sort every seat from its public record. They do not know who would run. <Link prefetch={false} href={RULES}>How the sorting works</Link></p>
      </div>
    </section>
  );
}

/** The same in a brief, with every reason on both sides. */
export function BriefCase({ row }: { row: ShortlistSeat }) {
  const short = settled(row.group);
  return (
    <div className="brief-case">
      <h3>What the rules say: {verdictOf(row).replace(/^./, (letter) => letter.toLowerCase())}</h3>
      {short ? <p>{row.why.text}</p> : <CaseSides row={row} takes={false} />}
      <p className="seat-note">The same rules sort every seat in the country from its public record. They are a place to start, and they do not know who would run. <Link prefetch={false} href={RULES}>How the sorting works</Link></p>
    </div>
  );
}
