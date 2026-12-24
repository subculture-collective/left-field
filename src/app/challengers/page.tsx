import type { Metadata } from "next";
import Link from "next/link";

import { ChallengePlot, type PlotPoint } from "@/components/challenge-plot";
import { FecFigure } from "@/components/fec-figure";
import { fmtCount, fmtDollars, Shell } from "@/components/presentational";
import { SPENDING_FLOOR, SPENDING_KINDS, SPENDING_ORDER, type SpendingKind } from "@/lib/challenger-spending";
import { fecCandidatePage } from "@/lib/fec-pages";
import { outsideQuerySearch } from "@/lib/outside-money";
import { CHALLENGE_SORTS, CHALLENGE_STATES, CHALLENGE_YEARS, challengeQuerySearch, CLOSE_SHARE, fieldSizes, findChallenges, improved, moneyBands, PAGES_2024, parseChallengeQuery, primaryChallenges, rematches, spendingGroups, TWO_MEMBER_PRIMARIES, winners, type Challenge, type Raised } from "@/lib/primary-challenges";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/challengers", "What it takes to beat a sitting House Democrat", "Everyone who ran against a sitting House Democrat in a primary since 2018: what they raised, how they did, and what the ones who won had in common.");

const percent = (value: number): string => `${value.toFixed(1)}%`;
const primaryHref = (one: Challenge): string => `/outside-money${outsideQuerySearch({ state: one.stateCode, year: String(one.year) })}#${one.id.split("-").slice(0, 2).join("-")}`;
const Money = ({ raised, page = null }: { raised: Raised | null; page?: string | null }) => raised === null ? <>No report</> : <><FecFigure page={page}>{raised.dollars > 0 ? fmtDollars(raised.dollars) : "Nothing"}</FecFigure>{raised.through === null && <abbr title="Over the whole two years, not only up to the primary">*</abbr>}</>;

/* The plot: money across on a scale where each step is ten times the last, share of the vote up. */
const SPLIT = 9, LOW = 3, HIGH = Math.log10(30_000_000), TOP = 70;
const across = (dollars: number): number => SPLIT + 2 + ((Math.min(HIGH, Math.max(LOW, Math.log10(Math.max(dollars, 1)))) - LOW) / (HIGH - LOW)) * (97 - SPLIT - 2);
const LONG_NAMES: Readonly<Record<string, string>> = { "Darializa Avila Chevalier": "Avila Chevalier" };
const shortName = (name: string): string => LONG_NAMES[name] ?? name.replace(/,? (Jr\.|Sr\.|II|III)$/, "").split(" ").at(-1)!;
/** Puts each winner's name where it covers no other winner's name or dot, for a plot about this wide and tall. */
const WIDE = 1100, TALL = 460;
function plotPoints(challenges: readonly Challenge[]): readonly PlotPoint[] {
  const silent = challenges.filter(({ raised }) => raised === null), order = new Map(silent.map(({ id }, index) => [id, index]));
  const points = challenges.map((one) => ({ id: one.id, x: one.raised ? across(one.raised.dollars) : 1 + ((order.get(one.id)! * 37) % 71) / 71 * (SPLIT - 2), y: (one.share / TOP) * 100, won: one.won, name: shortName(one.challenger), title: `${one.challenger}, ${one.seat} ${one.year}`, detail: `${percent(one.share)}${one.won ? ", won" : ""} against ${one.holder}. ${one.raised ? `Raised ${fmtDollars(one.raised.dollars)}${one.raised.through ? "" : " over two years"}` : "No report"}.` }));
  const taken = points.filter(({ won }) => won).map(({ x, y }) => ({ left: (x / 100) * WIDE - 8, right: (x / 100) * WIDE + 8, low: (y / 100) * TALL - 8, high: (y / 100) * TALL + 8 }));
  return points.sort((left, right) => Number(left.won) - Number(right.won) || right.y - left.y).map(({ name, ...point }) => {
    if (!point.won) return point;
    const x = (point.x / 100) * WIDE, y = (point.y / 100) * TALL, width = name.length * 7.5;
    const boxes = [["right", x + 10, y - 8], ["left", x - 10 - width, y - 8], ["above", x - width / 2, y + 9], ["below", x - width / 2, y - 25]] as const;
    const free = boxes.find(([, left, low]) => left > 0 && left + width < WIDE && taken.every((box) => left + width < box.left || left > box.right || low + 16 < box.low || low > box.high));
    if (!free) return point;
    taken.push({ left: free[1], right: free[1] + width, low: free[2], high: free[2] + 16 });
    return { ...point, label: { text: name, side: free[0] } };
  });
}

function Winner({ one }: { one: Challenge }) {
  const { outside } = one, mine = outside ? outside.forThem + outside.againstHolder : 0, theirs = outside ? outside.forHolder + outside.againstThem : 0;
  return (
    <tr>
      <th scope="row">{one.challenger}<small>{one.seat}, {one.year}</small></th>
      <td data-label="Beat">{one.holder}<small>{percent(one.share)} to {percent(one.holderShare)}{one.runoff ? " in the first round" : ""}</small></td>
      <td data-label="Raised"><Money raised={one.raised} page={fecCandidatePage(one.person, one.year)} /><small>Member: <Money raised={one.holderRaised} /></small></td>
      <td data-label="Outside money on their side">{mine > 0 ? <a href={primaryHref(one)}>{fmtDollars(mine)}</a> : "None"}<small>Member’s side: {theirs > 0 ? fmtDollars(theirs) : "none"}</small></td>
      <td data-label="Others running">{one.field - 1 || "None"}</td>
    </tr>
  );
}

const WHAT_FOR: Readonly<Partial<Record<SpendingKind, string>>> = { raising: "Fundraisers, donor lists and card fees", ads: "Buying them, making them and the firms that do", advice: "Strategy, and anything called only “consulting”", voters: "Paid work only. Volunteers cost little and do not show here", unclear: "Card bills, reimbursements and blanks" };
/** What winners and losers paid for before the primary, side by side. */
function Spent() {
  const groups = spendingGroups(), [won, close] = groups;
  if (!won || !close) return null;
  const whole = (value: number): string => `${Math.round(value)}%`, apart = Math.max(...SPENDING_ORDER.map((kind) => Math.abs(won.kinds[kind].share - close.kinds[kind].share)));
  return (
    <section className="record-section" aria-labelledby="challenge-spent">
      <h2 id="challenge-spent">What they spent it on</h2>
      <p>Up to the primary, the average winner put {whole(won.kinds.ads.share)} of the campaign’s money into ads, {whole(won.kinds.mail.share)} into mail and {whole(won.kinds.staff.share)} into staff. {apart < 6 ? "People who came close and lost split theirs almost the same way, so the mix is not what separates them." : `People who came close and lost put ${whole(close.kinds.ads.share)}, ${whole(close.kinds.mail.share)} and ${whole(close.kinds.staff.share)}.`} </p>
      <p>Of the {won.campaigns} winners, {won.polled} paid for a poll and {won.researched} for research. Of the {close.campaigns} who came close, {close.polled} paid for a poll and {close.researched} for research. Campaigns that raise more buy more of everything, so this shows what winning campaigns did and not what made them win.</p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="What challengers paid for before the primary">
        <table className="area-table money-figures challenge-spent">
          <thead><tr><th scope="col">Share of what the campaign paid out</th>{groups.map((group) => <th scope="col" key={group.label}>{group.label}<small>{group.campaigns} campaigns</small></th>)}</tr></thead>
          <tbody>
            {SPENDING_ORDER.map((kind) => <tr key={kind}><th scope="row">{SPENDING_KINDS[kind]}{WHAT_FOR[kind] && <small>{WHAT_FOR[kind]}</small>}</th>{groups.map((group) => <td key={group.label}>{whole(group.kinds[kind].share)}<small>{group.kinds[kind].middle > 0 ? fmtDollars(group.kinds[kind].middle) : "$0"}</small></td>)}</tr>)}
            <tr><th scope="row">Everything</th>{groups.map((group) => <td key={group.label}>100%<small>{fmtDollars(group.middle)}</small></td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="seat-note">The percentage is the average across campaigns. The dollars are what the middle campaign paid, so they do not add up to the last row. Only payments made by the day of the primary count, or of the runoff where there was one, and only campaigns that had paid out {fmtDollars(SPENDING_FLOOR)} or more by then.</p>
    </section>
  );
}

export default async function Challengers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseChallengeQuery(params), found = findChallenges(query), search = challengeQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const all = primaryChallenges(), won = winners(), bands = moneyBands(), fields = fieldSizes(), again = rematches(), better = improved(again), contests = fields.reduce((total, one) => total + one.contests, 0);
  const least = won.reduce((low, one) => (one.raised?.dollars ?? Infinity) < (low.raised?.dollars ?? Infinity) ? one : low), rich = bands.at(-1)!, poor = all.filter(({ raised }) => raised === null || raised.dollars < 250_000), poorWon = poor.filter((one) => one.won).length, poorClose = poor.filter(({ share }) => share >= CLOSE_SHARE).length;
  const helped = won.filter(({ outside }) => outside && outside.forThem + outside.againstHolder > outside.forHolder + outside.againstThem).length, whole = all.some(({ raised }) => raised !== null && raised.through === null);
  const second = [...again].sort((left, right) => right.runs.at(-1)!.share - left.runs.at(-1)!.share).slice(0, 12), wonAgain = again.filter(({ runs }) => runs.slice(1).some((one) => one.won));
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">{CHALLENGE_YEARS.at(-1)} TO {CHALLENGE_YEARS[0]} · {fmtCount(contests)} PRIMARIES · FEC REPORTS</p>
          <h1>What it takes to beat a sitting House Democrat</h1>
          <p className="lede">Since {CHALLENGE_YEARS.at(-1)}, sitting House Democrats have faced {fmtCount(all.length)} primary challenges from {fmtCount(new Set(all.map(({ person }) => person)).size)} people. {won.length} won. The one who won on the least, {least.challenger} in {least.year}, had raised {fmtDollars(least.raised!.dollars)} by three weeks before the vote. If the member is leaving, see <Link href="/open-seat-primaries">what it takes to win an open seat</Link>.</p>
        </header>

        <section className="record-section" aria-labelledby="challenge-money">
          <h2 id="challenge-money">Money and votes</h2>
          <p className="money-say">Of the {fmtCount(poor.length)} challenges that raised under $250,000 or filed no report, <strong>{poorWon === 0 ? "none won" : `${poorWon} won`}</strong> and {poorClose} got {CLOSE_SHARE}% of the vote. Of the {rich.challengers} that raised over $1 million, {rich.won} won.</p>
          <p className="plot-key"><span><i className="won" /> Won</span><span><i /> Lost</span><span>Up: share of the vote. Across: money raised.</span></p>
          <ChallengePlot points={plotPoints(all)} split={SPLIT} up={[0, 20, 40, 60].map((share) => ({ at: (share / TOP) * 100, text: `${share}%` }))} across={[{ at: SPLIT / 2, text: "No report" }, ...([[1_000, "$1,000 or less"], [10_000, "$10,000"], [100_000, "$100,000"], [1_000_000, "$1 million"], [10_000_000, "$10 million"]] as const).map(([dollars, text]) => ({ at: across(dollars), text }))]} summary={`One dot for each of ${all.length} challengers, by money raised and share of the vote. Shares rise with money. All ${won.length} winners raised ${fmtDollars(least.raised!.dollars)} or more. The table below has the figures.`} />
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Challengers by money raised">
            <table className="area-table money-figures money-bands">
              <thead><tr><th scope="col">Raised</th><th scope="col">Challengers</th><th scope="col">Middle share</th><th scope="col">Half of them got</th><th scope="col">Got {CLOSE_SHARE}% or more</th><th scope="col">Won</th></tr></thead>
              <tbody>{bands.map((one) => <tr key={one.label}><th scope="row">{one.label}</th><td>{one.challengers}</td><td>{percent(one.median)}</td><td>{one.low.toFixed(0)}% to {one.high.toFixed(0)}%</td><td>{one.close}</td><td>{one.won}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">Money and support feed each other. People give to challengers who already look strong, so raising a million dollars does not by itself make a race close.</p>
        </section>

        <section className="record-section" aria-labelledby="challenge-winners">
          <h2 id="challenge-winners">The {won.length} who won</h2>
          <p>Outside groups spent more on the winner’s side than on the member’s in {helped} of the {won.length}. Their side means money for them and money against the member.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Challengers who won">
            <table className="calendar-table money-table money-winners">
              <thead><tr><th scope="col">Challenger</th><th scope="col">Beat</th><th scope="col">Raised</th><th scope="col">Outside money on their side</th><th scope="col">Others running</th></tr></thead>
              <tbody>{[...won].reverse().map((one) => <Winner key={one.id} one={one} />)}</tbody>
            </table>
          </div>
          {won.some(({ raised }) => raised?.through === null) && <p className="seat-note">* Over the whole two years, primary and general election together. The report from just before the primary is not in hand for these.</p>}
        </section>

        <Spent />

        <section className="record-section" aria-labelledby="challenge-field">
          <h2 id="challenge-field">One challenger or several</h2>
          <p>A crowded primary does not protect the member. Members facing three or more people got smaller shares and lost more often, though weak members also draw more challengers.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Members' results by number of challengers">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Against the member</th><th scope="col">Primaries</th><th scope="col">Member’s middle share</th><th scope="col">Member lost</th></tr></thead>
              <tbody>{fields.map((one) => <tr key={one.label}><th scope="row">{one.label}</th><td>{one.contests}</td><td>{percent(one.holderMedian)}</td><td>{one.lost}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="challenge-again">
          <h2 id="challenge-again">Second tries</h2>
          <p>{again.length} people ran against the same member again. {better.length} did better the last time than the first, and {wonAgain.length === 0 ? "none won" : `${wonAgain.map(({ person }) => person).join(" and ")} won`}. These {second.length} came closest.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="People who ran again">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Challenger</th><th scope="col">Member</th><th scope="col">First try</th><th scope="col">Last try</th></tr></thead>
              <tbody>{second.map(({ person, runs }) => { const first = runs[0]!, last = runs.at(-1)!; return <tr key={first.id}><th scope="row">{person}</th><td>{last.holder}, {last.seat}</td><td>{percent(first.share)} in {first.year}</td><td>{percent(last.share)} in {last.year}{last.won ? ", won" : ""}</td></tr>; })}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Every challenge</h2>
          <form key={search} className="finder-filters" method="get" action="/challengers#list">
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{CHALLENGE_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Year<select name="year" defaultValue={query.year}><option value="">Every year</option>{CHALLENGE_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{Object.entries(CHALLENGE_SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions"><button>Show challenges</button><Link prefetch={false} href="/challengers#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "challenge" : "challenges"}</h3>
            {found.length > 0 && <div><a className="button" href={`/challengers/challengers.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Challenges to sitting House Democrats">
              <table className="area-table money-figures challenge-list">
                <thead><tr><th scope="col">Challenger</th><th scope="col">Primary</th><th scope="col">Against</th><th scope="col">Share</th><th scope="col">Raised</th><th scope="col">Member raised</th></tr></thead>
                <tbody>{view.rows.map((one) => <tr key={one.id}><th scope="row">{one.challenger}</th><td>{one.seat}, {one.year}</td><td>{one.holder}</td><td>{percent(one.share)}{one.won ? ", won" : ""}</td><td><Money raised={one.raised} page={fecCandidatePage(one.person, one.year)} /></td><td><Money raised={one.holderRaised} page={fecCandidatePage(one.holderPerson, one.year)} /></td></tr>)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Challenge pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/challengers${challengeQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Challenges {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/challengers${challengeQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No challenge here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="challenge-reading">
          <h2 id="challenge-reading">How to read this</h2>
          <ul>
            <li>Money raised is what each campaign had reported to the Federal Election Commission by its last report before the primary, which runs to about 20 days before the vote. It includes loans and gifts from the candidates themselves. What <Link href="/outside-money">outside groups spent</Link> is separate. A linked figure opens the campaign’s page at the FEC. The total there covers the whole two years, so it is often larger.</li>
            {whole && <li>An asterisk marks a total for the whole two years. It is larger than what the person had before the primary, most of all for those who won and went on to November.</li>}
            <li>What they spent it on comes from the payments over $200 that each campaign listed. Campaigns describe a payment in their own words, such as “TV ad buys” or “field consulting”, and Left Field sorts those words. A firm that does several jobs under one description counts once, under the first that fits.</li>
            <li>“No report” usually means the person raised and spent under $5,000, below which nobody has to report. A few may have broken the rule or filed late.</li>
            <li>A win here is a win in the primary. Shares are from the first round; {won.some(({ runoff }) => runoff) ? "where there was a runoff, the winner is whoever won it" : "no challenger who won needed a runoff"}.</li>
            <li>California, Washington and Louisiana put every party on one ballot, as Alaska has since 2022, so they have no Democratic primary to count. Special elections are left out.</li>
            <li>{TWO_MEMBER_PRIMARIES.length} primaries where new maps put two sitting members against each other are left out: {TWO_MEMBER_PRIMARIES.map(({ year, seat }) => `${seat} in ${year}`).join(", ")}. In TX-33 in 2026, Julie Johnson was the only sitting member running, but had represented the old 32nd.</li>
            <li>Results are the FEC’s for 2018 to 2022, the states’ own counts for 2026, and Wikipedia’s {PAGES_2024.length} state pages for 2024, used under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
