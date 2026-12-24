import type { Metadata } from "next";
import Link from "next/link";

import { NewsList } from "@/components/news-list";
import { fmtCount, fmtDate, Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { leavingCongress } from "@/lib/congress-record";
import { closingNext, homeFindings } from "@/lib/home";
import { formatPartisanMargin } from "@/lib/house-priority-index";
import { getDefaultPriorityRepository } from "@/lib/priority-index-store";
import { holderPartyName, measuredInputs, DEFAULT_MINIMUM_INPUTS } from "@/lib/priority-index-view";
import { seatFacts, seatFactsFor } from "@/lib/seat-facts";
import { pageMetadata } from "@/lib/seo";
import { findNews, latest } from "@/lib/whats-new";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata("/", "Election seat research", "Find a seat worth running for, see what it takes to win it and file on time. Congress, governorships and state legislatures, with the sources listed.");

type Tool = Readonly<{ href: string; name: string; what: string; isPrivate?: true }>;
const WORK: readonly Readonly<{ title: string; tools: readonly Tool[] }>[] = [
  { title: "Choose a seat", tools: [
    { href: "/shortlist", name: "Sort your area", what: "Where to look first, and what to leave alone" },
    { href: "/find", name: "Find a seat", what: "Filter every seat by its results, voters and holder" },
    { href: "/states", name: "Read a state", what: "Offices, primaries, issues and rules on one page" },
    { href: "/2027", name: "Run in 2027", what: "Every state, special and city race still open to file" },
    { href: "/open-seats", name: "Open seats", what: "Term limits and people who are leaving" },
    { href: "/may-open", name: "Seats that may open", what: "Which House Democrats tend to leave, and when" },
    { href: "/close-primaries", name: "Close primaries", what: "Safe legislative seats won with under 60%" },
    { href: "/new-members", name: "New members", what: "How each one won, and on whose money" },
    { href: "/map", name: "Map", what: "House, Senate and legislative districts" },
    { href: "/compare", name: "Compare seats", what: "Up to four, side by side" },
  ] },
  { title: "Know who holds it", tools: [
    { href: "/congress", name: "Bills they signed", what: "Twenty bills, member by member" },
    { href: "/votes", name: "How they vote", what: "Israel, ICE, crypto and labor, member by member" },
    { href: "/member-money", name: "Who pays them", what: "Small donors, industries and AIPAC" },
    { href: "/in-the-news", name: "In the news", what: "Who is under investigation, leaving or getting noticed" },
    { href: "/outside-money", name: "Who else will spend", what: "Outside groups and the people behind them" },
    { href: "/issues", name: "What voters decided", what: "Ballot questions counted by district" },
    { href: "/primary-votes", name: "Whom its Democrats chose", what: "Mamdani, Markey, Flanagan and Platner, by district" },
    { href: "/unions", name: "Who organizes there", what: "Union elections by district" },
  ] },
  { title: "Plan the run", tools: [
    { href: "/tools/campaign-math", name: "Votes to win", what: "Conversations, volunteers and money", isPrivate: true },
    { href: "/tools/precincts", name: "Where to knock", what: "A district’s precincts in order" },
    { href: "/tools/goals", name: "Vote goals", what: "Your votes to win, precinct by precinct" },
    { href: "/tools/polling", name: "Poll the district", what: "Sample, questions, weights and methods", isPrivate: true },
    { href: "/open-seat-primaries", name: "Win an open House seat", what: "What winners paid, and when the left’s won" },
    { href: "/legislative-costs", name: "Set a budget", what: "What legislative primaries cost in Massachusetts" },
    { href: "/endorsements", name: "Whom to ask first", what: "Whose endorsement goes with winning" },
    { href: "/tools/brief", name: "Write the brief", what: "A few printed pages for the people who decide" },
    { href: "/ballot-access", name: "Get on the ballot", what: "Fees and signatures in every state" },
    { href: "/calendar", name: "File on time", what: "Every state’s 2027 and 2028 deadlines" },
  ] },
];

export default function Home() {
  const seats = seatFacts(), news = latest(findNews({ state: "", kind: "" }).filter(({ kind }) => kind !== "registered"), 5), closing = closingNext(new Date()), top = getDefaultPriorityRepository().getBriefs().filter((row) => { const seat = seatFactsFor(row.seatCycleId); return measuredInputs(row) >= DEFAULT_MINIMUM_INPUTS && !(seat && leavingCongress(seat)); }).slice(0, 5);
  return (
    <Shell>
      <main id="content" className="page home-page">
        <header className="tool-hero">
          <h1>Where the field bends.</h1>
          <p className="lede">Find a seat worth running for, see what it takes to win it, and file on time. Left Field covers {fmtCount(seats.length)} seats in Congress, the governorships and the state legislatures, and lists its sources.</p>
        </header>

        <section className="finder-place" aria-labelledby="place-title">
          <form className="tool-start" method="get" action="/shortlist">
            <h2 id="place-title"><label htmlFor="place">Start from your area</label></h2>
            <span><input id="place" name="place" placeholder="County, city or town" autoComplete="off" /><button className="button">Sort its seats</button></span>
            <small>Every seat its residents vote for, from the legislature to Congress: which to look at first, which to leave alone, and why.</small>
          </form>
        </section>

        {closing.length > 0 && <section className="calendar-next" aria-labelledby="closing-title">
          <h2 id="closing-title">Next filing deadlines</h2>
          <ol>{closing.map(({ date, days, name, what, href }) => <li key={href}><Link prefetch={false} href={href}><strong>{days}</strong> <span>{days === 1 ? "day" : "days"}</span> {name}</Link><small>{what}. File by {fmtDate(date)}.</small></li>)}</ol>
          <p className="spaced-link">All of them: <Link href="/special-elections">special elections</Link>, <Link href="/cities">city elections</Link>, <Link href="/calendar">state and federal primaries</Link>.</p>
        </section>}

        {news.length > 0 && <section className="home-news" aria-labelledby="news-title">
          <h2 id="news-title">Latest</h2>
          <NewsList items={news} />
          <p className="spaced-link"><Link href="/new">Everything new, state by state</Link></p>
        </section>}

        <section className="home-findings" aria-labelledby="findings-title">
          <h2 id="findings-title">What the records show</h2>
          <ul>{homeFindings().map(({ figure, says, href, more }) => <li key={href}><p><strong>{figure}</strong> {says}</p><Link prefetch={false} href={href}>{more}</Link></li>)}</ul>
        </section>

        <section className="home-work" aria-labelledby="work-title">
          <h2 id="work-title" className="sr-only">Tools</h2>
          {WORK.map(({ title, tools }) => (
            <div key={title}>
              <h3>{title}</h3>
              <ul>{tools.map(({ href, name, what, isPrivate }) => <li key={href}>{isPrivate ? <PrivateLink href={href}>{name}</PrivateLink> : <Link prefetch={false} href={href}>{name}</Link>}<span>{what}</span></li>)}</ul>
            </div>
          ))}
        </section>

        <section className="home-index" aria-labelledby="index-title">
          <div>
            <h2 id="index-title">Highest in the priority index</h2>
            <p>The index orders seats by how much reason the evidence gives to look closer. It is not a forecast. Members who lost or are leaving Congress are left out here.</p>
            <p><Link className="button" href="/priorities">See every scored seat</Link></p>
          </div>
          <ol>{top.map((row) => <li key={row.seatCycleId}><strong>{row.provisionalTargetScore.toFixed(1)}</strong><span><Link prefetch={false} href={`/priorities/${row.seatCycleId}`}>{row.districtLabel}, {row.officialHouseName}</Link><small>{holderPartyName(row)} · {formatPartisanMargin(row.presidentialDemocraticMargin2024)}</small></span></li>)}</ol>
        </section>

        <section className="home-hire" aria-labelledby="hire-title">
          <h2 id="hire-title">Want it done with you?</h2>
          <p>Everything here is free to use. A chapter, union or campaign can also hire the people who publish it for a shortlist, a seat brief, a vote plan or a district poll. <Link href="/research">Seat research</Link></p>
        </section>
      </main>
    </Shell>
  );
}
