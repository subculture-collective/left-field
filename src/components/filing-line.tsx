import { Fragment } from "react";

import { fmtDate } from "@/components/presentational";
import { FILING_CHECKED_ON, filingSource, type SeatFiling } from "@/rapid-acquisition/filing-deadlines";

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
