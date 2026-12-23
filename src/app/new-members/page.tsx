import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDollars, Shell } from "@/components/presentational";
import { fateWords, findNewMembers, NEW_KINDS, NEW_OFFICES, NEW_SORTS, NEW_STATES, newMembers, newQuerySearch, oldLines, parseNewQuery, primaryWords, safeNewcomers, type NewKind, type NewMember } from "@/lib/new-members";
import { paginate } from "@/lib/priority-index-view";
import { listed, partyNoun, presidentWords } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/new-members", "Who is new after November 2026", "Everyone who won a seat in Congress or a governorship in November 2026 that somebody else held: whom they replaced, how they won their primary, who spent on it and who backed them.");

const seatHref = ({ seat }: NewMember): string => `/priorities/${encodeURIComponent(seat.id)}`;
const count = (backers: number, one: string, many: string): string => `${backers} ${backers === 1 ? one : many}`;
/** "9 groups on the left, 2 unions". */
function backedBy({ left, unions, proIsrael, outside }: NewMember): string {
  if (!outside) return "Not counted";
  const parts = [left.length > 0 && count(left.length, "group on the left", "groups on the left"), unions.length > 0 && count(unions.length, "union", "unions"), proIsrael.length > 0 && listed(proIsrael.map(({ endorser }) => endorser.name))].filter((part): part is string => part !== false);
  return parts.length === 0 ? "None of these listed" : parts.join(", ");
}
function Outside({ one }: { one: NewMember }) {
  if (!one.outside) return <>No Democratic primary to count</>;
  const { forThem, against, race } = one.outside;
  return forThem + against === 0 ? <>None reported</> : <><a href={`/outside-money?state=${one.seat.stateCode}&year=2026#${race}`}>{forThem > 0 ? `${fmtDollars(forThem)} for` : "None for"}</a>{against > 0 && <small>{fmtDollars(against)} against</small>}</>;
}
const Primary = ({ one }: { one: NewMember }) => <>{primaryWords(one)}{one.primary?.next && <small>Next: {one.primary.next}, {one.primary.nextShare!.toFixed(1)}%</small>}</>;

export default async function NewMembers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseNewQuery(params), found = findNewMembers(query), search = newQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const everyone = newMembers(), of = (kind: NewKind): readonly NewMember[] => everyone.filter((one) => one.kind === kind), safe = safeNewcomers();
  const raced = safe.filter(({ primary }) => primary?.share !== undefined && !primary.oneBallot), half = raced.filter(({ primary }) => primary!.share! < 50), third = raced.filter(({ primary }) => primary!.share! < 100 / 3), million = safe.filter(({ outside }) => (outside?.forThem ?? 0) >= 1_000_000);
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">CONGRESS AND GOVERNORS · NOVEMBER 3, 2026</p>
          <h1>Who is new after November 2026</h1>
          <p className="lede">{fmtCount(everyone.length)} seats in Congress and governorships went to somebody other than the person who held them. Democrats took {of("flip").length} from Republicans and lost {of("lost").length}. {of("beat").length} Democrats beat a sitting Democrat.</p>
        </header>

        <section className="record-section" aria-labelledby="safe">
          <h2 id="safe">New Democrats in safe House seats</h2>
          <p>{safe.length} new House Democrats sit for districts Harris carried by 20 points or more. {raced.length} of them had an opponent in a Democratic primary, and {half.length} of those won the first round with less than half the vote, {third.length} with less than a third. Most people who voted in those primaries picked somebody else. Outside groups spent over $1 million for {million.length} of the {safe.length}.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="New Democrats in safe House seats">
            <table className="calendar-table money-table new-members">
              <thead><tr><th scope="col">New member</th><th scope="col">2026 primary</th><th scope="col">Outside money in it</th><th scope="col">Endorsed by</th><th scope="col">Replaces</th></tr></thead>
              <tbody>{safe.map((one) => (
                <tr key={one.seat.id}>
                  <th scope="row"><Link prefetch={false} href={seatHref(one)}>{one.name}</Link><small>{one.seat.label}, {presidentWords(one.seat.president!)}{oldLines(one.seat) ? "*" : ""}</small></th>
                  <td data-label="2026 primary"><Primary one={one} /></td><td data-label="Outside money in it"><Outside one={one} /></td><td data-label="Endorsed by">{backedBy(one)}</td><td data-label="Replaces">{one.from}<small>{fateWords(one)}</small></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="seat-note">Those with the smallest share of their primary come first. * The state has drawn new House districts since 2024, so the vote for president is from the old one. <Link href="/endorsements">Whose endorsement goes with winning</Link>, and <Link href="/challengers">what it takes to beat a sitting House Democrat</Link>.</p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Everyone who is new</h2>
          <form key={search} className="finder-filters" method="get" action="/new-members#list">
            <label>Who<select name="kind" defaultValue={query.kind}><option value="">Everyone</option>{Object.entries(NEW_KINDS).map(([value, label]) => <option key={value} value={value}>{label} ({of(value as NewKind).length})</option>)}</select></label>
            <label>Office<select name="office" defaultValue={query.office}><option value="">Any office</option>{Object.entries(NEW_OFFICES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{NEW_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{Object.entries(NEW_SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions wide"><button>Show members</button><Link prefetch={false} href="/new-members#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "person" : "people"}</h3>
            {found.length > 0 && <div><a className="button" href={`/new-members/members.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="People who are new in Congress and as governors">
              <table className="calendar-table money-table new-members">
                <thead><tr><th scope="col">New holder</th><th scope="col">November</th><th scope="col">2026 primary</th><th scope="col">Replaces</th></tr></thead>
                <tbody>{view.rows.map((one) => (
                  <tr key={one.seat.id}>
                    <th scope="row"><Link prefetch={false} href={seatHref(one)}>{one.name}</Link><small>{one.seat.label}, {partyNoun(one.party)}</small></th>
                    <td data-label="November">{one.share === null ? "Nobody else ran" : `${one.share.toFixed(1)}%`}</td><td data-label="2026 primary"><Primary one={one} /></td><td data-label="Replaces">{one.from}, {partyNoun(one.fromParty)}<small>{fateWords(one)}</small></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="New member pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/new-members${newQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>People {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/new-members${newQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">Nobody here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="reading">
          <h2 id="reading">How to read this</h2>
          <ul>
            <li>Members of Congress take office on January 3, 2027. Governors take office on their state’s own day in January.</li>
            <li>November’s counts come from Wikipedia’s election pages, checked against the states’ own files where Left Field has them. The <Link href="/sources">source ledger</Link> says which. Primary counts are the states’ own, except New Hampshire’s, which are Wikipedia’s.</li>
            <li>A share is of the votes for named candidates in the first round. California puts every party on one ballot, so a share there is of everyone who voted in June. Maine counts ranked choices.</li>
            <li>“Did not run for it again” covers people who retired and people who ran for something else and lost. Where somebody won another seat, we name it.</li>
            <li>Outside money is what groups other than the campaigns reported spending in the Democratic primary. Endorsements are from the lists Wikipedia’s editors keep, so some are missing. We count neither in California, which has no Democratic primary, or where nobody else ran.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
