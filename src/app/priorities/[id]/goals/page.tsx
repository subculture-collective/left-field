import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { fmtCount, Shell } from "@/components/presentational";
import { PrivateLink, PrivatePage } from "@/components/private-page";
import { paginate } from "@/lib/priority-index-view";
import { CHAMBER_NAMES, octoberElection, seatFactsFor } from "@/lib/seat-facts";
import { goalPage } from "@/lib/vote-goals";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const seat = seatFactsFor((await params).id);
  return { title: seat ? `Vote goals by precinct: ${seat.label}` : "Seat not found", robots: { index: false, follow: false } };
}

const share = (value: number): string => `${value.toFixed(1)}%`;
const points = (value: number): string => { const whole = Math.round(value); return whole === 0 ? "less than one point" : `${whole} ${whole === 1 ? "point" : "points"}`; };

export default async function GoalsPage({ params, searchParams }: Props) {
  const seat = seatFactsFor((await params).id);
  if (!seat) notFound();
  const given = await searchParams, page = goalPage(seat, given), { race, base, bases, goals, turnout, needed, problem } = page, home = `/priorities/${encodeURIComponent(seat.id)}`, name = seat.label.replace(/-/g, "\u2011"), october = octoberElection(seat), election = october ? "October election" : race === "general" ? "general election" : "primary";
  const [unit, units] = base?.units ?? ["precinct", "precincts"], view = paginate(goals?.rows ?? [], typeof given.page === "string" ? given.page : "");
  const search = (changes: Readonly<{ page?: number; race?: string }> = {}): string => {
    const out = new URLSearchParams(), other = changes.race !== undefined;
    if (other || given.race === race) out.set("race", changes.race ?? race);
    if (!other && base && base.id !== bases[0]!.id) out.set("from", base.id);
    if (!other && turnout !== null && page.turnoutFrom === null) out.set("turnout", String(turnout));
    if (!other && needed !== null && typeof given.votes === "string" && given.votes !== "") out.set("votes", String(needed));
    if ((changes.page ?? 1) > 1) out.set("page", String(changes.page));
    return out.size > 0 ? `?${out}` : "";
  };
  const aim = goals && turnout ? (100 * goals.needed) / turnout : 0, ahead = goals ? aim - goals.past : 0;
  return (
    <Shell>
      <main id="content" className="page finder-page precincts-page goals-page">
        <PrivatePage />
        <Link className="back-link" prefetch={false} href={home}>← {seat.label}</Link>
        <header className="tool-hero">
          <p className="eyebrow">VOTE GOALS BY {unit.toUpperCase()}</p>
          <h1>{goals ? `Where ${fmtCount(goals.needed)} votes could come from in ${name}` : `Vote goals in ${name}`}</h1>
          <p className="lede">{CHAMBER_NAMES[seat.chamber]}, held by {seat.holder}. A goal is easier to work on when every {unit} has its own. This splits yours by how each one has voted before. It is arithmetic, not a forecast.</p>
        </header>
        {!base ? <section className="empty"><h2>There is nothing to split a goal by.</h2><p>{page.reason}</p><p><PrivateLink href={`/tools/campaign-math?seat=${encodeURIComponent(seat.id)}`}>Work out the goal for the whole seat</PrivateLink>.</p></section> : (
          <>
            <form className="finder-filters goals-form" method="get">
              {given.race === race && <input type="hidden" name="race" value={race} />}
              <label className="wide">Split it like the votes for<select name="from" defaultValue={base.id}>{bases.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label>Votes you expect in the {election}<input name="turnout" inputMode="numeric" defaultValue={turnout ?? ""} maxLength={9} /></label>
              <label>Votes you need<input name="votes" inputMode="numeric" defaultValue={needed ?? ""} maxLength={9} /></label>
              <div className="finder-actions wide"><button>Split the goal</button><PrivateLink href={`${home}/goals${search({ race })}`}>Start again</PrivateLink></div>
            </form>
            {problem && <p className="plan-warning" role="status">{problem}</p>}
            {goals && turnout !== null && <section className="precinct-summary" aria-labelledby="goal-title">
              <h2 id="goal-title">What that asks for</h2>
              <p><strong>{fmtCount(goals.needed)}</strong> of the <strong>{fmtCount(turnout)}</strong> votes expected is {share(aim)}.{page.turnoutFrom && ` The number expected is from: ${page.turnoutFrom.replace(/^./, (letter) => letter.toLowerCase())}.`} {base.who === null ? `No primary is counted by precinct here, so every precinct gets the same share, and the votes expected follow where Harris’s voters live.` : `${base.who.replace(/^the /, "The ")} got ${Math.round(goals.past)}% here, so ${ahead < 0 ? `you can finish ${points(-ahead)} behind that and still get there` : `this takes ${points(ahead)} more than that`}.`}</p>
              <p>Half of the goal comes from <strong>{fmtCount(goals.half)}</strong> of {fmtCount(goals.rows.length)} {units}.</p>
              {base.spread >= 1 && <p className="seat-gap">{base.spread.toFixed(0)}% of those votes were counted for a wider area, such as early voting for a whole county. They are shared out over its {units} by the votes counted there.</p>}
            </section>}
            {goals && <>
              <div className="finder-count">
                <h2>{fmtCount(goals.rows.length)} {goals.rows.length === 1 ? unit : units}</h2>
                <div><a className="button" href={`${home}/goals/goals.csv${search()}`} download>Download all as CSV</a></div>
              </div>
              <div className="table-wrap" tabIndex={0} role="region" aria-label={`Vote goals by ${unit}`}>
                <table className="area-table precinct-table goals-table">
                  <thead><tr><th scope="col">{unit[0]!.toUpperCase() + unit.slice(1)}</th><th scope="col">Goal</th><th scope="col">Votes expected</th><th scope="col">Share needed</th>{base.who !== null && <th scope="col">{base.who.replace(/^the /, "The ")} got</th>}<th scope="col">Running total</th></tr></thead>
                  <tbody>{view.rows.map((row, index) => (
                    <tr key={`${row.area}-${row.name}-${index}`}>
                      <th scope="row">{row.name}{!row.name.startsWith(row.area) && <small>{row.area}</small>}</th>
                      <td><strong>{fmtCount(row.goal)}</strong></td><td>{fmtCount(Math.round(row.expected))}</td><td>{share(row.goalShare)}</td>{base.who !== null && <td>{share(row.pastShare)}</td>}<td>{share(row.running)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {view.pageCount > 1 && <nav className="pagination" aria-label="Goal pages">
                {view.page > 1 ? <PrivateLink className="button" href={`${home}/goals${search({ page: view.page - 1 })}`} rel="prev">← Previous 50</PrivateLink> : <span />}
                <p>{units[0]!.toUpperCase() + units.slice(1)} {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(goals.rows.length)}</p>
                {view.page < view.pageCount ? <PrivateLink className="button" href={`${home}/goals${search({ page: view.page + 1 })}`} rel="next">Next 50 →</PrivateLink> : <span />}
              </nav>}
            </>}
          </>
        )}
        {base && <section className="finder-reading" aria-labelledby="goals-reading">
          <h2 id="goals-reading">How to use this</h2>
          <ul>
            <li>Pick the result whose voters look most like yours. Try two of them: a {unit} near the top of both is a safe place to start.</li>
            <li>Give each team a few {units} and their goals. A goal counts everybody who votes for you there, including the ones nobody had to ask. <PrivateLink href={`/tools/campaign-math?seat=${encodeURIComponent(seat.id)}`}>Work out how many conversations that takes</PrivateLink>.</li>
            <li>The {units} keep their order: where that candidate was strong the share needed is higher, and where they were weak it is lower. Your own neighborhood and your own base will bend this, so correct it by hand in the download.</li>
            <li>Votes expected are spread as they were in that election. Lines move and new buildings fill up, so check the largest goals against the state’s voter list.</li>
          </ul>
          <p>{!october && <>{race === "primary" ? <PrivateLink href={`${home}/goals${search({ race: "general" })}`}>Split a goal for the general election instead</PrivateLink> : <PrivateLink href={`${home}/goals${search({ race: "primary" })}`}>Split a goal for the primary instead</PrivateLink>} · </>}<Link prefetch={false} href={`${home}/precincts`}>This district’s precincts by the 2024 general election</Link></p>
          <p className="seat-note">Your numbers are in this page’s address, so whoever you send it to sees them too. The visit tracker is off here.</p>
        </section>}
      </main>
    </Shell>
  );
}
