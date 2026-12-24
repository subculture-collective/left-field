import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { fmtCount, Shell } from "@/components/presentational";
import { PrintButton } from "@/components/word-button";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/research/example", "An example brief: Massachusetts House, 25th Middlesex", "A finished seat brief of four printed pages: whether to run, the votes it takes, what voters there want, the member’s record, the money and who would do the work, with a source beside each claim.");

const SEAT = "/priorities/seat_state_ma_lower_25th-middlesex_1";
const STATS = "https://electionstats.state.ma.us", LAWS = "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleVIII/Chapter53";
/** Written on December 23, 2026. A dated document, so it names its sources here and does not follow the site's data. */
const SOURCES: readonly ReactNode[] = [
  <>Secretary of the Commonwealth, <a href={`${STATS}/elections/view/173185/`}>2026 Democratic primary, 25th Middlesex</a>, with precincts</>,
  <>Same, <a href={`${STATS}/elections/view/163964/`}>2024 Democratic primary</a>, with precincts</>,
  <>Same, <a href={`${STATS}/ballot_questions/view/11765/`}>public policy question, 25th Middlesex, 2026</a>: 9,602 to 1,510; 2022 questions <a href={`${STATS}/ballot_questions/view/7416/`}>5</a> and <a href={`${STATS}/ballot_questions/view/7417/`}>6</a></>,
  <>Same, statewide questions <a href={`${STATS}/ballot_questions/view/11789/`}>1</a> and <a href={`${STATS}/ballot_questions/view/11791/`}>3 of 2026</a>, <a href={`${STATS}/ballot_questions/view/11620/`}>1</a> and <a href={`${STATS}/ballot_questions/view/11624/`}>5 of 2024</a> and <a href={`${STATS}/ballot_questions/view/7390/`}>1 of 2022</a>, added up over the district’s precincts</>,
  <>Office of Campaign and Political Finance, <a href="https://www.ocpf.us/Reports">legislative race and independent committee reports</a>, 2024 and 2026, read December 23, 2026</>,
  <>Harvard Crimson, <a href="https://www.thecrimson.com/article/2026/9/7/cambridge-voting-breakdown/">precinct breakdown</a>, September 7, 2026, and <a href="https://www.thecrimson.com/article/2026/9/2/decker-mackay-rematch-results/">result</a>, September 2, 2026</>,
  <>Harvard Crimson, <a href="https://www.thecrimson.com/article/2026/6/3/mackay-dizoglio-endorsement/">DiZoglio endorses MacKay</a>, June 3, 2026</>,
  <>Harvard Crimson, <a href="https://thecrimson.com/article/2026/8/28/decker-super-pac-spending/">outside spending for Decker</a>, August 28, 2026</>,
  <>Harvard Crimson, <a href="https://www.thecrimson.com/article/2026/8/22/decker-democratic-endorsements-primary/">endorsements before the primary</a>, August 22, 2026</>,
  <>Boston DSA on <a href="https://bostondsa.org/2026/04/11/boston-dsa-endorses-evan-mackay-for-state-representative/">MacKay</a>, April 11, 2026, <a href="https://bostondsa.org/2025/06/19/boston-dsa-endorses-ayah-al-zubi-for-cambridge-city-council/">Al-Zubi</a>, June 19, 2025, and <a href="https://bostondsa.org/2025/08/31/boston-dsa-endorses-jivan-sobrinho-wheeler-for-cambridge-city-council/">Sobrinho-Wheeler</a>, August 31, 2025. City of Cambridge, <a href="https://www.cambridgema.gov/Departments/electioncommission/news/2025/11/2025municipalelectionofficialresultsnovember14thupdate">2025 council results</a></>,
  <>Cambridge Day, <a href="https://www.cambridgeday.com/2026/05/30/feisty-debate-decker-mackay/">May debate</a>, May 30, 2026; Harvard Crimson, <a href="https://thecrimson.com/article/2026/7/14/decker-mackay-cambridge-debate/">July debate</a>, July 14, 2026</>,
  <>Massachusetts Legislature, <a href="https://malegislature.gov/Legislators/Profile/MCD1/Biography">biography</a> and <a href="https://malegislature.gov/Legislators/Profile/MCD1/Committees">committees</a></>,
  <>Massachusetts House, <a href="https://malegislature.gov/Journal/House/194/RollCalls/hj02252025_RollCalls.pdf">roll call 21, February 25, 2025</a>, amendment 17 to H.2024</>,
  <>Massachusetts Legislature, <a href="https://malegislature.gov/Bills/194/H5469">H.5469</a>, its text and history, read December 24, 2026; House <a href="https://malegislature.gov/Journal/House/194/2026/RollCalls">roll call 201, June 3, 2026</a>; <a href="https://www.wgbh.org/news/politics/2026-06-03/mass-house-votes-to-set-new-rules-for-dizoglios-audit">GBH</a> and <a href="https://www.nbcboston.com/news/politics/mass-house-votes-to-narrow-scope-of-2024-legislative-audit-law/3959695/">NBC Boston</a> on what the bill does</>,
  <>Left Field, <Link href={SEAT}>seat record</Link>: Census Bureau 2020 to 2024, National Labor Relations Board to November 2026, state ballot rules</>,
  <>Boston Globe, <a href="https://www.bostonglobe.com/2026/09/02/metro/marjorie-decker-evan-mackay/">Decker wins rematch</a>, September 2, 2026</>,
  <>Harvard Magazine, <a href="https://www.harvardmagazine.com/university-news/harvard-graduate-student-union-strike-authorization">strike authorization</a>, October 9, 2026; Inside Higher Ed, <a href="https://www.insidehighered.com/news/faculty/labor-unionization/2026/12/02/congressional-members-elect-support-striking-harvard">the strike</a>, December 2, 2026</>,
  <>Massachusetts General Laws, chapter 53, <a href={`${LAWS}/Section19`}>sections 19</a> to <a href={`${LAWS}/Section21`}>21</a> and <a href={`${LAWS}/Section48`}>48</a></>,
];
/** The numbers beside a claim. Each leads to its line in the list of sources. */
const Cite = ({ n }: { n: readonly number[] }) => <sup className="cite">{n.map((source) => <a key={source} href={`#source-${source}`} aria-label={`Source ${source}`}>{source}</a>)}</sup>;

const signed = (votes: number): string => votes > 0 ? `+${fmtCount(votes)}` : votes < 0 ? `−${fmtCount(-votes)}` : "0";
/** MacKay's lead in each precinct at the two primaries. */
const PRECINCTS = [
  { name: "10-2", before: -128, after: -251, ballots: 1286 },
  { name: "6-3", before: 77, after: -7, ballots: 929 },
  { name: "8-1", before: -3, after: -80, ballots: 787 },
  { name: "10-1A", before: 58, after: 1, ballots: 475 },
  { name: "4-2", before: 67, after: 24, ballots: 701 },
  { name: "The other ten", before: -112, after: -248, ballots: 4071, count: 10 },
].map((row) => ({ ...row, change: Math.round((row.after - row.before) / (row.count ?? 1)) }));
const WORST = Math.max(...PRECINCTS.map(({ change }) => -change));

const QUESTIONS: readonly Readonly<{ asks: string; source: number; year: number; here: number; state: number | null }>[] = [
  { asks: "Tell our representative to publish how legislators vote in committee", source: 3, year: 2022, here: 94.2, state: null },
  { asks: "Make most records of the legislature and governor public", source: 4, year: 2026, here: 90.8, state: 85.9 },
  { asks: "Tell our representative to cut legislative leaders’ control over members’ extra pay", source: 3, year: 2026, here: 86.4, state: null },
  { asks: "Let the State Auditor audit the legislature", source: 4, year: 2024, here: 75.2, state: 71.6 },
  { asks: "Tell our representative to back single-payer health care", source: 3, year: 2022, here: 85.1, state: null },
  { asks: "Tax income over $1 million another 4%", source: 4, year: 2022, here: 78.0, state: 52.2 },
  { asks: "Pay tipped workers the full minimum wage", source: 4, year: 2024, here: 65.9, state: 35.9 },
];
const ACCOUNTS = [["Decker", 172415, 263328, 247549, 290043, 1489], ["MacKay", 74915, 68128, 150327, 178806, 743]] as const;
const NEXT = [
  ["January to March 2027", "Ask MacKay about 2028. Ask what they would do differently. Meet the teachers’ and graduate students’ unions."],
  ["By June 2027", "Meet SEIU Local 509 and 1199 SEIU. Ask what kept them with Decker and what would keep them out."],
  ["November 2, 2027", "City council election. Use it to test volunteers in 10-2, 6-3 and 8-1, where the seat was lost."],
  ["December 2027", "Decide. Go only with a candidate, a treasurer and an answer from both unions."],
] as const;

export default function ExampleBrief() {
  return (
    <Shell>
      <main id="content" className="page brief-page example-brief">
        <Link className="back-link" href="/research">← Seat research</Link>
        <header className="brief-head">
          <p className="eyebrow">AN EXAMPLE BRIEF · LEFT FIELD</p>
          <h1>Massachusetts House, 25th Middlesex</h1>
          <p className="lede">Part of Cambridge. Held by Marjorie Decker, Democrat, since 2013. Next election 2028.</p>
          <p className="brief-date">Written December 23, 2026 and checked the next day, to show what a finished brief looks like. Nobody asked for it or paid for it. Small numbers lead to the sources at the end.</p>
          <p className="plan-actions"><PrintButton className="button" /></p>
        </header>

        <section className="example-answer" aria-labelledby="x-answer">
          <h2 id="x-answer">Should we run here? Yes, if two things are settled by the autumn of 2027. If they are not, no.</h2>
          <p>A challenger has come within 41 votes and then 561. The district agrees with that challenger on the main issue. But when more people voted in 2026, most of the new votes went to the member, who spent more and had the health care and service unions with her. Running the same race a third time is likely to end the same way.</p>
          <p>The two things:</p>
          <ol>
            <li><strong>A candidate who starts a year early.</strong> Evan MacKay ran in 2024 and 2026. We found nothing from them about 2028, so ask first.</li>
            <li><strong>SEIU and 1199 SEIU stay out, or split.</strong> In 2026 SEIU’s state council, Local 509 and 1199 SEIU all put money behind the member.<Cite n={[5, 8]} /></li>
          </ol>
        </section>

        <section aria-labelledby="x-votes">
          <h2 id="x-votes">Votes to win</h2>
          <p>Decker won the September 1, 2026 primary by 4,311 to 3,750.<Cite n={[1]} /> No Republican ran in November, so the primary decides the seat. Voters turned down a single all-party primary that month, 36.6% for it here and 39.1% statewide,<Cite n={[4]} /> so expect the same in 2028. At the 2026 turnout, 4,036 votes win a two-person race. MacKay was short by 281 people changing their minds, or by 562 more supporters turning out.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="The two primaries">
            <table className="brief-votes">
              <thead><tr><th scope="col">Democratic primary</th><th scope="col">Decker</th><th scope="col">MacKay</th><th scope="col">Apart</th><th scope="col">Ballots cast</th></tr></thead>
              <tbody>
                <tr><th scope="row">September 3, 2024, after a recount<Cite n={[2]} /></th><td>3,471</td><td>3,430</td><td>41</td><td>7,034</td></tr>
                <tr><th scope="row">September 1, 2026<Cite n={[1]} /></th><td>4,311</td><td>3,750</td><td>561</td><td>8,249</td></tr>
                <tr><th scope="row">Change</th><td>+840</td><td>+320</td><td>+520</td><td>+17%</td></tr>
              </tbody>
            </table>
          </div>
          <p><strong>MacKay’s vote grew. Decker’s grew more.</strong> Of the 1,160 votes the two added between them, 72% went to her. In 2028 the presidential race is on the ballot in November but not in this primary, so do not count on a much larger turnout.</p>

          <h3>Where the gap opened</h3>
          <p>Five of the 15 precincts account for 384 of the 520 votes. The three where MacKay won the largest share (7-3, which includes most of Harvard Yard,<Cite n={[6]} /> 4-2A and 7-2A) cast only 317 ballots between them.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="MacKay’s lead by precinct">
            <table className="brief-votes example-bars">
              <thead><tr><th scope="col">Ward and precinct</th><th scope="col">MacKay’s lead, 2024</th><th scope="col">2026</th><th scope="col">Ballots, 2026</th><th scope="col">Change in the lead</th></tr></thead>
              <tbody>
                {PRECINCTS.map(({ name, before, after, ballots, change, count }) => (
                  <tr key={name}><th scope="row">{name}</th><td>{signed(before)}</td><td>{signed(after)}</td><td>{fmtCount(ballots)}</td><td><i style={{ width: `${(-change / WORST) * 75}%` }} /> {signed(change)}{count && <small> each, on average</small>}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="seat-note">Bars show the votes lost in a precinct. All from the state’s precinct counts.<Cite n={[1, 2]} /></p>
        </section>

        <section aria-labelledby="x-voters">
          <h2 id="x-voters">What voters here want</h2>
          <p>MacKay ran on opening up the legislature,<Cite n={[11]} /> and Boston DSA backed them for that and for rent control.<Cite n={[10]} /> The district has now voted on the first of these four times, and on several other parts of the left’s program. Three of these were put to single house districts, this one among them.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Ballot questions">
            <table className="brief-votes">
              <thead><tr><th scope="col">Question</th><th scope="col">Year</th><th scope="col">Yes here</th><th scope="col">Yes statewide</th></tr></thead>
              <tbody>{QUESTIONS.map(({ asks, source, year, here, state }) => <tr key={asks}><th scope="row">{asks}<Cite n={[source]} /></th><td>{year}</td><td>{here.toFixed(1)}%</td><td>{state === null ? "not asked" : `${state.toFixed(1)}%`}</td></tr>)}</tbody>
            </table>
          </div>
          <p>So opening up the legislature is popular here, and it was not enough. Both candidates said they wanted a more open legislature,<Cite n={[11]} /> which left the race to turn on names, records and money. By Census estimates, 43,261 people live here, 64% of households rent, half of those pay 30% or more of their income, and 35% of people are in college or graduate school.<Cite n={[15]} /></p>
          <p>Rent control was not on the ballot here in 2022, 2024 or 2026. With 200 certified signatures, voters here can ask for it on their own ballot in November 2028, as an instruction to the representative. The attorney general must agree that it is a question of public policy, and only the first three filed go on. The signatures are due by August 2,<Cite n={[18]} /> so collecting them gives volunteers a reason to knock on doors in the weeks before the primary.</p>
        </section>

        <section aria-labelledby="x-member">
          <h2 id="x-member">The member</h2>
          <p>Decker sat on the city council from 1999 to 2013 and has chaired the Joint Committee on Public Health in the 2025–2026 session.<Cite n={[12]} /> In 2026 she was backed by Governor Healey, Senator Markey, Representative Clark and Mayor Siddiqui,<Cite n={[9]} /> and by June she had 27 groups behind her, among them the Massachusetts Nurses Association, the building trades and the fire fighters.<Cite n={[7]} /> Her endorsers point to her work on gender-affirming care and maternal health.<Cite n={[9]} /> We found no sign that she will retire or run for something else.</p>
          <h3>Votes a challenger will raise, and her answer</h3>
          <ul>
            <li><strong>February 25, 2025.</strong> She voted no on putting the State Auditor’s audit of the House into its rules. It failed 24 to 127.<Cite n={[13]} /> Voters here had approved the audit in November 2024 with 75.2%.</li>
            <li><strong>June 3, 2026.</strong> She voted yes on H.5469, which would limit that audit to four categories of administrative function and keep the courts out of disputes over it. It would also let the public request a set list of the legislature’s records, and the governor’s records made from January 7, 2027. The House passed it 125 to 28, with three Democrats against. The Senate passed its own version, and we found no agreement between the two.<Cite n={[14]} /></li>
            <li><strong>What she says.</strong> On the audit: “I have supported it. I will continue to support it.”<Cite n={[11]} /> On public records: “There is no reason the state legislature or governor’s office should be exempt from [public records laws].”<Cite n={[11]} /> A challenger should quote both the votes and the answers.</li>
          </ul>
        </section>

        <section aria-labelledby="x-money">
          <h2 id="x-money">Money</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Campaign accounts">
            <table className="brief-votes">
              <thead><tr><th scope="col">Campaign accounts<Cite n={[5]} /></th><th scope="col">Raised, 2024</th><th scope="col">Spent, 2024</th><th scope="col">Raised, 2026</th><th scope="col">Spent, 2026</th><th scope="col">Left on Nov 30, 2026</th></tr></thead>
              <tbody>{ACCOUNTS.map(([name, ...sums]) => <tr key={name}><th scope="row">{name}</th>{sums.map((sum, index) => <td key={index}>${fmtCount(sum)}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p>This is an expensive seat. Since 2020 the middle winner of a contested Massachusetts house primary, with a member running, spent $50,000.<Cite n={[15]} /></p>
          <p>A new committee, Progressive Cambridge, raised $169,009 to support Decker.<Cite n={[5]} /> By late August its money had come from Boston Opportunity ($85,000), SEIU’s state council ($25,000) and SEIU Local 509 ($10,000).<Cite n={[8]} /> Newspapers put its spending at over $140,000<Cite n={[6]} /> or over $180,000.<Cite n={[16]} /> Its own reports list $78,245 paid, plus unpaid bills that we could not add up without counting some twice.<Cite n={[5]} /> 1199 SEIU spent $119,904 on 17 candidates together, Decker among them.<Cite n={[5]} /> The Massachusetts Teachers Association reported $8,000 in ads for MacKay.<Cite n={[8]} /></p>
          <p><strong>Both accounts are empty, so early money counts for more than usual.</strong> Our estimate is that a serious campaign needs $200,000 to $250,000, with the first $50,000 in hand by January 2028. It should expect outside money against it in August.</p>
        </section>

        <section aria-labelledby="x-work">
          <h2 id="x-work">Who would do the work</h2>
          <div className="example-two">
            <div>
              <h3>Backed MacKay in 2026</h3>
              <ul>
                <li>Boston DSA and national DSA, UAW Region 9A, Our Revolution Cambridge, Progressive Victory<Cite n={[7, 9]} /></li>
                <li>Massachusetts Teachers Association<Cite n={[9]} /></li>
                <li>State Auditor DiZoglio, Vice Mayor Azeem, and councilors Al-Zubi and Sobrinho-Wheeler,<Cite n={[9]} /> who both won council seats in 2025 with Boston DSA’s endorsement<Cite n={[10]} /></li>
              </ul>
            </div>
            <div>
              <h3>People on the ground</h3>
              <ul>
                <li>MacKay thanked a “653-person volunteer team”<Cite n={[6]} /></li>
                <li>The Harvard graduate students’ union (UAW) represents over 4,000 workers, voted 88% for a strike in October 2026 and walked out on October 27<Cite n={[17]} /></li>
                <li>Across all of Cambridge, workers voted a union in at 14 of the 19 workplaces that have voted since October 2020<Cite n={[15]} /></li>
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="x-ballot">
          <h2 id="x-ballot">Getting on the ballot</h2>
          <p>A candidate needs 150 signatures from voters here who are Democrats or in no party. Collect about 230. They must have been a Democrat for the 90 days before filing, not have been in another party in the year before,<Cite n={[18]} /> and have lived in the district for a year before the election. The 2028 dates are not set. Under the law, papers go to the city by May 2, 2028 and to the state by May 30. The legislature moved the primary to the first days of September in both 2024 and 2026, so watch for the 2028 act.<Cite n={[15]} /> A campaign needs its own lawyer or treasurer for the money rules.</p>
        </section>

        <section aria-labelledby="x-next">
          <h2 id="x-next">If the answer is yes, the next year</h2>
          <dl className="example-next">{NEXT.map(([when, what]) => <div key={when}><dt>{when}</dt><dd>{what}</dd></div>)}</dl>
        </section>

        <section aria-labelledby="x-change">
          <h2 id="x-change">What would change this answer</h2>
          <ul>
            <li><strong>To a plain yes:</strong> Decker says she is leaving. An open primary here would draw several candidates, and 3,750 people here have already voted for a change.</li>
            <li><strong>To no:</strong> MacKay will not run, nobody else has stood before voters here, and the service unions are with the member again.</li>
          </ul>
        </section>

        <section aria-labelledby="x-gaps">
          <h2 id="x-gaps">What we did not find</h2>
          <p>We called nobody. We do not know MacKay’s plans, how SEIU decided, or which voters were new in 2026. One answer from a person who worked on the campaign would be worth more than another day of reading.</p>
          <p className="seat-note"><strong>Where the facts came from.</strong> Left Field’s records gave the vote totals, votes to win, ballot questions, residents, union elections and ballot rules (sources 1, 3, 4 and 15). An AI research agent gathered the precinct comparison, roll calls, campaign accounts, endorsements and debate answers for this brief in under an hour. The next day two others checked each claim against its source. No person has checked the sources one by one. This is research, not legal advice, and it is not an endorsement of anyone.</p>
        </section>

        <section aria-labelledby="x-sources">
          <h2 id="x-sources">Sources</h2>
          <ol className="example-sources">{SOURCES.map((source, index) => <li key={index} id={`source-${index + 1}`}>{source}</li>)}</ol>
        </section>

        <p className="example-end screen-links">Want one for a seat you are deciding on? <Link href="/research">What the work is, and how to ask</Link>. To do it yourself, <Link href="/tools/brief">start a brief</Link> with the record filled in.</p>
      </main>
    </Shell>
  );
}
