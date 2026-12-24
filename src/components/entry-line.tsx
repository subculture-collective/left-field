import { Fragment } from "react";

import { contestWords, entryFor } from "@/lib/mid-term-entries";
import type { SeatFacts } from "@/lib/seat-facts";

/** How a member who took the seat between regular elections won it. Nothing for everybody else. */
export function EntryLine({ seat }: { seat: SeatFacts }) {
  const entry = entryFor(seat);
  if (!entry) return null;
  return (
    <p className="outcome-line">
      <strong>How {entry.holder} got here:</strong>{" "}
      {entry.contests.map((contest, at) => <Fragment key={contest.date}>{at === 0 ? "" : ", then "}{contestWords(contest)} (<a href={contest.source.url}>{contest.source.publisher}<span className="sr-only"> on the count of {contest.date}</span></a>)</Fragment>)}.
      {entry.contests.map(({ note }) => note && ` ${note}`)}
      {entry.contests[0]!.kind === "firehouse" && " A firehouse primary is run by the party at a few places on one day, so few people vote in it."}
    </p>
  );
}
