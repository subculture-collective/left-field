import type { Metadata } from "next";
import Link from "next/link";

import { FecFigure } from "@/components/fec-figure";
import { MixBar, MixKey, roundShare } from "@/components/money-mix";
import { fmtCount, fmtDate, fmtDollars, Shell } from "@/components/presentational";
import { AIPAC_PAC_PAGE } from "@/lib/fec-pages";
import { AIPAC_COVERED, committeeMoney, COMMITTEES, fromPacs, membersMoney, MONEY_CYCLE, MONEY_READ_ON, moneyPeers, PAC_KINDS, type MemberMoney } from "@/lib/member-money";
import { findMoney, MONEY_PARTIES, MONEY_SORTS, MONEY_STATES, moneyQuerySearch, parseMoneyQuery } from "@/lib/member-money-view";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/member-money", "Who pays for Congress", "Where every member of Congress gets their campaign money: small donors, large donors and PACs by industry, and what AIPAC’s PAC has sent them.");

const seatHref = (row: MemberMoney): string => `/priorities/${encodeURIComponent(row.seat.id)}`;
const Member = ({ row }: { row: MemberMoney }) => <><Link prefetch={false} href={seatHref(row)}>{row.seat.holder}</Link><small>{row.seat.party === "Other" ? "Ind." : row.seat.party[0]}, {row.seat.label}</small></>;
const years = `${MONEY_CYCLE - 1} and ${MONEY_CYCLE}`, began = Number(AIPAC_COVERED[0].slice(0, 4));
const committeeChoices = [...COMMITTEES].map(([id, { name, chamber }]) => ({ id, name, chamber })).sort((left, right) => left.name.localeCompare(right.name));

export default async function WhoPays({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseMoneyQuery(params), found = findMoney(query), search = moneyQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const all = membersMoney(), peers = moneyPeers(), house = peers[0]!, committees = committeeMoney(), lead = committees.find(({ id }) => id === "HSBA")!;
  const democrats = all.filter(({ seat }) => seat.party === "Democratic"), houseDemocrats = democrats.filter(({ seat }) => seat.chamber === "house"), clean = democrats.filter((row) => row.raised && row.corporate.dollars === 0).sort((left, right) => left.companies - right.companies || left.seat.holder.localeCompare(right.seat.holder));
  const sent = all.reduce((sum, { aipac }) => sum + aipac.since, 0), reached = all.filter(({ aipac }) => aipac.since > 0).length, untouched = houseDemocrats.filter(({ aipac }) => aipac.since === 0).length, most = [...democrats].sort((left, right) => right.aipac.since - left.aipac.since).slice(0, 12);
  const silent = all.filter(({ raised }) => !raised), kindName = query.from ? PAC_KINDS[query.from] : null;
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">{fmtCount(all.length)} MEMBERS · REPORTS TO THE FEC</p>
          <h1>Who pays for Congress</h1>
          <p className="lede">The middle House Democrat gets {roundShare(house.small)} of their campaign money from people who gave $200 or less and {roundShare(house.pacs)} from PACs. See where any member’s money comes from, which industries’ PACs give to them, and how much AIPAC’s PAC has sent.</p>
        </header>

        <section className="record-section" aria-labelledby="mm-middle">
          <h2 id="mm-middle">The middle member of each party</h2>
          <p>Half of the group is above each figure and half below.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="The middle member of each party and chamber">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Group</th><th scope="col">Gave $200 or less</th><th scope="col">Gave more</th><th scope="col">PACs</th><th scope="col">Corporations’ own PACs</th><th scope="col">Had money through AIPAC’s PAC in those years</th></tr></thead>
              <tbody>{peers.map((one) => <tr key={one.name}><th scope="row">{one.name}</th><td>{roundShare(one.small)}</td><td>{roundShare(one.large)}</td><td>{roundShare(one.pacs)}</td><td>{fmtDollars(one.corporate)}</td><td>{one.anyAipac} of {one.members}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">House figures cover {years}. A senator’s shares cover the two years up to their last election, and their PAC gifts the last six years.</p>
        </section>

        <section className="record-section" aria-labelledby="mm-committee">
          <h2 id="mm-committee">Industries give to the committees that oversee them</h2>
          <p className="money-say">The middle House Democrat on {lead.name} took <strong>{fmtDollars(lead.on)}</strong> from {lead.words} PACs. The middle one who is not on it took {fmtDollars(lead.off)}.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Industry PAC money by House committee, Democrats">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">House committee</th><th scope="col">Its Democrats</th><th scope="col">PACs of</th><th scope="col">On it</th><th scope="col">Not on it</th></tr></thead>
              <tbody>{committees.map((one) => <tr key={one.id}><th scope="row"><Link prefetch={false} href={`/member-money${moneyQuerySearch({ committee: one.id })}#list`}>{one.name}</Link></th><td>{one.members}</td><td className="money-words">{one.words}</td><td>{fmtDollars(one.on)}</td><td>{fmtDollars(one.off)}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">These are what the middle Democrat took in {years}. The figures do not show which came first, the money or the seat on the committee.</p>
        </section>

        <section className="record-section" aria-labelledby="mm-aipac">
          <h2 id="mm-aipac">Money through AIPAC’s PAC</h2>
          <p>AIPAC opened a PAC in December {began}. It has sent {fmtDollars(sent)} to {fmtCount(reached)} of today’s members. Most of it came from donors who gave through the PAC and chose the candidate; a PAC may give a campaign only $5,000 of its own for each election. {fmtCount(untouched)} of {fmtCount(houseDemocrats.length)} House Democrats have had nothing from it since then. What AIPAC’s super PAC spends on ads is separate, on <Link href="/outside-money">outside money</Link>.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Democrats sent the most through AIPAC's PAC">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Democrats sent the most</th><th aria-hidden="true" /><th scope="col">Since {began}</th></tr></thead>
              <tbody>{most.map((row) => <tr key={row.id}><th scope="row"><Member row={row} /></th><td className="money-cell" aria-hidden="true"><span className="money-bar"><i style={{ width: `${(100 * row.aipac.since) / most[0]!.aipac.since}%` }} /></span></td><td>{fmtDollars(row.aipac.since)}</td></tr>)}</tbody>
            </table>
          </div>
          <p><Link prefetch={false} href={`/member-money${moneyQuerySearch({ sort: "aipac" })}#list`}>Every Democrat in this order</Link></p>
        </section>

        <section className="record-section" aria-labelledby="mm-clean">
          <h2 id="mm-clean">Democrats with nothing from corporations’ own PACs</h2>
          <p>{fmtCount(clean.length)} Democrats reported no gift from a PAC the FEC lists as a corporation’s. Most still took money from the PACs of trade and professional groups, such as the bankers’ or the realtors’ association.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Democrats with no corporate PAC money">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Member</th><th scope="col">Trade and professional PACs</th><th scope="col">Gave $200 or less</th></tr></thead>
              <tbody>{clean.map((row) => <tr key={row.id}><th scope="row"><Member row={row} /></th><td>{row.companies > 0 ? fmtDollars(row.companies) : "None"}</td><td>{roundShare(row.raised!.share.small)}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Every member</h2>
          <form key={search} className="finder-filters" method="get" action="/member-money#list">
            <label>Party<select name="party" defaultValue={query.party}>{Object.entries(MONEY_PARTIES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
            <label>Chamber<select name="chamber" defaultValue={query.chamber}><option value="">Both chambers</option><option value="house">House</option><option value="senate">Senate</option></select></label>
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{MONEY_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Committee<select name="committee" defaultValue={query.committee}><option value="">Any committee</option>{(["house", "senate"] as const).map((chamber) => <optgroup key={chamber} label={chamber === "house" ? "House" : "Senate"}>{committeeChoices.filter((one) => one.chamber === chamber).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</optgroup>)}</select></label>
            <label>PACs of<select name="from" defaultValue={query.from}><option value="">Every kind</option>{Object.entries(PAC_KINDS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}><option value="">{kindName ? `Most from ${kindName}` : "Least from small donors, or most from the chosen PACs"}</option>{Object.entries(MONEY_SORTS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
            <div className="finder-actions"><button>Show members</button><Link prefetch={false} href="/member-money#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "member" : "members"}</h3>
            {found.length > 0 && <div><a className="button" href={`/member-money/members.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <MixKey />
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Members and where their money came from">
              <table className="calendar-table money-table member-list">
                <thead><tr><th scope="col">Member</th><th scope="col">Where the money came from</th><th scope="col">Raised</th><th scope="col">{kindName ? `From ${kindName}` : "Corporations’ own PACs"}</th><th scope="col">AIPAC’s PAC since {began}</th></tr></thead>
                <tbody>{view.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row"><Member row={row} /></th>
                    <td className="member-mix">{row.raised ? <><MixBar share={row.raised.share} />{row.ranForSenate && <small>Raised for a Senate race</small>}</> : <small>No total. They did not run in {MONEY_CYCLE}.</small>}</td>
                    <td data-label="Raised">{row.raised ? <><FecFigure page={row.raised.page}>{fmtDollars(row.raised.total)}</FecFigure>{row.seat.chamber === "senate" && <small>{row.raised.from}–{String(row.raised.to).slice(2)}</small>}</> : "—"}</td>
                    <td data-label={kindName ? `From ${kindName}` : "Corporate PACs"}>{!row.raised ? "—" : (query.from ? fromPacs(row, query.from) : row.corporate.dollars) > 0 ? fmtDollars(query.from ? fromPacs(row, query.from) : row.corporate.dollars) : "None"}</td>
                    <td data-label="AIPAC’s PAC">{row.aipac.since > 0 ? fmtDollars(row.aipac.since) : "None"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Member pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/member-money${moneyQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Members {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/member-money${moneyQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No member here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="mm-reading">
          <h2 id="mm-reading">How to read this</h2>
          <ul>
            <li>Totals are what campaigns reported to the Federal Election Commission, read on {fmtDate(MONEY_READ_ON)}. The figure under “Raised” opens the campaign’s page there. {fmtCount(silent.length)} members did not run in {MONEY_CYCLE} and have no total for {years}.</li>
            <li>“$200 or less” means people whose gifts to the campaign added up to that or less. Campaigns do not have to name them. Money given through a site like ActBlue counts as the person’s own gift.</li>
            <li>“Everything else” is mostly money moved over from joint fundraising with a party or other candidates, which comes largely from big donors. It also holds loans and gifts from the candidate, and refunds.</li>
            <li>Gifts by industry come from the PACs’ own reports, so they can differ a little from the campaign’s total. Left Field sorted the largest PACs, more than a thousand of them; the rest are listed as not sorted. Only PACs are sorted. The employers of people who gave are not counted here.</li>
            <li>Money through AIPAC’s PAC is in “people who gave more” as well, because the campaign reports it as gifts from the donors. It is read from <a href={AIPAC_PAC_PAGE}>the PAC’s monthly reports</a> through {fmtDate(AIPAC_COVERED[1])}.</li>
            <li>A gift does not prove a vote was bought. It shows who wants the member in office. Compare it with <Link href="/votes">how they voted</Link> and <Link href="/congress">what they have signed</Link>.</li>
            <li>Committee seats are those of the Congress that ends on January 3, 2027. The new one names its committees that month.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
