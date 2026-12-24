import Link from "next/link";

import { fmtCount, fmtDate } from "@/components/presentational";
import { NEARBY_BANDS, NEARBY_MIN_STATES } from "@/lib/nearby-issues";
import { PrivateLink } from "@/components/private-page";
import { targetShares } from "@/lib/planning-norms";
import { MASSACHUSETTS_QUESTIONS } from "@/rapid-acquisition/ballot-questions";
import { readDistrictQuestionVotes } from "@/rapid-acquisition/district-question-votes";
import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { MEMBER_RECORD_ISSUES, MEMBER_RECORDS_AS_OF } from "@/rapid-acquisition/member-records";
import { readStateDistrictPresidential2024, type StateDistrictPresidential2024 } from "@/rapid-acquisition/state-district-presidential-2024";

/** The methods behind the facts and tools that are not part of the score. */
const load = () => { const lock = readSourceLock(), { rows, summary, houseCheck, officialCheck, methodology } = readStateDistrictPresidential2024(process.cwd(), lock); return { counting: new Set(rows.flatMap((row) => row.quality === "official" && row.stateCode !== "DC" ? [row.stateCode] : [])).size, summary, houseCheck, officialCheck, methodology, questions: readDistrictQuestionVotes(process.cwd(), lock).summary }; };
let facts: ReturnType<typeof load> | undefined;
const percent = (share: number): string => `${Math.round(share * 100)}%`;
const check = ([measured]: StateDistrictPresidential2024["houseCheck"]): string => `${measured!.meanAbsoluteError.toFixed(2)} points on average, and within ${measured!.ninetyFifthPercentile.toFixed(2)} in 95% of them`;

export function MethodSeatFacts() {
  const { counting, summary, houseCheck, officialCheck, methodology, questions } = (facts ??= load()), party = targetShares().filter((row) => row.advance === 1);
  return (
    <>
      <section className="record-section" id="district-votes">
        <div className="section-heading-pair"><div><p className="eyebrow">VOTES IN A DISTRICT</p><h2>How a statewide vote is placed in a legislative district</h2></div><p>No open file gives the 2024 presidential vote for every state-legislative district. Left Field takes the state’s own count where {counting} states and the District of Columbia publish one, and works out the rest from precinct returns.</p></div>
        <div className="method-grid">
          <article><h3>Whole precincts</h3><p>Each precinct’s ballots also show which legislative race its voters were given. If they all had the same race, the precinct’s whole presidential vote goes to that district.</p></article>
          <article><h3>Shared precincts</h3><p>Where a precinct is split between districts, Harris’s votes follow the Democratic votes for the legislature and Trump’s follow the Republican ones. Where a party did not run in every part, votes follow the total.</p></article>
          <article><h3>Precincts with no race</h3><p>Some seats are not up every two years, and some county files leave a race out. Those precincts take their district from another election held on the same lines, or nearly the same, where the precinct’s name still matches.</p></article>
          <article><h3>A check against the Census</h3><p>A district’s votes must fit what its counties cast and how many adult citizens live there. A county whose file gives one district’s voters to another is read from another election, or the district gets no figure.</p></article>
        </div>
        <ul>
          <li>{fmtCount(summary.districts)} districts: {fmtCount(summary.official)} from the state’s own count, {fmtCount(summary.measured)} measured, {fmtCount(summary.estimates)} estimates and {fmtCount(summary.withheld)} without a figure.</li>
          <li>A district is “measured” when at most {percent(methodology.measuredMixedShareAtMost)} of its vote could be a neighboring district’s, and an “estimate” up to {percent(methodology.estimateMixedShareAtMost)}. A precinct where 96 of 100 voters live in the district counts as 4% uncertain; one shared evenly, as half. Above that no figure is published, and the seat’s page says why.</li>
          <li>The same steps run on U.S. House districts, where the answer is known, miss it by {check(houseCheck)}. Against the states’ own counts they miss by {check(officialCheck)}.</li>
          <li>Louisiana counts early votes, 48% of all in 2024, by parish. It does say how many people of each precinct voted. So each precinct gets the early votes its voters must have cast, divided as close to its election-day vote as the parish’s count for each candidate allows. All of the state’s districts are estimates for that reason. In South Carolina, where the answer is known and more people vote early, the same steps miss a House district by 1.6 points on average and by less than 4.2 in 95% of them.</li>
          <li>Mississippi drew its legislative districts again in December 2026, for the elections of 2027. Its figures are for the new districts: each census block is placed on the state’s map of each district, and a precinct that two districts share is divided by where its adults live. All of them are estimates for that reason. The same steps on the old districts come within 0.5 points on average, and 3 at most, of the 61 whose votes could be added up directly. <Link href="/mississippi-districts">Each district before and after</Link>.</li>
          <li>These votes are shown on seat pages and in the finder. A state-legislative score uses the seat’s own last general election. It uses these votes instead where one of the two parties had no candidate. Where the district has been drawn again since, that election’s margin moves by as much as these votes did.</li>
        </ul>
        <h3>Votes by precinct</h3>
        <p>A seat’s <Link prefetch={false} href="/tools/precincts">precinct list</Link> is the same sum taken apart, so it adds up to the figure worked out from the returns. Where the state’s own count differs from it by more than 2%, the page gives both. Early, mail and provisional votes that a county reports under one heading are listed separately, because they cannot be placed in a neighborhood. A candidate named by two parties, as in New York, is counted once under the party that brought most of the votes. Where a county’s returns leave out a race’s parties, that race is not shown for the county.</p>
        <h3>Ballot questions</h3>
        <p>{fmtCount(questions.questions)} statewide questions from 2022 and 2024 in {questions.states} states are placed the same way, in {fmtCount(questions.stateDistricts)} legislative and {fmtCount(questions.houseDistricts)} U.S. House districts. A question is used only when its precincts add up to the state’s published result. Left Field chose the questions and which answer counts as the left’s. <Link prefetch={false} href="/issues">All of them, with that choice shown</Link>. Massachusetts is in none of those files, so its {MASSACHUSETTS_QUESTIONS.length} questions, from 2022, 2024 and 2026, come from its own count of each question by precinct, placed by the precincts that voted in each district’s own race.</p>
      </section>

      <section className="record-section" id="people-and-records">
        <div className="section-heading-pair"><div><p className="eyebrow">PEOPLE AND RECORDS</p><h2>Who lives there, and what the member signed</h2></div><p>Neither is part of the score.</p></div>
        <ul>
          <li>People come from the Census Bureau’s American Community Survey for 2020 to 2024, for the district as a whole. They are survey estimates of residents, not of voters. Left Field does not describe or list individual voters.</li>
          <li>“Seats like this one” ranks seats of the same office by how close they are on the presidential vote, renters, college graduates, household income, adults under 30, and Black, Hispanic and Asian residents. It says nothing about politics beyond those figures.</li>
          <li>A member’s record covers {MEMBER_RECORD_ISSUES.length} issues chosen by Left Field, read from Congress’s own bill records on {fmtDate(MEMBER_RECORDS_AS_OF)}. Not signing a bill is not the same as opposing it.</li>
          <li>“Districts like this one” on a seat’s page and brief shows how state-house districts within {NEARBY_BANDS[0]} points of it in the 2024 presidential vote, or {NEARBY_BANDS[1]} where few are that close, voted on abortion, the minimum wage and marijuana in at least {NEARBY_MIN_STATES} other states. It is not an estimate for the district. Left Field tested one: with a state left out, the best model missed a district’s abortion vote by 4.5 points on average and its minimum-wage vote by 9, and adding income, education, age or race did not help.</li>
        </ul>
      </section>

      <section className="record-section" id="planning">
        <div className="section-heading-pair"><div><p className="eyebrow">PLANNING TOOLS</p><h2>Where the starting numbers come from</h2></div><p>The <PrivateLink href="/tools/campaign-math">campaign math</PrivateLink> page starts from past results where it can and marks everything else as a guess.</p></div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Primaries by number of candidates. Scroll horizontally to view all columns."><table>
          <caption>Democratic primaries for one nominee in 2026, by number of candidates on the ballot</caption>
          <thead><tr><th scope="col">Candidates</th><th scope="col">Primaries</th><th scope="col">Share to aim for</th><th scope="col">Median winner</th></tr></thead>
          <tbody>{party.map((row) => <tr key={row.candidates}><th scope="row">{row.candidates === 6 ? "6 or more" : row.candidates}</th><td>{fmtCount(row.contests)}</td><td>{row.share.toFixed(1)}%</td><td>{row.medianLast.toFixed(1)}%</td></tr>)}</tbody>
        </table></div>
        <ul>
          <li><strong>Share to aim for.</strong> In nine of ten of these primaries, second place finished below this share. Reaching it would have won most of them. It is not a chance of winning. In a state with runoffs the page shows the share that avoids one as well.</li>
          <li><strong>A typical contested primary.</strong> The votes cast in the state’s contested Democratic primaries for the same office, as a share of the Democratic votes in the same districts in 2024. The median is used, from at least five contests in the state or else from the whole country. Louisiana has no such primary for its legislature, so its typical turnout is that of the contested October elections of 2023, as a share of the votes for Harris or Trump.</li>
          <li><strong>Everything else.</strong> Contact rates, support rates and prices are not measured. They are there so the page is not empty.</li>
        </ul>
        <h3 id="polling">Polls</h3>
        <p>The <PrivateLink href="/tools/polling">poll kit</PrivateLink> weights answers with raking: it adjusts each person’s weight until the sample matches the district’s Census figures for sex, age, education, and race and ethnicity together. Its margin of error includes the loss from weighting. No margin covers a sample that misses the kind of people who do not answer polls, which is why the page asks you to compare the result with votes already counted. The tone of open-ended answers comes from a word list and is a way to sort them, not a measurement.</p>
      </section>
    </>
  );
}
