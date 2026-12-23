import { Fragment } from "react";

import { fmtDate } from "@/components/presentational";
import { filingEntryFor, FILING_CALENDAR_CHECKED_ON, type FilingDay } from "@/lib/filing-calendar";
import type { PriorityChamber } from "@/lib/house-priority-index";
import { FILING_CHECKED_ON, filingFor, filingSource, type SeatFiling } from "@/rapid-acquisition/filing-deadlines";

/** One paragraph on a brief: when a candidate must file for the seat's next election, what they must hand in, and the official source. */
export function FilingLine({ filing }: { filing: SeatFiling | null }) {
  if (!filing) return null;
  const { deadline, primary, toFile, note, electionYear } = filing;
  const missing = (checkedOn: string) => `not published for ${electionYear} when checked ${fmtDate(checkedOn)}.`;
  const primaryDate = primary.status === "published" ? fmtDate(primary.date) : null;
  const sentences = [
    deadline.status === "published"
      ? `${fmtDate(deadline.date)}${deadline.time ? `, ${deadline.time},` : ""}${primaryDate ? ` for the ${primaryDate} primary` : ""}.`
      : `${missing(deadline.checkedOn)}${primaryDate ? ` Primary: ${primaryDate}.` : ""}`,
    primary.status === "not_published" ? `Primary: ${missing(primary.checkedOn)}` : "",
    deadline.text, primary.text,
    `Fees and signatures: ${toFile.status === "published" ? "" : `${missing(toFile.checkedOn)} `}${toFile.text}`,
    note?.text ?? "",
  ].filter(Boolean);
  const sourceIds = [...new Set([deadline, primary, toFile, ...(note ? [note] : [])].flatMap((fact) => fact.evidence.map((entry) => entry.sourceId)))];
  return (
    <p className="outcome-line">
      <strong>Filing deadline:</strong> {sentences.join(" ")} {sourceIds.length === 1 ? "Source" : "Sources"}:{" "}
      {sourceIds.map((id, index) => {
        const source = filingSource(id);
        return <Fragment key={id}>{index > 0 ? "; " : ""}<a href={source.url}>{source.publisher}, {source.title}</a></Fragment>;
      })}
      . Checked {fmtDate(FILING_CHECKED_ON)}.
    </p>
  );
}

const said = (day: FilingDay): string => day.date ? `${fmtDate(day.date)}${day.time ? `, ${day.time}` : ""}` : "";
const ended = (sentence: string): string => sentence.endsWith(".") ? sentence : `${sentence}.`;
/** The seat's filing deadline: the retained state guide where there is one, or the calendar's date for its next election. */
export function SeatFilingLine({ seat }: { seat: Readonly<{ stateCode: string; chamber: PriorityChamber; nextElection: number | null }> }) {
  const guide = seat.nextElection === null ? null : filingFor(seat.stateCode, seat.chamber, seat.nextElection);
  if (guide) return <FilingLine filing={guide} />;
  const entry = filingEntryFor(seat);
  if (!entry) return null;
  const { deadline, primary, runoff } = entry;
  return (
    <p className="outcome-line">
      <strong>Filing deadline:</strong> {deadline.date ? `${ended(`${said(deadline)}${primary.date ? `, for the ${fmtDate(primary.date)} primary` : ""}`)} ` : `not set for ${entry.year}.${primary.date ? ` Primary: ${fmtDate(primary.date)}.` : ""} `}{deadline.text}{!primary.date && primary.text ? ` ${primary.text}` : ""}{runoff?.date ? ` Runoff, if needed: ${fmtDate(runoff.date)}.` : ""}
      {deadline.basis === "law" ? " Worked out from the state’s election law; the state has not published the date yet." : ""} Checked {fmtDate(FILING_CALENDAR_CHECKED_ON)}. <span className="screen-links"><a href={`/calendar#${entry.id}`}>Sources and notes</a>; <a href={`/calendar/filing-deadlines.ics?state=${entry.stateCode}`}>add {entry.stateCode} dates to your calendar</a>.</span>
    </p>
  );
}
