import type { Metadata } from "next";
import Link from "next/link";

import { fmtCount, Shell } from "@/components/presentational";
import { issueResults, type IssueResult } from "@/lib/issue-results";
import { seatQuerySearch } from "@/lib/seat-finder";
import { pageMetadata } from "@/lib/seo";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";
import { QUESTION_TOPICS, type QuestionTopic } from "@/rapid-acquisition/ballot-questions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/issues", "Issues voters decided", "55 statewide ballot questions from 2022 and 2024 on wages, housing, health care, abortion and more, counted in each legislative seat beside the vote for president.");

const percent = (value: number): string => `${value.toFixed(1)}%`;
const seatsLink = (row: IssueResult, more: Parameters<typeof seatQuerySearch>[0] = {}): string => `/find${seatQuerySearch({ state: row.question.stateCode, ...(row.placed ? { chamber: row.placed.chamber } : {}), issue: row.question.id, sort: "issue", ...more })}`;
const ahead = (points: number): string => Math.abs(points) < 0.5 ? "Level with Harris" : `${Math.abs(points).toFixed(0)} points ${points > 0 ? "ahead of" : "behind"} Harris`;

function Question({ row }: { row: IssueResult }) {
  const { question, statewideShare, placed } = row;
  return (
    <li id={question.id}>
      <div className="issue-what">
        <p><strong>{US_STATE_NAMES[question.stateCode]}, {question.year}.</strong> {question.yesMeant}.</p>
        <small>{question.name}</small>
      </div>
      <div className="issue-share">
        <p><strong>{percent(statewideShare)}</strong> voted {question.stand}</p>
        <div className="issue-bar" aria-hidden="true"><i style={{ width: `${statewideShare}%` }} /><b style={{ left: "50%" }} /></div>
      </div>
      <div className="issue-seats">
        {placed ? (
          <>
            <p>Won in <strong>{fmtCount(placed.wonBy)}</strong> of {fmtCount(placed.seats)} {placed.chamber === "state_house" ? "lower-house" : "legislative"} seats. Harris carried {fmtCount(placed.harris)}.</p>
            <small>{placed.aheadOfHarris !== null && <>{ahead(placed.aheadOfHarris)} in the middle seat. </>}<Link prefetch={false} href={seatsLink(row)}>See the seats</Link>{placed.republicanHeld > 0 && <>, or <Link prefetch={false} href={seatsLink(row, { party: "R", support: 50 })}>the {fmtCount(placed.republicanHeld)} held by Republicans where it won</Link></>}</small>
          </>
        ) : <p className="seat-gap">The state’s precincts cannot be placed in its legislative districts. <Link prefetch={false} href={seatsLink(row)}>U.S. House districts</Link></p>}
      </div>
    </li>
  );
}

export default function Issues() {
  const rows = issueResults(), topics = Object.keys(QUESTION_TOPICS) as QuestionTopic[];
  const furthest = [...rows].filter((row) => row.placed?.aheadOfHarris != null && row.statewideShare > 50).sort((left, right) => right.placed!.aheadOfHarris! - left.placed!.aheadOfHarris!).slice(0, 6);
  return (
    <Shell>
      <main id="content" className="page issues-page">
        <header className="tool-hero">
          <p className="eyebrow">{fmtCount(rows.length)} BALLOT QUESTIONS · {new Set(rows.map((row) => row.question.stateCode)).size} STATES</p>
          <h1>Issues voters decided</h1>
          <p className="lede">Statewide votes on wages, housing, health care, abortion and more, counted again in each district. They show where an issue is more popular than the party that carries it.</p>
        </header>
        <section className="issues-ahead" aria-labelledby="ahead-title">
          <h2 id="ahead-title">Furthest ahead of the party</h2>
          <ol>
            {furthest.map((row) => (
              <li key={row.question.id}>
                <a href={`#${row.question.id}`}><strong>+{Math.round(row.placed!.aheadOfHarris!)}</strong> <span>{row.question.stand.replace(/^(for|to|against) /, (word) => word.charAt(0).toUpperCase() + word.slice(1))}</span></a>
                <small>{US_STATE_NAMES[row.question.stateCode]}, {row.question.year}. Trump carried {fmtCount(row.placed!.crossover)} of the {fmtCount(row.placed!.wonBy)} seats it won.</small>
              </li>
            ))}
          </ol>
          <p className="seat-note">Points ahead of Harris’s 2024 share in the middle legislative seat of the state.</p>
        </section>
        {topics.map((topic) => {
          const list = rows.filter((row) => row.question.topic === topic).sort((left, right) => right.statewideShare - left.statewideShare);
          return (
            <section key={topic} className="issue-topic" aria-labelledby={`topic-${topic}`}>
              <h2 id={`topic-${topic}`}>{QUESTION_TOPICS[topic]}</h2>
              <ul>{list.map((row) => <Question key={row.question.id} row={row} />)}</ul>
            </section>
          );
        })}
        <section className="finder-reading" aria-labelledby="issues-reading">
          <h2 id="issues-reading">How to read this</h2>
          <ul>
            <li>These are counted votes, not a poll. The share is always for the left’s side of the question, whether that was yes or no.</li>
            <li>A vote for a measure is not a vote for a candidate who backs it. Wording, spending and who turned out all moved these results, so compare a district with its own state first.</li>
            <li>Questions from 2022 were decided by a smaller electorate than the one that chose a president in 2024, so their gap with Harris mixes two different turnouts.</li>
            <li>Seats are left out where too many precincts are shared between districts to place their votes. <Link prefetch={false} href="/methodology#district-votes">How votes are placed in districts</Link></li>
            <li>Left Field chose the questions and decided which side counts as the left’s. <Link prefetch={false} href="/corrections">Tell us if one is wrong or missing</Link>.</li>
          </ul>
        </section>
      </main>
    </Shell>
  );
}
