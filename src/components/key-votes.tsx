import Link from "next/link";

import { fmtDate } from "@/components/presentational";
import { CAST_WORDS, enoughVotes, VOTE_TOPICS, voteFindings, votePeersOf, VOTES_THROUGH, type KeyVote, type MemberVotes, type VoteCast } from "@/lib/key-votes";

/** A count as a bar and in words: "14 of 19". */
export const CountBar = ({ count, of }: { count: number; of: number }) => <><span className="money-bar" aria-hidden="true"><i style={{ width: `${of > 0 ? (100 * count) / of : 0}%` }} /></span><span className="vote-count">{count} of {of}</span></>;
export const wholeShare = (share: number): string => share > 0 && share < 1 ? "under 1%" : `${Math.round(share)}%`;
export const leftWord = (vote: KeyVote): string => vote.left === "y" ? "Yes" : "No";

const VoteTable = ({ row, rows, links, label }: { row: MemberVotes; rows: readonly VoteCast[]; links: boolean; label: string }) => (
  <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
    <table className="area-table vote-table">
      <thead><tr><th scope="col">Vote</th><th scope="col">{row.seat.holder}</th><th scope="col">The left</th></tr></thead>
      <tbody>{rows.map(({ vote, cast, left }) => (
        <tr key={vote.id}><th scope="row">{links ? <a href={vote.url}>{vote.name}</a> : vote.name}<small>{fmtDate(vote.date)}. {vote.did}</small></th><td className={left === false ? "vote-against" : undefined}>{CAST_WORDS[cast]}</td><td>{leftWord(vote)}</td></tr>
      ))}</tbody>
    </table>
  </div>
);

/** How the member of Congress who holds a seat voted. The votes against the left come first; the rest open on request, or are named in print. */
export function MemberVotesDetail({ row, links = true }: { row: MemberVotes; links?: boolean }) {
  const { seat, side, list } = row, peers = votePeersOf(row), shown = list.filter(({ cast }) => cast !== "-"), missed = list.length - shown.length, first = side === "R" ? shown : shown.filter(({ left }) => left !== true), rest = side === "R" ? [] : shown.filter(({ left }) => left === true), other = side === "D" ? "Republicans" : "Democrats";
  if (shown.length === 0) return <p className="seat-gap">{seat.holder} joined too late for any of the votes Left Field follows.</p>;
  return (
    <div className="member-votes">
      {side === "D" ? voteFindings(row).map((line) => <p key={line} className="seat-say">{line}</p>)
        : enoughVotes(row) && <p className="seat-say">On {peers.votes} votes about health care, wages, unions, tariffs and Iran, {seat.holder} {row.against === row.counted ? "voted against the left every time" : `sided with the left on ${row.counted - row.against}`}.</p>}
      {first.length > 0 && <VoteTable row={row} rows={first} links={links} label={`How ${seat.holder} voted`} />}
      {rest.length > 0 && (links
        ? <details><summary>{rest.length === 1 ? "The vote" : `The ${rest.length} votes`} with the left</summary><VoteTable row={row} rows={rest} links={links} label={`Votes where ${seat.holder} was with the left`} /></details>
        : <p>With the left: {rest.map(({ vote }) => vote.name).join("; ")}.</p>)}
      <p className="seat-note">{missed > 0 && `${seat.holder} was not in office for ${missed} more. `}Left Field chose these votes. “The left” is how {seat.chamber === "house" ? "Alexandria Ocasio-Cortez, Rashida Tlaib and five allies" : "Bernie Sanders, Elizabeth Warren, Edward Markey and Jeff Merkley"} voted: on each one, all of them who voted were on the same side.{row.crossedShare !== null && (side === "R" || voteFindings(row).length < 2) && ` Across every party-line vote of this Congress through ${fmtDate(VOTES_THROUGH)}, ${seat.holder} sided with most ${other} ${wholeShare(row.crossedShare)} of the time.`}{links && <> <Link prefetch={false} href="/votes">Every member and every vote</Link></>}</p>
    </div>
  );
}

export const topicName = (vote: KeyVote): string => VOTE_TOPICS[vote.topic];
