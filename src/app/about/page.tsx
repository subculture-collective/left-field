import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LeftFieldMark, Shell, fmtCount, fmtDate } from "@/components/presentational";
import { getDefaultPriorityRepository } from "@/lib/priority-index-store";

export const metadata: Metadata = pageMetadata("/about", "About", "Who publishes Left Field, what the index covers, how to read a score, and what the site does and does not collect.");

export default function About() {
  const repo = getDefaultPriorityRepository();
  const model = repo.getModelRelease();
  const seats = repo.getBriefs().length;
  return (
    <Shell>
      <main id="content" className="page prose about-page">
        <figure className="about-banner">
          <Image
            src="/brand/left-field-hero.svg"
            width={1600}
            height={1000}
            unoptimized
            priority
            alt="Left Field, by SUBCULT. Where the field bends. A research priority, not a forecast."
          />
        </figure>
        <p className="eyebrow">ABOUT</p>
        <h1>Who publishes this</h1>
        <p className="lede">
          Left Field is published by SUBCULT and is part of the{" "}
          <a href="https://subcult.tv">subcult.tv</a> network.
        </p>
        <dl className="about-facts" aria-label="Current index">
          <div>
            <dt>Index model</dt>
            <dd>{model.version}</dd>
          </div>
          <div>
            <dt>Published</dt>
            <dd>{fmtDate(model.publishedAt)}</dd>
          </div>
          <div>
            <dt>Seats scored</dt>
            <dd>{fmtCount(seats)}</dd>
          </div>
        </dl>

        <section className="record-section">
          <h2>What it is</h2>
          <p>
            Research on seats in Congress, governorships, and state
            legislatures. The <Link href="/priorities">Priority index</Link> scores each
            seat from public election, geography, and campaign-finance records,
            and every score shows the inputs behind it.
          </p>
          <p>
            Each seat also has a page with its past votes, the people who live
            there, the counties and cities it covers, how it voted on ballot
            questions, and its filing deadline.{" "}
            <Link href="/find">Find a seat</Link> starts from a place or filters
            every seat by those facts, <Link href="/issues">Issues</Link> compares ballot questions
            with the vote for president, and the{" "}
            <Link href="/tools">planning tools</Link> work out votes to win, a
            budget, and a poll. One of those facts can change a score: where a
            party had no candidate for a legislative seat, the district’s vote
            for president stands in for that race.
          </p>
        </section>

        <section className="record-section">
          <h2>How to read a score</h2>
          <dl>
            <dt>A score is a research priority</dt>
            <dd>
              It orders where investigation may be most useful. It is not a
              forecast, a poll, or an endorsement.
            </dd>
            <dt>Evidence varies by seat</dt>
            <dd>
              Each seat says how many inputs were measured. An input with no
              retained data reads “Not in this score” and is never counted as
              zero.
            </dd>
            <dt>Ties are shown as ties</dt>
            <dd>
              Seats with the same score share one rank. Seats scored on a
              single input often tie, so the index opens on seats with two or
              more.
            </dd>
          </dl>
          <p>
            The <Link href="/methodology">Method</Link> page gives the formulas
            and limits. The <Link href="/sources">source ledger</Link> lists
            what is retained and what is missing.
          </p>
        </section>

        <section className="record-section" id="paid-research">
          <h2>Who can pay for research</h2>
          <dl>
            <dt>The index is free</dt>
            <dd>
              Anyone can read it. Nobody pays to be in it, to be left out of
              it, or to be ranked higher or lower.
            </dd>
            <dt>Who SUBCULT may work for</dt>
            <dd>
              Campaigns, party committees, unions, and advocacy groups can hire
              SUBCULT to research seats. Nobody has done so yet.{" "}
              <Link href="/research">What the work is</Link>.
            </dd>
            <dt>What a client cannot buy</dt>
            <dd>
              A score, a rank, a change to the method, or the removal of a seat
              or a fact. Every seat on the same route is scored with the same
              published formula.
            </dd>
            <dt>How clients are named</dt>
            <dd>
              This page will name every paying client, the seats or states
              researched, and the dates of the work. SUBCULT does not take a
              client who will not be named here.
            </dd>
            <dt>No endorsement</dt>
            <dd>
              Doing research for a client does not endorse it. Nothing on this
              site is an endorsement by the Democratic Socialists of America or
              by any other organization.
            </dd>
          </dl>
        </section>

        <section className="record-section">
          <h2>What the site collects</h2>
          <dl>
            <dt>Accounts and tracking</dt>
            <dd>
              There are no accounts, no advertising, and no third-party
              scripts. The site does not profile voters.
            </dd>
            <dt>Visit records</dt>
            <dd>
              The edge adds Rybbit, a self-hosted tracker served from this
              domain. It records page addresses, the referring site,
              approximate location, browser and device, clicks,
              copied text, and page speed and errors. It records visits even
              when a browser sends Do Not Track or Global Privacy Control, but
              nothing on the address lookup, corrections, campaign math, vote goals, poll
              kit and seat brief pages.
            </dd>
            <dt>Address lookup</dt>
            <dd>
              Off unless a deployment has passed privacy review. The{" "}
              <Link prefetch={false} href="/lookup">lookup page</Link> states
              its current status.
            </dd>
            <dt>Corrections</dt>
            <dd>
              Correction intake follows the same rule. The{" "}
              <Link prefetch={false} href="/corrections">corrections page</Link>{" "}
              states whether reports are being accepted.
            </dd>
          </dl>
        </section>

        <section className="record-section">
          <h2>The mark</h2>
          <div className="about-mark">
            <LeftFieldMark size={72} />
            <p>
              The LF mark sets an L and an F on one baseline, with a rust
              square where they meet. The square is not a ballot, a result, or
              a certification symbol, and a seat&apos;s rank does not imply
              an endorsement by any organization.
            </p>
          </div>
        </section>

        <section className="record-section">
          <h2>Contact</h2>
          <p>
            Write to <a href="mailto:info@subcult.tv">info@subcult.tv</a>, or
            reach the publisher through{" "}
            <a href="https://subcult.tv">subcult.tv</a>. To report an error in
            a published record, use the link at the end of that seat record.
          </p>
        </section>
      </main>
    </Shell>
  );
}
