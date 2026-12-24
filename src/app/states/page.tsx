import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { daysUntil, filingCalendar } from "@/lib/filing-calendar";
import { pageMetadata } from "@/lib/seo";
import { officesOf, STATE_CODES } from "@/lib/state-overview";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/states", "States", "One page for each state: its seats, how contested their primaries are, when to file, what voters decided on the issues and where the records are.");

export default function States() {
  const now = new Date(), calendar = filingCalendar();
  const rows = STATE_CODES.map((code) => {
    const offices = officesOf(code), legislature = offices.filter(({ chamber }) => chamber === "state_house" || chamber === "state_senate"), sum = (pick: "democratic" | "republican" | "opposed" | "under60" | "primaries", from = offices) => from.reduce((total, office) => total + (office[pick] ?? 0), 0);
    return { code, name: US_STATE_NAMES[code]!, democrats: sum("democratic", legislature), republicans: sum("republican", legislature), primaries: sum("primaries"), opposed: sum("opposed"), under60: offices.some((office) => office.primaries > 0 && office.under60 !== null) ? sum("under60") : null, next: calendar.find((entry) => entry.stateCode === code && entry.deadline.date !== null && daysUntil(entry.deadline.date, now) >= 0) ?? null };
  });
  return (
    <Shell>
      <main id="content" className="page states-page">
        <header className="tool-hero">
          <p className="eyebrow">50 STATES AND DC</p>
          <h1>State by state</h1>
          <p className="lede">One page for each state: its seats, how contested their primaries are, when to file, what its voters decided on the issues, and where the public records are.</p>
        </header>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="States">
          <table className="area-table states-table">
            <thead><tr><th scope="col">State</th><th scope="col">Democrats in the legislature</th><th scope="col">Republicans in the legislature</th><th scope="col">Democrats who had a primary opponent</th><th scope="col">Won one with under 60%</th><th scope="col">Next filing deadline</th></tr></thead>
            <tbody>{rows.map((row) => (
              <tr key={row.code}>
                <th scope="row"><Link prefetch={false} href={`/states/${row.code}`}>{row.name}</Link></th>
                <td>{fmtCount(row.democrats)}</td><td>{fmtCount(row.republicans)}</td>
                <td>{row.primaries === 0 ? "—" : <>{fmtCount(row.opposed)}<small>of {fmtCount(row.primaries)}</small></>}</td><td>{row.under60 === null ? "—" : fmtCount(row.under60)}</td>
                <td>{row.next ? <>{fmtDate(row.next.deadline.date!)}<small>{row.next.offices}, {row.next.year}</small></> : "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="seat-note">The primary counts cover Democrats who hold any seat here, from the legislature to Congress. A dash means Left Field has no primary results for them, every party shares one primary ballot, or no date is set. Nebraska’s legislators are elected without party labels.</p>
      </main>
    </Shell>
  );
}
