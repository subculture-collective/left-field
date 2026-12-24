import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Shell } from "@/components/presentational";
import { PrivateLink } from "@/components/private-page";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/tools", "Tools", "From an idea to a filed candidate: read a state, find a seat, read its votes, compare it with others, count the votes needed, plan a poll, write the brief and know the filing day.");

type Tool = Readonly<{ href: string; title: string; what: ReactNode; gives: readonly string[]; isPrivate?: true }>;
/** In the order a campaign meets them, which is why the stages are numbered. */
const STAGES: readonly Readonly<{ id: string; title: string; say: string; tools: readonly Tool[] }>[] = [
  { id: "choose", title: "Choose a seat", say: "Every way to find one worth a closer look. If you know your area, start with the first.", tools: [
    { href: "/shortlist", title: "Sort your area", what: "Name the places your members live and get every seat they vote for, sorted by fixed rules into the ones to look at first and the ones to leave alone.", gives: ["The case for and against each one", "Votes to win and what is known of the cost", "Filing days in order"] },
    { href: "/states", title: "Read your state", what: "One page for each state: every office and who holds it, how contested its primaries are, when to file, how it voted on the issues and where its records are.", gives: ["The seats to look at first", "Who may get the voter list, and for what"] },
    { href: "/find", title: "Find a seat", what: "Search every seat in Congress, the governorships and the state legislatures by how the holder won, how the district voted and who lives there.", gives: ["Every seat your area votes for", "Holders who won a primary with under 60%", "Seats nobody contested", "Any list as a spreadsheet"] },
    { href: "/close-primaries", title: "See who nearly lost", what: "Democrats in safe legislative seats who won their 2026 primary with under 60%: by how many votes, over whom, how they came to the seat and what the race was about.", gives: ["Members who won by a few dozen votes", "Who backed the runner-up"] },
    { href: "/new-members", title: "Meet the new members", what: "Everyone who won a seat in Congress or a governorship in November 2026 that somebody else held, how they won their primary and who paid for it.", gives: ["New Democrats in safe seats who won with under half", "What became of the people they replaced"] },
    { href: "/open-seats", title: "Look where nobody is defending", what: "Seats whose holder has reached a term limit or said they are leaving, through 2030. Nobody in these starts with an incumbent’s name and money.", gives: ["Open Democratic seats in safe districts", "Each state’s term limit, with the law"] },
    { href: "/may-open", title: "See which seats may open next", what: "How often House Democrats of each age and length of service leave, when in the two years they say so, and who is in each group now.", gives: ["Which safe seats to be ready for", "When filing closes in each"] },
    { href: "/2027", title: "Run before 2028", what: "Mississippi, New Jersey, Virginia and Louisiana elect their legislatures in 2027. Every seat on those ballots, sorted by the same rules as your area, with the special elections and city races of the year.", gives: ["The next days to file", "Votes to win in each seat", "Every 2027 seat as a spreadsheet"] },
    { href: "/mississippi-districts", title: "See Mississippi’s new map", what: "The Legislature drew all 174 of its districts again in December 2026 for the elections of 2027. How each one voted for president, before and after, and where its people come from.", gives: ["The districts that change sides", "Members with many new voters", "Every district as a spreadsheet"] },
    { href: "/special-elections", title: "Catch the early ones", what: "Seats that voters fill early because someone died, resigned or won another office. Some states allow only days between the call and the filing deadline.", gives: ["What closes next, and who is running", "Every date in one calendar file"] },
    { href: "/cities", title: "Start at city hall", what: "Which cities elect a mayor or a council in 2027, how many seats are up and the last day to file. A council race takes fewer votes than any seat above it.", gives: ["The cities where filing closes next", "How each city voted for president, where it is known"] },
    { href: "/compare", title: "Choose between seats", what: "Put up to four seats side by side: how each was won, what it takes to win, how it voted on the issues, who lives there and when filing closes.", gives: ["Where the seats differ most", "A page you can send or print"] },
  ] },
  { id: "holder", title: "Know who holds it and who votes there", say: "The member’s record and money, and what the district has decided for itself.", tools: [
    { href: "/congress", title: "Check what the member signed", what: "Twenty bills on health care, wages, housing, unions and climate, and which members of Congress put their names on them.", gives: ["Democrats in safe seats who signed the fewest", "Who has not signed Medicare for All"] },
    { href: "/votes", title: "Check how the member voted", what: "Forty votes on Israel, immigration, crypto, work and budgets, where Democrats split or Republicans can be told apart, and how each member voted.", gives: ["Safe Democrats who vote against the left", "What each vote would have done"] },
    { href: "/member-money", title: "See who pays the member", what: "Where every member of Congress gets their campaign money: small donors, large donors, PACs by industry, and what AIPAC’s PAC has sent.", gives: ["Members with the least from small donors", "Which industries give to your member"] },
    { href: "/in-the-news", title: "Read what papers wrote", what: "Headlines since June 2026 about every Democrat with a seat here, sorted by a program: who is under investigation, who may be leaving, and who came up beside Israel, donors or socialists.", gives: ["Members who are in trouble", "The newest headlines about yours"] },
    { href: "/issues", title: "See what its voters decided", what: "Ballot questions on wages, housing, health care and abortion, counted in each district beside the vote for president.", gives: ["Issues that ran ahead of the party", "Republican seats where the left’s side won"] },
    { href: "/primary-votes", title: "See whom its Democrats chose", what: "How each district voted in the big primaries: Mamdani and Cuomo, Markey and Moulton, Flanagan and Craig, Platner and Mills. Six states and two cities also have each seat’s own primaries, precinct by precinct or town by town.", gives: ["Districts the left’s candidate won big", "Which of their members nobody has run against"] },
    { href: "/unions", title: "Find who organizes there", what: "Union elections at private workplaces since October 2020, with the count at each. A union that just won one knows how to find people and turn them out.", gives: ["The unions winning in a district", "The largest workplaces that voted one in"] },
  ] },
  { id: "cost", title: "Know what a win takes", say: "What people who ran for seats like it paid, who else spent, and whose support went with winning.", tools: [
    { href: "/challengers", title: "See what it takes to win", what: "Everyone who ran against a sitting House Democrat in a primary since 2018: what they had raised by three weeks out, how many votes they got and who won.", gives: ["The least anyone has won on", "What a second try is worth"] },
    { href: "/open-seat-primaries", title: "See what an open seat takes", what: "House primaries since 2018 with no sitting member running: what the winners’ campaigns paid out, how many people ran, and how the candidates the left backed did.", gives: ["How often each size of budget won", "What to ask before backing somebody"] },
    { href: "/legislative-costs", title: "Set a budget", what: "What candidates spent in contested primaries for state legislatures since 2020, beside the votes they got, in Massachusetts.", gives: ["What the middle winner spent", "What it took to beat a member"] },
    { href: "/outside-money", title: "Know who else will spend", what: "Which groups spent money in each House Democratic primary, for and against whom, who is behind them and how late it came.", gives: ["What a seat like yours drew in 2026", "Which groups to expect, and on which side"] },
    { href: "/endorsements", title: "Decide whom to ask first", what: "Who endorsed whom in House Democratic primaries since 2018, how often each endorser’s candidates won, and which unions have backed challengers.", gives: ["The unions that have backed the left’s candidates", "Who stood behind every challenger who won"] },
  ] },
  { id: "plan", title: "Plan the run", say: "Turn the seat’s own numbers into a plan and something to hand to the people who decide.", tools: [
    { href: "/tools/campaign-math", title: "Count the votes", what: "Start from the seat’s own turnout and work out the votes to win, the conversations and hours to find them, and the money to raise.", gives: ["A plan you can print or send as a link", "What changes if turnout or support is off"], isPrivate: true },
    { href: "/tools/precincts", title: "Knock where it counts", what: "Every precinct in a district with its 2024 votes, the ones with the most Harris votes first, and how far the seat’s own Democrat ran behind her in each.", gives: ["The precincts that hold half the votes", "Harris voters who skipped this race", "The whole list as a spreadsheet"] },
    { href: "/tools/goals", title: "Give every precinct a goal", what: "Split the votes you need over the district’s precincts by how each one has voted before, so a team knows what its own streets have to bring.", gives: ["Goals that add up to the votes you need", "How far behind a past candidate you can finish and still win", "The whole list as a spreadsheet"] },
    { href: "/tools/polling", title: "Ask the district", what: "Plan a poll one person can run, write the questions, weight the answers to the district’s Census figures and write the methods statement.", gives: ["A question checker for leading wording", "Themes and tone in open-ended answers", "Real votes to test the sample against"], isPrivate: true },
    { href: "/tools/brief", title: "Write the brief", what: "Three or four printed pages on one seat for the people who have to decide. The record is filled in and the open questions are listed.", gives: ["Room for what your own research finds", "A Word copy you can edit and send"] },
  ] },
  { id: "file", title: "File on time and keep up", say: "The rules, the dates and what has changed.", tools: [
    { href: "/ballot-access", title: "Get on the ballot", what: "What a candidate has to hand in for each office in every state: the fee, how many signatures, who may sign, the first day to collect and who can run.", gives: ["Where a fee is enough", "How many signatures to plan for", "Every state and office as a spreadsheet"] },
    { href: "/calendar", title: "File on time", what: "The filing day and primary for every state’s 2027 and 2028 elections, with the rule behind each date.", gives: ["A calendar file for your phone"] },
    { href: "/tools/my-seats", title: "Keep your seats together", what: "A list of the seats you are working on, with where each one stands and the next step. Each visit shows what changed since the last.", gives: ["New candidates, holders, dates and scores", "Every filing day in one calendar file"], isPrivate: true },
    { href: "/new", title: "Keep up with it", what: "What changed in the last 60 days in your state: seats that came open, people who registered to run, bills a member signed and workplaces that voted a union in.", gives: ["One state’s news in a feed reader"] },
  ] },
];

export default function Tools() {
  return (
    <Shell>
      <main id="content" className="page tools-page">
        <header className="tool-hero">
          <p className="eyebrow">TOOLS</p>
          <h1>From a seat to a campaign</h1>
          <p className="lede">These {STAGES.reduce((sum, { tools }) => sum + tools.length, 0)} tools are free and follow the order a campaign needs them in. Each one works by itself, and a seat’s page opens them with that seat filled in.</p>
          <nav className="tool-stages" aria-label="Stages"><ol>{STAGES.map(({ id, title }, index) => <li key={id}><a href={`#${id}`}>{index + 1}. {title}</a></li>)}</ol></nav>
        </header>
        {STAGES.map(({ id, title, say, tools }, index) => (
          <section key={id} className="tool-stage" aria-labelledby={id}>
            <header><span aria-hidden="true">{index + 1}</span><div><h2 id={id}>{title}</h2><p>{say}</p></div></header>
            <ul>
              {tools.map((tool) => (
                <li key={tool.href}>
                  <div><h3>{tool.isPrivate ? <PrivateLink href={tool.href}>{tool.title}</PrivateLink> : <Link href={tool.href}>{tool.title}</Link>}</h3><p>{tool.what}</p></div>
                  <ul>{tool.gives.map((item) => <li key={item}>{item}</li>)}</ul>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section className="finder-reading" aria-labelledby="tools-limits">
          <h2 id="tools-limits">What they leave out</h2>
          <ul>
            <li>No voter files, no names of voters or donors, and no forecast of who will win.</li>
            <li>The poll kit, your list of seats and the brief keep your work in your browser. A campaign plan is kept in the page’s address, so anyone you send it to can read it. The site’s visit records are off on all four.</li>
            <li>A tool shows where its numbers come from and marks the ones that are guesses. Replace the guesses with your own.</li>
          </ul>
          <p>Want someone to do this for a seat with you? <Link href="/research">Seat research</Link>.</p>
        </section>
      </main>
    </Shell>
  );
}
