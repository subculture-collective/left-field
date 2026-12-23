import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, fmtDate, fmtDollars, Shell } from "@/components/presentational";
import { findOutside, GROUPS_CHECKED_ON, groupRecords, helpedMost, kindRecords, OUTSIDE_SORTS, OUTSIDE_STATES, OUTSIDE_YEARS, outsideLeans, outsideQuerySearch, outsideRaces, outsideWeeks, outsideYears, parseOutsideQuery, type GroupDonors, type GroupRecord, type OutsideRace } from "@/lib/outside-money";
import { HOUSE_LINES_CHANGED } from "@/lib/seat-facts";
import { paginate } from "@/lib/priority-index-view";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/outside-money", "Outside money in House Democratic primaries", "Which groups spent money in every contested Democratic primary for the US House since 2018, for and against whom, and when it arrived.");

const SHOWN = 20;
/** Not an interest of their own, so listed after those that are. */
const MIXED = ["One race", "Other", "Not looked up"];
const KIND_NOTES: Readonly<Record<string, string>> = { "One race": "Set up for or against one candidate", Other: "Several aims, or none stated", "Republican money": "Paid for by a Republican group, to pick the Democrat it would face", "Not looked up": "Smaller groups" };
const REDRAWN = Object.values(HOUSE_LINES_CHANGED).join(", ").replace(/, (?=[^,]*$)/, " and ");
const Bar = ({ part }: { part: number }) => <span className="money-bar" aria-hidden="true"><i style={{ width: `${Math.max(part * 100, 0.6)}%` }} /></span>;
const listHref = (group: string): string => `/outside-money${outsideQuerySearch({ group })}#list`;

function Donors({ donors: { total, people, top } }: { donors: GroupDonors }) {
  const given = [...top.map(({ name, dollars }) => [name, dollars] as const), ...(people >= 0.03 * total ? [["individuals", people] as const] : [])].sort((left, right) => right[1] - left[1]);
  return given.length === 0 ? null : <p className="money-donors"><b>Donors it reported:</b> {given.map(([name, dollars]) => `${name} ${fmtDollars(dollars)}`).join(", ")}.</p>;
}

function GroupRow({ record, most }: { record: GroupRecord; most: number }) {
  const { group, dollars, years, races, right, biggest } = record;
  return (
    <tr>
      <th scope="row"><Link prefetch={false} href={listHref(group.id)}>{group.name}</Link>{group.kind && <small className="money-kind">{group.kind}</small>}</th>
      <td className="money-about">{group.about && <p>{group.about}</p>}{group.note && <p>{group.note}</p>}{group.donors && <Donors donors={group.donors} />}<details><summary>Sources<span className="sr-only"> for {group.name}</span></summary><ul>{group.sources.map(({ label, url }) => <li key={url}><a href={url}>{label}</a></li>)}<li><a href={`https://www.fec.gov/data/committee/${group.id}/`}>Its reports to the FEC</a></li></ul></details></td>
      <td><strong>{fmtDollars(dollars)}</strong><Bar part={dollars / most} /><small>{years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0]}</small></td>
      <td><strong>{right} of {races}</strong></td>
      <td>{biggest.race.seat}, {biggest.race.year}<small>{fmtDollars(biggest.dollars)} {biggest.side} {biggest.candidate}</small></td>
    </tr>
  );
}

function RaceRow({ race, group }: { race: OutsideRace; group: string }) {
  const by = new Map<string, { name: string; id: string; dollars: number }>();
  for (const one of race.spent) { const row = by.get(one.group.id) ?? { name: one.group.name, id: one.group.id, dollars: 0 }; row.dollars += one.dollars; by.set(one.group.id, row); }
  const groups = [...by.values()].sort((left, right) => Number(right.id === group) - Number(left.id === group) || right.dollars - left.dollars), name = `${race.seat}, ${race.year}`;
  return (
    <tr id={race.id}>
      <th scope="row">{name}<small>{race.held ? "Sitting member ran" : "No sitting member"}{race.runoff ? ", went to a runoff" : ""}</small></th>
      <td className="money-total"><strong>{fmtDollars(race.total)}</strong></td>
      <td className="money-people">
        <ul>{race.candidates.filter((one, index) => index < 2 || one.forThem + one.against > 0).slice(0, 5).map((one) => <li key={one.name}><b>{one.name}</b>{one.holder ? " (member)" : ""} {one.share.toFixed(1)}%{one.won ? ", won" : ""}<small>{one.forThem + one.against === 0 ? "No outside money" : [one.forThem > 0 && `${fmtDollars(one.forThem)} for`, one.against > 0 && `${fmtDollars(one.against)} against`].filter(Boolean).join(", ")}</small></li>)}</ul>
      </td>
      <td className="money-groups">
        {groups.slice(0, 3).map((one) => `${one.name} ${fmtDollars(one.dollars)}`).join(", ")}{groups.length > 3 ? `, and ${groups.length - 3} more` : ""}.
        <details><summary>Every payment<span className="sr-only"> in {name}</span></summary><ul>{race.spent.map((one) => <li key={`${one.group.id}${one.candidate}${one.side}`}>{one.group.name}: {fmtDollars(one.dollars)} {one.side} {one.candidate}</li>)}</ul></details>
      </td>
    </tr>
  );
}

export default async function OutsideMoney({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseOutsideQuery(params), found = findOutside(query), search = outsideQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : "");
  const years = outsideYears(), now = years.at(-1)!, before = years.at(-2)!, weeks = outsideWeeks(), leans = outsideLeans(), records = groupRecords(), most = Math.max(...years.map(({ dollars }) => dollars)), busiest = Math.max(...weeks.map(({ dollars }) => dollars));
  const safe = leans.find(({ held, lean }) => !held && lean.startsWith("Harris by 20")), safest = safe && safe.any === safe.primaries ? safe : null, late = weeks.filter(({ week }) => week < 4).reduce((total, { share }) => total + share, 0), helped = helpedMost(), described = records.filter(({ group }) => group.about !== null), rest = records.filter(({ group }) => group.about === null);
  const kinds = [...kindRecords()].sort((left, right) => (right.byYear.get(now.year) ?? 0) - (left.byYear.get(now.year) ?? 0)), interests = [...kinds.filter(({ kind }) => !MIXED.includes(kind)), ...kinds.filter(({ kind }) => MIXED.includes(kind))], widest = Math.max(...kinds.map(({ byYear }) => byYear.get(now.year) ?? 0));
  const table = (rows: readonly GroupRecord[], label: string) => (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
      <table className="calendar-table money-table money-groups-table">
        <thead><tr><th scope="col">Group</th><th scope="col">Who is behind it</th><th scope="col">Spent</th><th scope="col">Its side won</th><th scope="col">Biggest</th></tr></thead>
        <tbody>{rows.map((record) => <GroupRow key={record.group.id} record={record} most={records[0]!.dollars} />)}</tbody>
      </table>
    </div>
  );
  const running = weeks.reduce<number[]>((list, { share }) => [...list, (list.at(-1) ?? 0) + share], []);
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page">
        <header className="tool-hero">
          <p className="eyebrow">{years[0]!.year} TO {now.year} · {fmtCount(outsideRaces().length)} PRIMARIES · FEC REPORTS</p>
          <h1>Outside money in House Democratic primaries</h1>
          <p className="lede">Groups other than the candidates’ own campaigns spent {fmtDollars(now.dollars)} in the {now.year} primaries, {(now.dollars / before.dollars).toFixed(1)} times what they spent in {before.year}. If you are thinking of running, this is who may turn up, on which side, and when.</p>
        </header>

        <section className="record-section" aria-labelledby="money-growth">
          <h2 id="money-growth">How it has grown</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Outside money by year">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Year</th><th scope="col">Outside money</th><th scope="col" aria-hidden="true" /><th scope="col">Contested primaries</th><th scope="col">Drew any</th><th scope="col">Drew over $1 million</th></tr></thead>
              <tbody>{years.map((one) => <tr key={one.year}><th scope="row">{one.year}</th><td>{fmtDollars(one.dollars)}</td><td className="money-cell" aria-hidden="true"><Bar part={one.dollars / most} /></td><td>{one.contested}</td><td>{one.any}</td><td>{one.million}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="money-expect">
          <h2 id="money-expect">What to expect in a seat like yours</h2>
          {safest && <p className="money-say">In {now.year}, <strong>every one of the {safest.primaries} contested primaries</strong> without a sitting member in a district Harris carried by 20 points or more drew over $1 million. The middle one drew {fmtDollars(safest.middle)}.</p>}
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Outside money in 2026 by kind of district">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">District in {now.year}</th><th scope="col">Contested primaries</th><th scope="col">Drew any</th><th scope="col">Over $1 million</th><th scope="col">Middle primary</th><th scope="col">Most</th></tr></thead>
              {[false, true].map((held) => (
                <tbody key={String(held)}>
                  <tr className="money-group"><th scope="colgroup" colSpan={6}>{held ? "A sitting Democrat was running" : "No sitting Democrat was running"}</th></tr>
                  {leans.filter((row) => row.held === held).map((row) => <tr key={row.lean}><th scope="row">{row.lean}</th><td>{row.primaries}</td><td>{row.any}</td><td>{row.million}</td><td>{row.middle > 0 ? fmtDollars(row.middle) : "None"}</td><td>{row.most ? <a href={`/outside-money${outsideQuerySearch({ state: row.most.stateCode, year: String(row.most.year) })}#${row.most.id}`}>{row.most.seat}, {fmtDollars(row.most.total)}</a> : "None"}</td></tr>)}
                </tbody>
              ))}
            </table>
          </div>
          <p className="seat-note">The vote for president is 2024’s. {REDRAWN} are left out here, because their districts have been redrawn since or they hold no party primary.</p>
        </section>

        <section className="record-section" aria-labelledby="money-when">
          <h2 id="money-when">When it arrives</h2>
          <p>{Math.round(late)}% of {now.year}’s money was spent in the last four weeks, and {Math.round(running[1]!)}% in the last two. By then most of a campaign’s own budget is committed.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Outside money by weeks before the primary">
            <table className="area-table money-figures">
              <thead><tr><th scope="col">Before primary day</th><th scope="col">Spent, {now.year}</th><th scope="col" aria-hidden="true" /><th scope="col">Share</th><th scope="col">From here to the end</th></tr></thead>
              <tbody>{weeks.map((one, index) => <tr key={one.week}><th scope="row">{one.week === 0 ? "Last week" : index === weeks.length - 1 ? `${one.week} weeks or more` : `${one.week} ${one.week === 1 ? "week" : "weeks"}`}</th><td>{fmtDollars(one.dollars)}</td><td className="money-cell" aria-hidden="true"><Bar part={one.dollars / busiest} /></td><td>{Math.round(one.share)}%</td><td>{Math.round(running[index]!)}%</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="record-section" aria-labelledby="money-kinds">
          <h2 id="money-kinds">What the money wants</h2>
          <p>The {described.length} groups that spent the most, sorted by what they are for. If you disagree with one of these on its own subject, plan for it.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Outside money by what the groups are for">
            <table className="area-table money-figures money-kinds">
              <thead><tr><th scope="col">What they are for</th><th scope="col">Spent, {now.year}</th><th scope="col" aria-hidden="true" /><th scope="col">Since {years[0]!.year}</th><th scope="col">Groups</th><th scope="col">Its side won</th></tr></thead>
              <tbody>{interests.map((one) => <tr key={one.kind}><th scope="row">{one.kind}{KIND_NOTES[one.kind] && <small>{KIND_NOTES[one.kind]}</small>}</th><td>{one.byYear.has(now.year) ? fmtDollars(one.byYear.get(now.year)!) : "None"}</td><td className="money-cell" aria-hidden="true"><Bar part={(one.byYear.get(now.year) ?? 0) / widest} /></td><td>{fmtDollars(one.dollars)}</td><td>{one.groups}</td><td>{one.right} of {one.races}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="seat-note">“Its side won” counts primaries where more of the money went for the winner, or against people who lost, than the other way. Groups often back someone who is already ahead, so a high count is not proof the money did it.</p>
        </section>

        <section className="record-section" aria-labelledby="money-who">
          <h2 id="money-who">Who spends it</h2>
          <p>Names say little: some groups with progressive names were paid for by Republicans, and three with Chicago in theirs were funded in part by AIPAC’s super PAC. Each name opens the primaries that group spent in.</p>
          {table(described.slice(0, SHOWN), `The ${SHOWN} groups that spent the most`)}
          <details className="money-more"><summary>The next {described.length - SHOWN} groups</summary>{table(described.slice(SHOWN), `The next ${described.length - SHOWN} groups`)}</details>
          <p className="seat-note">Another {fmtCount(rest.length)} groups spent {fmtDollars(rest.reduce((total, { dollars }) => total + dollars, 0))} between them. They are in the list below and in the CSV.</p>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">Every primary with outside money</h2>
          <p>In open primaries that drew over $1 million, one candidate had at least twice the help of anyone else {helped.primaries} times, and won {helped.won} of them.</p>
          <form key={search} className="finder-filters" method="get" action="/outside-money#list">
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{OUTSIDE_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>Year<select name="year" defaultValue={query.year}><option value="">Every year</option>{OUTSIDE_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label>Group<select name="group" defaultValue={query.group}><option value="">Any group</option>{[...records].sort((left, right) => left.group.name.localeCompare(right.group.name)).map(({ group }) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}>{Object.entries(OUTSIDE_SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="finder-actions wide"><button>Show primaries</button><Link prefetch={false} href="/outside-money#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "primary" : "primaries"}</h3>
            {found.length > 0 && <div><a className="button" href={`/outside-money/spending.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Primaries with outside money">
              <table className="calendar-table money-table money-races">
                <thead><tr><th scope="col">Primary</th><th scope="col">Outside money</th><th scope="col">Candidates</th><th scope="col">Groups</th></tr></thead>
                <tbody>{view.rows.map((race) => <RaceRow key={race.id} race={race} group={query.group} />)}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Primary pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/outside-money${outsideQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Primaries {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/outside-money${outsideQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No primary here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="money-reading">
          <h2 id="money-reading">How to read this</h2>
          <ul>
            <li>These are independent expenditures: money a group spends for or against a candidate without working with a campaign. Groups must report them to the Federal Election Commission within days. Where a group corrected a report, only the last version counts.</li>
            <li>It is not everything. Money a party or a group spends together with a campaign, ads that never say to vote for or against anyone, and spending a group filed late or under the wrong race are missing. So is what campaigns raised themselves; for that, see <Link href="/challengers">what challengers raised</Link> and <Link href="/member-money">who pays for each member</Link>.</li>
            <li>California, Washington and Louisiana put every party on one ballot, as Alaska has since 2022, so they have no Democratic primary to count. Special elections are left out too.</li>
            <li>A contested primary has two or more candidates on the ballot. Those without a sitting member include seats a Republican holds.</li>
            <li>Shares of the vote are from the first round. Where there was a runoff, the winner is whoever won it. Results are the FEC’s for 2018 to 2022, Wikipedia’s state pages for 2024 and New Hampshire’s 1st in 2026, and the states’ own counts for the rest of 2026.</li>
            <li>Who is behind each group comes from news reports and the groups’ own pages, read on {fmtDate(GROUPS_CHECKED_ON)}. Donors are those the group itself reported to the FEC since 2017, for all its spending and not only these primaries. We give people as one sum and name one only where the press has named them as the main funder. <Link href="/corrections">Tell us if anything is wrong</Link>.</li>
            <li>A few people have reported spending billions on a joke candidate. Those are left out.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
