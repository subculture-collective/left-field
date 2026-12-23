import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { billCounts, leavingCongress, recordForSeat, SAFE_MARGIN, signedOn, signedShare, wageGaps } from "@/lib/congress-record";
import { seatFacts, type SeatFacts } from "@/lib/seat-facts";
import { seatQuerySearch, type SeatQuery } from "@/lib/seat-finder";
import { pageMetadata } from "@/lib/seo";
import { MEMBER_RECORD_ISSUES, MEMBER_RECORDS_AS_OF } from "@/rapid-acquisition/member-records";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/congress", "Who signed and who did not", `${MEMBER_RECORD_ISSUES.length} bills on health care, wages, housing, unions and climate, and which members of Congress put their names on them.`);

const SHOWN = 25;
const find = (query: Partial<SeatQuery>): string => `/find${seatQuerySearch(query)}`;
const Member = ({ seat }: { seat: SeatFacts }) => <th scope="row"><Link prefetch={false} href={`/priorities/${encodeURIComponent(seat.id)}`}>{seat.holder}</Link><small>{seat.label} <span className={`party-letter holder-${seat.party[0]}`}>{seat.party[0]}</span></small></th>;

export default function CongressPage() {
  const seats = seatFacts(), bills = billCounts(seats), gaps = wageGaps(seats);
  const safe = seats.filter((seat) => (seat.chamber === "house" || seat.chamber === "senate") && seat.party === "Democratic" && (seat.president?.margin ?? 0) >= SAFE_MARGIN && signedShare(seat) !== null);
  const staying = safe.filter((seat) => !leavingCongress(seat)).sort((left, right) => signedShare(left)! - signedShare(right)! || right.president!.margin - left.president!.margin), gone = safe.length - staying.length;
  return (
    <Shell>
      <main id="content" className="page finder-page congress-page">
        <header className="tool-hero">
          <p className="eyebrow">{MEMBER_RECORD_ISSUES.length} BILLS · READ {fmtDate(MEMBER_RECORDS_AS_OF).toUpperCase()}</p>
          <h1>Who signed and who did not</h1>
          <p className="lede">A member of Congress can put their name on a bill any day they like. It costs nothing, and it says what they are willing to be asked about at home. These are the bills Left Field follows, and the names missing from them.</p>
        </header>

        <section className="record-section" aria-labelledby="congress-safe">
          <h2 id="congress-safe">Safe seats, few signatures</h2>
          <p>Democrats in seats Harris carried by {SAFE_MARGIN} points or more, starting with those who signed the fewest. A general election is not what stops them. {gone > 0 && `${fmtCount(gone)} who did not run for the seat again or lost a primary in 2026 are left out. Anyone who lost in November stays here until the new members are sworn in.`}</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Democrats in safe seats who signed the fewest bills">
            <table className="browse-table finder-table congress-table">
              <thead><tr><th scope="col">Member</th><th scope="col">Bills signed</th><th scope="col">Medicare for All</th><th scope="col">President, 2024</th><th scope="col">Last primary</th><th scope="col">Next election</th></tr></thead>
              <tbody>
                {staying.slice(0, SHOWN).map((seat) => {
                  const { record, signed, open } = recordForSeat(seat)!;
                  return (
                    <tr key={seat.id}>
                      <Member seat={seat} />
                      <td><strong>{signed} of {open}</strong><span className="signed-bar" aria-hidden="true"><i style={{ width: `${(signed / open) * 100}%` }} /></span></td>
                      <td>{signedOn(record, "medicare-for-all") === "yes" ? "Signed" : "Not signed"}</td>
                      <td><PresidentCell seat={seat} /></td><td><PrimaryCell seat={seat} /></td><td>{seat.nextElection ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p><Link prefetch={false} href={find({ party: "D", president: "harris30", chamber: "house", sort: "signed" })}>All of them in the finder</Link>, where you can add a state, a primary result or who lives there.</p>
          <p className="seat-note">Party leaders often stay off bills as a practice, so for them a short list says less. A member sworn in during 2023 or later had fewer bills to sign, and the second number counts only those.</p>
        </section>

        <section className="record-section" aria-labelledby="congress-bills">
          <h2 id="congress-bills">Bill by bill</h2>
          <p>Each number opens the list of seats behind it.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Bills and how many members signed">
            <table className="area-table bills-table">
              <thead><tr><th scope="col">Bill</th><th scope="col">Democrats who signed</th><th scope="col">Who did not</th><th scope="col">Of those, in safe seats</th><th scope="col">Republicans who signed</th></tr></thead>
              <tbody>
                {bills.map(({ issue, democrats, republicans, safeUnsigned }) => {
                  const list = (count: number, query: Partial<SeatQuery>, what: string) => count === 0 ? "0" : <Link prefetch={false} href={find({ bill: issue.id, ...query })} aria-label={`${fmtCount(count)} ${what}, ${issue.name}`}>{fmtCount(count)}</Link>;
                  return (
                    <tr key={issue.id}>
                      <th scope="row">{issue.name}<small>{issue.summary}</small></th>
                      <td><strong>{list(democrats.signed, { party: "D", signed: "yes" }, "Democrats signed")}</strong> of {fmtCount(democrats.signed + democrats.unsigned)}</td>
                      <td>{list(democrats.unsigned, { party: "D", signed: "no", sort: "harris" }, "Democrats did not sign")}</td>
                      <td>{list(safeUnsigned, { party: "D", signed: "no", president: "harris30", sort: "primary_share" }, "Democrats in safe seats did not sign")}</td>
                      <td>{list(republicans.signed, { party: "R", signed: "yes" }, "Republicans signed")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {gaps.length > 0 && (
          <section className="record-section" aria-labelledby="congress-wage">
            <h2 id="congress-wage">Their voters backed a higher wage</h2>
            <p>More than half of the voters here took the higher side on a state minimum-wage question. The member has not signed the Raise the Wage Act. A senator is matched with the whole state’s vote.</p>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Members who have not signed the Raise the Wage Act where voters backed a higher wage">
              <table className="browse-table finder-table congress-table">
                <thead><tr><th scope="col">Member</th><th scope="col">Voters here</th><th scope="col">President, 2024</th><th scope="col">Next election</th></tr></thead>
                <tbody>{gaps.map(({ seat, answer }) => <tr key={seat.id}><Member seat={seat} /><td><strong>{answer.share.toFixed(1)}%</strong> {answer.question.stand}<small>{answer.question.name}, {answer.question.year}</small></td><td><PresidentCell seat={seat} /></td><td>{seat.nextElection ?? "—"}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        <section className="finder-reading" aria-labelledby="congress-reading">
          <h2 id="congress-reading">How to read this</h2>
          <ul>
            <li>A member who has not signed a bill has not voted against it. Call the office and ask before you say what they think, and keep the answer.</li>
            <li>The bills are Left Field’s choice. Each one stands for its versions in both chambers in the 118th and 119th Congresses, from January 2023 on, and signing any version counts.</li>
            <li>These bills end with the 119th Congress on January 3, 2027. Sponsors have to file them again and ask for the names again, so the first months of 2027 are when to ask.</li>
            <li>Each member’s page lists their bills with the date they signed.</li>
          </ul>
          <p>See also <Link prefetch={false} href="/votes">how each member voted</Link> and <Link prefetch={false} href="/member-money">who pays for each member</Link>.</p>
          <p>Source: <a href="https://www.govinfo.gov/bulkdata/BILLSTATUS">bill status files from the Government Publishing Office</a>, read {fmtDate(MEMBER_RECORDS_AS_OF)}.</p>
        </section>
      </main>
    </Shell>
  );
}
