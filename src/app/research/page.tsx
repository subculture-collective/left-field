import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { fmtCount, Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { filingCalendar } from "@/lib/filing-calendar";
import { issueResults } from "@/lib/issue-results";
import { outsideRaces } from "@/lib/outside-money";
import { seatFacts } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/research", "Seat research", "Research on one seat, a shortlist for your area, a vote plan or a district poll, done with you by the people who publish Left Field. Every claim comes with its source.");

/** Each job answers one question a group has to settle, and each can be started without hiring anyone. */
const JOBS: readonly Readonly<{ title: string; asks: string; what: ReactNode; gives: readonly string[]; self: ReactNode }>[] = [
  { title: "A shortlist for your area", asks: "Where should we run?", what: "Every seat your members vote for, held against the things you care about and cut to a few worth a closer look.", gives: ["Three to five seats, with the case against each one", "The seats you should leave alone, and why", "Filing days in order"], self: <><Link href="/shortlist">sort your area</Link>, then ask the people who live there</> },
  { title: "A seat brief", asks: "Should we run for this one?", what: "The printed brief with the hard parts done: who ran before and what they learned, the holder’s record and backers, and the groups that could knock doors.", gives: ["A yes, no or not yet, with the main reason", "What would change the answer", "A source beside each claim"], self: <Link href="/tools/brief">start a brief</Link> },
  { title: "The opposition and its money", asks: "What are we up against?", what: "Who pays the member, which groups spend in primaries like this one and who funds them, how late they arrive, and what the people who won against that had in common.", gives: ["The groups most likely to turn up, and on which side", "What earlier challengers raised, and when", "What to have ready for the last four weeks"], self: <><Link href="/member-money">see who pays the member</Link>, <Link href="/outside-money">who spends</Link> and <Link href="/endorsements">whose endorsement goes with winning</Link></> },
  { title: "A vote plan", asks: "What would winning take?", what: "The number of votes, conversations, volunteers and dollars, worked from the seat’s own turnout and your own contact rates.", gives: ["A week-by-week plan you can check against", "Which precincts to walk, in order", "What breaks it first"], self: <PrivateLink href="/tools/campaign-math">count the votes</PrivateLink> },
  { title: "A district poll", asks: "What do people here want?", what: "A small poll your members can carry out: the sample plan, neutral questions, the weighting and an honest reading of the answers.", gives: ["Questions tested for leading words", "Results checked against how the district has voted", "A methods statement you can publish"], self: <PrivateLink href="/tools/polling">open the poll kit</PrivateLink> },
];

const STEPS: readonly (readonly [string, string])[] = [
  ["Write first", "Say which seat or area, what you have to decide and by what date."],
  ["Agree on paper", "The questions, the date, the cost and how you will be named are settled in writing before any work starts."],
  ["Read a draft", "It says what was found, what was not and where each fact comes from. You say what is unclear or wrong."],
  ["Decide", "You keep the report and the working file behind it."],
];

export default function Research() {
  const seats = seatFacts(), basis = [[seats.length, "seats in Congress, governorships and legislatures"], [seats.filter(({ primary }) => primary !== null).length, "of them with the holder’s last primary"], [issueResults().filter(({ placed }) => placed !== null).length, "ballot questions counted by district"], [outsideRaces().length, "contested House primaries with what outside groups spent"], [filingCalendar().length, "filing deadlines for 2027 and 2028"]] as const;
  return (
    <Shell>
      <main id="content" className="page tools-page">
        <header className="tool-hero">
          <p className="eyebrow">SEAT RESEARCH</p>
          <h1>Work out where to run, and what it takes</h1>
          <p className="lede">Everything on this site is free. If your chapter, union or campaign wants someone to do the digging with you, the people who publish it can be hired.</p>
        </header>
        <section className="research-example" aria-labelledby="example-title">
          <div>
            <h2 id="example-title">Read a finished brief first</h2>
            <p>One seat in Cambridge, Massachusetts, worked through to an answer: the votes it takes, what voters there want, the member’s record, the money and who would do the work.</p>
            <Link className="button" href="/research/example">Read the example brief</Link>
          </div>
          <blockquote>
            <p><strong>Should we run here? Yes, if two things are settled by the autumn of 2027. If they are not, no.</strong></p>
            <p>A challenger has come within 41 votes and then 561. The district agrees with that challenger on the main issue. But when more people voted in 2026, most of the new votes went to the member.</p>
            <cite>From the brief on the Massachusetts House, 25th Middlesex, December 2026. Nobody asked for it or paid for it.</cite>
          </blockquote>
        </section>
        <ol className="tool-steps">
          {JOBS.map((job) => (
            <li key={job.title}>
              <div><h2>{job.title}</h2><p className="research-asks">{job.asks}</p><p>{job.what}</p></div>
              <div><ul>{job.gives.map((item) => <li key={item}>{item}</li>)}</ul><p className="seat-note">To do it yourself, {job.self}.</p></div>
            </li>
          ))}
        </ol>
        <section className="record-section" aria-labelledby="how-title">
          <h2 id="how-title">How it goes</h2>
          <ol className="research-steps">{STEPS.map(([title, what]) => <li key={title}><strong>{title}</strong><p>{what}</p></li>)}</ol>
          <p><a className="button" href="mailto:info@subcult.tv?subject=Seat%20research">Write to info@subcult.tv</a></p>
        </section>
        <section className="record-section" aria-labelledby="basis-title">
          <h2 id="basis-title">What it starts from</h2>
          <dl className="research-basis">{basis.map(([count, what]) => <div key={what}><dt>{fmtCount(count)}</dt><dd>{what}</dd></div>)}</dl>
          <p className="seat-note">All of it is public, with <Link href="/sources">every source listed</Link>. The <Link href="/outcomes">2026 results</Link> show how the index’s seats turned out, misses included.</p>
        </section>
        <section className="finder-reading" aria-labelledby="limits-title">
          <h2 id="limits-title">What it does not include</h2>
          <ul>
            <li>A forecast. Research can say what winning takes and what is known. It cannot say who will win.</li>
            <li>A better score. A client cannot buy a rank, a change to the method or the removal of a fact.</li>
            <li>Voter files, or the names of voters or donors. Your campaign gets those from the state or from its own vendor.</li>
            <li>Legal advice on filing, campaign finance or coordination. A campaign needs its own lawyer or treasurer for that.</li>
          </ul>
          <p>Every paying client is named on this site, with the seats and dates. Nobody has hired SUBCULT for this yet. <Link href="/about#paid-research">The full rules</Link>.</p>
        </section>
      </main>
    </Shell>
  );
}
