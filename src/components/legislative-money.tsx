import Link from "next/link";

import { fmtDollars } from "@/components/presentational";
import { accountsFor, COST_SOURCE, costNorms, type Account } from "@/lib/legislative-costs";
import { memberRuns } from "@/lib/race-cost";
import type { SeatFacts } from "@/lib/seat-facts";

const turned = (name: string): string => name.replace(/^([^,]+), (.*)$/, "$2 $1");
const PARTY: Readonly<Record<string, string>> = { Democratic: "Democrat", Republican: "Republican" };
export const hasAccounts = (seat: SeatFacts): boolean => accountsFor(seat.id).length > 0;

/** What each campaign for a legislative seat reported in 2026, in Massachusetts. */
export function LegislativeAccounts({ seat, most = 6 }: { seat: SeatFacts; most?: number }) {
  const rows = accountsFor(seat.id), source = COST_SOURCE, shown = rows.slice(0, most);
  const money = (value: number | null | undefined): string => value === null || value === undefined ? "Not given" : value > 0 ? fmtDollars(value) : value < 0 ? "Overdrawn" : "Nothing";
  const party = (one: Account): string | null => one.party ? PARTY[one.party] ?? one.party : null;
  return (
    <>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="What each campaign reported">
        <table className="area-table primary-money">
          <thead><tr><th scope="col">Campaign, 2026</th><th scope="col">Raised</th><th scope="col">Spent</th><th scope="col">Left on Nov 30</th></tr></thead>
          <tbody>{shown.map((one) => <tr key={one.name}><th scope="row">{turned(one.name)}{party(one) && <small>{party(one)}</small>}</th><td>{money(one.raised)}</td><td>{money(one.spent)}</td><td>{money(one.left)}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="seat-note">Totals each campaign reported {source.period}, for the primary and the general together. <a href={source.url}>{source.name}</a>.{rows.length > shown.length && ` ${rows.length - shown.length} smaller campaigns are left out.`}</p>
    </>
  );
}

/** One sentence on what a primary for this kind of seat has cost where the totals are known. */
export function LegislativeCostLine({ seat }: { seat: SeatFacts }) {
  const held = memberRuns(seat), norm = costNorms().find((one) => one.chamber === seat.chamber && one.held === held); if (!norm) return null;
  return <p>In Massachusetts since 2020, the middle winner of a contested primary for a {seat.chamber === "state_house" ? "state house" : "state senate"} seat {held ? "with a member running" : "with no Democratic member running"} spent {fmtDollars(norm.winner)}. Half spent between {fmtDollars(norm.low)} and {fmtDollars(norm.high)}. <Link prefetch={false} href="/legislative-costs">What legislative primaries cost there</Link></p>;
}
