import { Fragment } from "react";

import { fmtCount, fmtDate } from "@/components/presentational";
import type { Checked, ClosePrimary } from "@/lib/close-primaries";
import { listed } from "@/lib/seat-words";

const host = (url: string): string => new URL(url).hostname.replace(/^www\./, "");
/** "First won it in 2018", "Appointed in January 2026", "New: Mary Jo Daley retired". */
export function cameIn({ member, since, how, note, before }: Checked): string {
  if (!member) return before ? `New to the seat. ${before.name} ${before.what}.` : "New to the seat.";
  const when = since ? since.length === 4 ? since : fmtDate(since) : null;
  return note ?? (when ? `Member since ${when}${how === "appointment" ? ", by appointment" : how === "special election" ? ", after a special election" : ""}.` : "Already the member.");
}
export const votesApart = ({ lead, runoff }: ClosePrimary): string => `${fmtCount(lead)} ${lead === 1 ? "vote" : "votes"}${runoff ? ", in the runoff" : ""}`;

/** What reading about the race added to the count: what it was about, who backed the runner-up, what came after. */
export function RaceNotes({ one }: { one: ClosePrimary }) {
  const { checked, next, runoff } = one;
  if (!checked) return null;
  const { about, backers, others, later } = checked;
  return (
    <>
      {about && <p>{about.text} <a href={about.url}>{host(about.url)}</a></p>}
      {backers.length > 0 && <p>{listed(backers.map(({ name, unit }) => unit && unit !== name ? `${name} (${unit})` : name))} {backers.every(({ kind }) => kind === "listed") ? "listed" : "backed"} {(runoff?.next ?? next).name}. {backers.map(({ url, name }, index) => <Fragment key={url + name}>{index > 0 && ", "}<a href={url}>{host(url)}</a></Fragment>)}</p>}
      {others && others.length > 0 && <p>Also behind {(runoff?.next ?? next).name}: {others.map(({ name, url }, index) => <Fragment key={url + name}>{index > 0 && ", "}<a href={url}>{name}</a></Fragment>)}.</p>}
      {later && <p>Since then: {later.text} <a href={later.url}>{host(later.url)}</a></p>}
    </>
  );
}
