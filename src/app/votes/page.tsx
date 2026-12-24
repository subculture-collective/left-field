import type { Metadata } from "next";
import Link from "next/link";

import { CountBar, leftWord, topicName, wholeShare } from "@/components/key-votes";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { CAST_WORDS, castOn, enoughVotes, KEY_VOTES, LEFT_MEMBERS, membersVotes, VOTE_TOPICS, votePeers, VOTES_THROUGH, type KeyVote, type MemberVotes } from "@/lib/key-votes";
import { findVotes, parseVoteQuery, VOTE_PARTIES, VOTE_SEATS, VOTE_SIDES, VOTE_SORTS, VOTE_STATES, voteFor, voteQuerySearch } from "@/lib/key-votes-view";
import { paginate } from "@/lib/priority-index-view";
import { listed, presidentWords } from "@/lib/seat-words";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/votes", "How members of Congress vote", "Which Democrats voted with the left and which did not, on Israel, ICE, crypto, unions, police and budgets, and how often each member sides with the other party.");

const SAFE = 20;
const Member = ({ row }: { row: MemberVotes }) => <><Link prefetch={false} href={`/priorities/${encodeURIComponent(row.seat.id)}`}>{row.seat.holder}</Link><small>{row.seat.party === "Other" ? "Ind." : row.seat.party[0]}, {row.seat.label}</small></>;
const listHref = (query: Parameters<typeof voteQuerySearch>[0]): string => `/votes${voteQuerySearch(query)}#list`;

function VoteRows({ votes }: { votes: readonly KeyVote[] }) {
  return votes.map((vote) => {
    const [yes, no] = vote.counts[vote.of], withLeft = vote.left === "y" ? yes : no;
    return <tr key={vote.id}><th scope="row"><Link prefetch={false} href={listHref({ vote: vote.id })}>{vote.name}</Link><small>{fmtDate(vote.date)}. {vote.did}</small></th><td>{leftWord(vote)}</td><td className="vote-bar"><CountBar count={withLeft} of={yes + no} /></td></tr>;
  });
}
function VoteList({ chamber, of, title }: { chamber: "house" | "senate"; of: "D" | "R"; title: string }) {
  const votes = KEY_VOTES.filter((vote) => vote.chamber === chamber && vote.of === of), topics = Object.keys(VOTE_TOPICS) as (keyof typeof VOTE_TOPICS)[];
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={title}>
      <table className="area-table vote-table">
        <thead><tr><th scope="col">{title}</th><th scope="col">The left voted</th><th scope="col">{of === "D" ? "Democrats" : "Republicans"} on that side</th></tr></thead>
        {of === "R" ? <tbody><VoteRows votes={votes} /></tbody> : topics.filter((topic) => votes.some((vote) => vote.topic === topic)).map((topic) => <tbody key={topic}><tr className="vote-topic"><th scope="rowgroup" colSpan={3}>{VOTE_TOPICS[topic]}</th></tr><VoteRows votes={votes.filter((vote) => vote.topic === topic)} /></tbody>)}
      </table>
    </div>
  );
}

export default async function VotesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = parseVoteQuery(params), found = findVotes(query), search = voteQuerySearch(query), view = paginate(found, typeof params.page === "string" ? params.page : ""), vote = voteFor(query.vote), republicans = query.party === "R";
  const peers = votePeers(), house = peers[0]!, senate = peers[1]!, safe = membersVotes().filter((row) => row.side === "D" && enoughVotes(row) && (row.seat.president?.margin ?? 0) >= SAFE && row.against > (row.seat.chamber === "house" ? house : senate).against).sort((left, right) => right.against / right.counted - left.against / left.counted || right.seat.president!.margin - left.seat.president!.margin);
  const always = membersVotes().filter((row) => row.side === "D" && enoughVotes(row) && row.against === 0).length;
  return (
    <Shell>
      <main id="content" className="page calendar-page money-page votes-page">
        <header className="tool-hero">
          <p className="eyebrow">{KEY_VOTES.length} VOTES IN CONGRESS · THROUGH {fmtDate(VOTES_THROUGH).toUpperCase()}</p>
          <h1>How they vote</h1>
          <p className="lede">Weapons for Israel, money for ICE, rules for crypto: these votes split Democrats. The middle House Democrat voted against the left on {house.against} of {house.votes} of them, and {fmtCount(always)} Democrats never did. Find where your member stood.</p>
        </header>

        <section className="record-section" aria-labelledby="vt-safe">
          <h2 id="vt-safe">Safe seats, other side</h2>
          <p>{fmtCount(safe.length)} Democrats hold seats Harris won by {SAFE} points or more and voted against the left more often than the middle Democrat in their chamber. Their voters would keep a Democrat whoever won the primary.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Democrats in safe seats who voted against the left most often">
            <table className="area-table money-figures vote-safe">
              <thead><tr><th scope="col">Member</th><th scope="col">2024 vote</th><th scope="col">Against the left</th><th scope="col">With most Republicans</th></tr></thead>
              <tbody>{safe.slice(0, 15).map((row) => <tr key={row.id}><th scope="row"><Member row={row} /></th><td>{presidentWords(row.seat.president!)}</td><td className="vote-bar"><CountBar count={row.against} of={row.counted} /></td><td>{row.crossedShare === null ? "—" : wholeShare(row.crossedShare)}</td></tr>)}</tbody>
            </table>
          </div>
          <p><Link prefetch={false} href={listHref({ seats: "harris20" })}>Every Democrat in a seat Harris won by {SAFE} or more</Link></p>
        </section>

        <section className="record-section" aria-labelledby="vt-votes">
          <h2 id="vt-votes">The votes that split Democrats</h2>
          <p>Choose a vote to see how each member voted.</p>
          <div className="vote-lists">
            <VoteList chamber="house" of="D" title="House" />
            <VoteList chamber="senate" of="D" title="Senate" />
          </div>
        </section>

        <section className="record-section" aria-labelledby="vt-republicans">
          <h2 id="vt-republicans">Votes to raise with a Republican</h2>
          <p>Almost every Democrat was on the left’s side of these. A few Republicans joined them.</p>
          <div className="vote-lists">
            <VoteList chamber="house" of="R" title="House" />
            <VoteList chamber="senate" of="R" title="Senate" />
          </div>
        </section>

        <section className="record-section" aria-labelledby="list">
          <h2 id="list">{vote ? vote.name : "Every member"}</h2>
          {vote && <div className="vote-one"><p>{vote.chamber === "house" ? "House" : "Senate"}, {fmtDate(vote.date)}. {vote.did} The left voted {leftWord(vote).toLowerCase()}.</p><p>{(["D", "R"] as const).map((party) => `${party === "D" ? "Democrats" : "Republicans"}: ${vote.counts[party][0]} yes, ${vote.counts[party][1]} no${vote.counts[party][2] > 0 ? `, ${vote.counts[party][2]} present` : ""}`).join(". ")}. <a href={vote.url}>The official record</a></p></div>}
          <form key={search} className="finder-filters" method="get" action="/votes#list">
            <label>Vote<select name="vote" defaultValue={query.vote}><option value="">Any of these votes</option>{(["house", "senate"] as const).map((chamber) => <optgroup key={chamber} label={chamber === "house" ? "House" : "Senate"}>{KEY_VOTES.filter((one) => one.chamber === chamber).map((one) => <option key={one.id} value={one.id}>{topicName(one)}: {one.name}</option>)}</optgroup>)}</select></label>
            <label>How they voted<select name="side" defaultValue={query.side}><option value="">{vote ? "Any way" : "Choose a vote first"}</option>{Object.entries(VOTE_SIDES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
            {!vote && <label>Party<select name="party" defaultValue={query.party}>{Object.entries(VOTE_PARTIES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>}
            {!vote && <label>Chamber<select name="chamber" defaultValue={query.chamber}><option value="">Both chambers</option><option value="house">House</option><option value="senate">Senate</option></select></label>}
            <label>State<select name="state" defaultValue={query.state}><option value="">All states</option>{VOTE_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
            <label>2024 vote<select name="seats" defaultValue={query.seats}><option value="">Any seat</option>{Object.entries(VOTE_SEATS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
            <label>Order<select name="sort" defaultValue={query.sort}><option value="">{republicans ? VOTE_SORTS.with : VOTE_SORTS.against}</option>{Object.entries(VOTE_SORTS).filter(([value]) => value !== (republicans ? "with" : "against")).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
            <div className="finder-actions"><button>Show members</button><Link prefetch={false} href="/votes#list">Clear</Link></div>
          </form>
          <div className="finder-count">
            <h3>{fmtCount(found.length)} {found.length === 1 ? "member" : "members"}</h3>
            {found.length > 0 && <div><a className="button" href={`/votes/votes.csv${search}`} download>Download as CSV</a></div>}
          </div>
          {found.length > 0 ? <>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Members and how they voted">
              <table className="calendar-table money-table vote-members">
                <thead><tr><th scope="col">Member</th>{vote && <th scope="col">On this vote</th>}<th scope="col">2024 vote</th><th scope="col">{republicans ? "With the left" : "Against the left"}</th><th scope="col">With most {republicans ? "Democrats" : "Republicans"}</th></tr></thead>
                <tbody>{view.rows.map((row) => {
                  const cast = vote && castOn(row, vote.id);
                  return (
                    <tr key={row.id}>
                      <th scope="row"><Member row={row} /></th>
                      {vote && <td data-label="On this vote" className={cast?.left === false ? "vote-against" : undefined}>{cast ? CAST_WORDS[cast.cast] : "—"}</td>}
                      <td data-label="2024 vote">{row.seat.president ? presidentWords(row.seat.president) : "—"}</td>
                      <td data-label={republicans ? "With the left" : "Against the left"} className="vote-bar">{row.counted > 0 ? <CountBar count={republicans ? row.counted - row.against : row.against} of={row.counted} /> : "None yet"}</td>
                      <td data-label={`With most ${republicans ? "Democrats" : "Republicans"}`}>{row.crossedShare === null ? "—" : wholeShare(row.crossedShare)}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            {view.pageCount > 1 && <nav className="pagination" aria-label="Member pages">
              {view.page > 1 ? <Link prefetch={false} className="button" href={`/votes${voteQuerySearch(query, view.page - 1)}#list`} rel="prev">← Previous 50</Link> : <span />}
              <p>Members {fmtCount(view.first)}–{fmtCount(view.last)} of {fmtCount(found.length)}</p>
              {view.page < view.pageCount ? <Link prefetch={false} className="button" href={`/votes${voteQuerySearch(query, view.page + 1)}#list`} rel="next">Next 50 →</Link> : <span />}
            </nav>}
          </> : <p className="seat-gap">No member here matches.</p>}
        </section>

        <section className="finder-reading" aria-labelledby="vt-reading">
          <h2 id="vt-reading">How to read this</h2>
          <ul>
            <li>Left Field chose the votes. Each one either split Democrats or told Republicans apart, on a subject campaigns argue about. Another list would give other counts, so read the votes and not only the number.</li>
            <li>“The left” is how a few members voted. In the House they are {listed(LEFT_MEMBERS.house)}. In the Senate they are {listed(LEFT_MEMBERS.senate)}. On every vote here, all of them who voted were on the same side.</li>
            <li>Missing a vote and voting “present” count on neither side. “14 of 19” means 14 of the 19 where the member voted yes or no.</li>
            <li>“With most Republicans” covers every vote of this Congress where most Democrats voted one way and most Republicans the other. Most of those are close to unanimous within each party, so a few points matter.</li>
            <li>A yes on a large bill can mean many things. The military and budget bills hold hundreds of provisions, and members give different reasons for the same vote. Ask, or read what they said, before you print it.</li>
            <li>Roll calls come from the House Clerk and the Senate, collected by <a href="https://voteview.com/">Voteview</a> at UCLA, through {fmtDate(VOTES_THROUGH)}. Members who take office on January 3, 2027 have no votes yet.</li>
            <li>For bills that never got a vote, see <Link href="/congress">what each member has signed</Link>. For who funds them, see <Link href="/member-money">who pays for Congress</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
