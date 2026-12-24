import Link from "next/link";
import type { ReactNode } from "react";

import { DistrictPlaces, SharedSeats } from "@/components/district-places";
import { EntryLine } from "@/components/entry-line";
import { fmtCount, fmtDate, fmtMoney } from "@/components/presentational";
import { MemberVotesDetail } from "@/components/key-votes";
import { MemberMoneyDetail } from "@/components/money-mix";
import { NewLines } from "@/components/new-lines";
import { cameIn, RaceNotes, votesApart } from "@/components/close-primary";
import { hasNews, SeatHeadlines } from "@/components/headlines";
import { hasAccounts, LegislativeAccounts, LegislativeCostLine } from "@/components/legislative-money";
import { endorsedRaceFor, PrimaryEndorsements } from "@/components/primary-endorsements";
import { PrimaryMoney } from "@/components/primary-money";
import { PrivateLink } from "@/components/private-page";
import { DistrictPrimaries } from "@/components/primary-precincts";
import { DistrictPrecincts } from "@/components/seat-precincts";
import { DistrictUnions } from "@/components/union-elections";
import { Gap, GeneralCell, PresidentCell, PrimaryCell } from "@/components/seat-cells";
import { advisoryFor, advisoryShare } from "@/lib/massachusetts-questions";
import { closePrimaryFor } from "@/lib/close-primaries";
import { compareHref, COMPARE_LIMIT } from "@/lib/compare-seats";
import { standingAmongPeers, standingWords } from "@/lib/congress-record";
import { votesForSeat } from "@/lib/key-votes";
import { primariesFor } from "@/lib/primary-precincts";
import { moneyForSeat } from "@/lib/member-money";
import { answersForSeat, HOUSE_LINES_CHANGED, profileForSeat, seatFacts, type SeatAnswer, type SeatContest, type SeatFacts } from "@/lib/seat-facts";
import { districtCode } from "@/lib/district-areas";
import { nearbyIssues } from "@/lib/nearby-issues";
import { seatQuerySearch } from "@/lib/seat-finder";
import { estimateWords, generalWords, listed, presidentWords } from "@/lib/seat-words";
import { SIMILARITY_TRAITS, similarSeats } from "@/lib/similar-seats";
import { BALLOT_QUESTIONS, QUESTION_TOPICS } from "@/rapid-acquisition/ballot-questions";
import { readDistrictProfiles, sharePercent, stateProfileFor, type DistrictProfile, type DistrictProfiles, type ShareKey } from "@/rapid-acquisition/district-profiles";
import { MEMBER_RECORD_ISSUES, MEMBER_RECORDS_AS_OF, memberRecordFor, type MemberRecordRow } from "@/rapid-acquisition/member-records";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

/** What a campaign needs to know about a seat beyond its score: votes, issues, people, the member's record and seats like it. */
const percent = (value: number): string => `${value.toFixed(1)}%`;
/** The fewest voters who would have had to pick the runner-up instead of the holder, or the other way round for a holder who lost. */
export const votersToSwitch = (lead: number): number => Math.floor(Math.abs(lead) / 2) + 1;

const REDRAWN = Object.values(HOUSE_LINES_CHANGED).join(", ").replace(/, (?=[^,]*$)/, " and ");

function Contest({ title, contest, reason, extra }: { title: string; contest: SeatContest | null; reason: string | null; extra?: ReactNode }) {
  if (!contest) return <article><h3>{title}</h3><p className="seat-gap">{reason}</p></article>;
  const { contested, share, lead, holderVotes, totalVotes, won, places } = contest;
  return (
    <article>
      <h3>{title}</h3>
      <p className="seat-when">{fmtDate(contest.date)}{contest.kind === "all_party_primary" ? ` · all parties on one ballot, ${places === 1 ? "a majority wins the seat" : `${places} advance`}` : places > 1 ? ` · ${places} seats filled together` : ""}</p>
      {!contested && <p className="seat-say"><strong>Unopposed.</strong> {contest.kind === "general" && totalVotes === null ? "Only one candidate was left, so there is no count." : `No more candidates ran than there were places${totalVotes === null ? ", and the state printed no count" : ""}.`}</p>}
      {contested && contest.kind === "all_party_primary" && lead === null && holderVotes !== null && <p className="seat-say">No more candidates ran than there were places, so everybody on this ballot went on to the general election.</p>}
      {contest.holderReason && <p className="seat-gap">{contest.holderReason}</p>}
      <dl>
        {totalVotes !== null && <div><dt>Votes cast</dt><dd>{fmtCount(totalVotes)}</dd></div>}
        {contested && holderVotes !== null && <div><dt>For the holder</dt><dd>{fmtCount(holderVotes)}{share !== null ? ` · ${percent(share)}` : ""}</dd></div>}
        {contested && lead !== null && <div><dt>{won === false ? "Short of winning by" : places > 1 ? "Lead over the first to miss" : "Lead over the runner-up"}</dt><dd>{fmtCount(Math.abs(lead))} votes</dd></div>}
        {contested && lead !== null && lead !== 0 && places === 1 && <div className="seat-key"><dt>Switched votes that would change the winner</dt><dd>{fmtCount(votersToSwitch(lead))}</dd></div>}
      </dl>
      {extra}
    </article>
  );
}

/** Districts elsewhere that vote like this one, on the questions its own state has not asked. */
export function NearbyIssues({ seat }: { seat: SeatFacts }) {
  const nearby = nearbyIssues(seat);
  if (nearby.length === 0) return null;
  return (
    <div className="nearby-issues">
      <h3>Not asked here, but asked of districts like this one</h3>
      <ul>
        {nearby.map((issue) => (
          <li key={issue.id}>
            <p><strong>{issue.name}</strong> got a majority in {issue.won === issue.districts ? "all" : `${fmtCount(issue.won)} of`} {fmtCount(issue.districts)} districts.</p>
            <small>Middle district by state: {issue.states.map((state) => `${state.question.stateCode} ${percent(state.median)}`).join(", ")}</small>
          </li>
        ))}
      </ul>
      <p className="seat-note">State-house districts within {Math.max(...nearby.map((issue) => issue.within))} points of this one in the 2024 presidential vote, in states that put the question on the ballot. The wording and the campaigns differed, so read this as a range and not as an estimate for this district.</p>
    </div>
  );
}

const QUESTION_STATES = new Set(BALLOT_QUESTIONS.map(({ stateCode }) => stateCode)).size, QUESTION_YEARS = listed([...new Set(BALLOT_QUESTIONS.map(({ year }) => String(year)))].sort());

/** Massachusetts General Laws, chapter 53, sections 19 to 21: the signatures a question needs, and the first Wednesday of August 2028. */
const INSTRUCTION_RULE = { page: "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleVIII/Chapter53/Section19", due: "2028-08-02", signatures: { state_house: 200, state_senate: 1_200 } } as const;

/** What the district's voters told their own representative to do, and how to ask them something in 2028. Only Massachusetts asks. */
export function Instructions({ seat }: { seat: SeatFacts }) {
  if (seat.stateCode !== "MA" || !(seat.chamber === "state_house" || seat.chamber === "state_senate")) return null;
  const votes = advisoryFor(seat.id), member = seat.chamber === "state_house" ? "representative" : "senator";
  return (
    <div className="nearby-issues">
      <h3>{votes.length > 0 ? `What the district told its ${member}` : `Ask this district to instruct its ${member}`}</h3>
      {votes.length > 0 && <ul>
        {votes.map((vote) => (
          <li key={vote.page}>
            <p><strong>{percent(advisoryShare(vote))}</strong> voted {vote.stand}.</p>
            <small>{vote.year}, {fmtCount(vote.yes + vote.no)} votes. <a href={vote.page}>The state’s count</a></small>
          </li>
        ))}
      </ul>}
      <p className="seat-note">{votes.length > 0 ? "These answers do not bind the representative. " : ""}{fmtCount(INSTRUCTION_RULE.signatures[seat.chamber])} voters of the district can ask for a question on its ballot that tells the {member} how to vote. The attorney general must agree that it is a question of public policy, and only the first three filed go on. For November 2028 the signatures are due by {fmtDate(INSTRUCTION_RULE.due)}. A question that was voted down, or one much like it, has to wait three years. The answer is a count of the district’s own voters, and collecting the signatures is a first round of doors. <a href={INSTRUCTION_RULE.page}>The law</a></p>
    </div>
  );
}

export function Issues({ seat, answers }: { seat: SeatFacts; answers: readonly SeatAnswer[] }) {
  const statewide = seat.chamber === "senate" || seat.chamber === "governor";
  if (answers.length === 0) return <p className="seat-gap">None of the statewide ballot questions Left Field has can be placed in this district. They are from {QUESTION_YEARS}, in {QUESTION_STATES} states.</p>;
  return (
    <>
      <ul className="issue-list">
        {answers.map(({ question, share, statewideShare, quality }) => (
          <li key={question.id}>
            <p><strong>{percent(share)}</strong> voted {question.stand}</p>
            <div className="issue-bar" aria-hidden="true"><i style={{ width: `${share}%` }} />{!statewide && <b style={{ left: `${statewideShare}%` }} />}</div>
            <small>{QUESTION_TOPICS[question.topic]} · {question.name}, {question.year}{statewide ? "" : ` · ${percent(statewideShare)} statewide`}{quality === "estimate" ? " · estimate" : ""}</small>
          </li>
        ))}
      </ul>
      <p className="seat-note">Counted from the precincts’ own votes, so these are results, not a poll.{statewide ? "" : " The upright mark is the statewide share."}{seat.chamber === "house" ? ` House districts are those used in 2024; ${REDRAWN} have redrawn theirs since.` : ""}</p>
    </>
  );
}

const PEOPLE: readonly (readonly [label: string, share: ShareKey])[] = [
  ["Rent their home", "renters"], ["Renters paying 30% or more of income", "rentBurdened30Plus"], ["Bachelor’s degree or more, age 25+", "bachelorsOrHigher"], ["Below the poverty line", "poverty"], ["No health insurance", "uninsured"],
  ["Work for a government", "publicSector"], ["Commute by public transit", "publicTransit"], ["In college or graduate school", "collegeEnrolled"],
  ["White, not Hispanic", "nonHispanicWhite"], ["Black, not Hispanic", "nonHispanicBlack"], ["Hispanic", "hispanic"], ["Asian, not Hispanic", "nonHispanicAsian"],
];
let profiles: DistrictProfiles | undefined;
export function People({ seat, profile }: { seat: SeatFacts; profile: DistrictProfile | null }) {
  if (!profile) return <p className="seat-gap">{seat.peopleReason}</p>;
  const state = profile.level === "state" ? null : stateProfileFor((profiles ??= readDistrictProfiles()), seat.stateCode);
  const value = (from: DistrictProfile, key: ShareKey): ReactNode => { const share = sharePercent(from, key); return share === null ? <Gap reason="The Census Bureau publishes no estimate." /> : percent(share); };
  const money = (from: DistrictProfile, key: "medianHouseholdIncome" | "medianGrossRent"): ReactNode => { const amount = from.measures[key].estimate; return amount === null ? <Gap reason="The Census Bureau publishes no estimate." /> : fmtMoney(amount); };
  const adults = profile.measures.citizenVotingAgePopulation.estimate, people = profile.measures.totalPopulation.estimate;
  return (
    <>
      <p className="seat-say">{people !== null && <><strong>{fmtCount(people)}</strong> people live here</>}{adults !== null && <>, and <strong>{fmtCount(adults)}</strong> are citizens aged 18 or over</>}.</p>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="The people who live here">
        <table className="seat-people">
          <thead><tr><td /><th scope="col">{state ? "District" : "State"}</th>{state && <th scope="col">{seat.stateCode}</th>}</tr></thead>
          <tbody>
            <tr><th scope="row">Median household income</th><td>{money(profile, "medianHouseholdIncome")}</td>{state && <td>{money(state, "medianHouseholdIncome")}</td>}</tr>
            <tr><th scope="row">Median rent</th><td>{money(profile, "medianGrossRent")}</td>{state && <td>{money(state, "medianGrossRent")}</td>}</tr>
            {PEOPLE.map(([label, key]) => <tr key={key}><th scope="row">{label}</th><td>{value(profile, key)}</td>{state && <td>{value(state, key)}</td>}</tr>)}
          </tbody>
        </table>
      </div>
      <p className="seat-note">Census Bureau American Community Survey, 2020 to 2024. These are survey estimates with a margin of error, which can be several points in a small district.{profile.redrawnAfterVintage ? " The district’s lines have changed since, so the figures describe the earlier district." : ""}</p>
    </>
  );
}

export function MemberRecord({ record }: { record: MemberRecordRow }) {
  const rows = MEMBER_RECORD_ISSUES.map((issue) => ({ issue, standing: record.issues.find((row) => row.issueId === issue.id)!.congresses }));
  const signed = rows.filter(({ standing }) => standing.some((row) => row.status === "sponsored" || row.status === "cosponsored"));
  const open = rows.filter(({ standing }) => !standing.some((row) => row.status === "sponsored" || row.status === "cosponsored") && standing.some((row) => row.status === "not_signed" || row.status === "withdrew"));
  const when = (standing: (typeof rows)[number]["standing"]): string => {
    const words = standing.flatMap((row) => row.status === "sponsored" ? [`sponsor, ${row.congress}th Congress`] : row.status === "cosponsored" ? [`cosponsor since ${fmtDate(row.date)}`] : row.status === "withdrew" ? [`withdrew ${fmtDate(row.date)}`] : row.status === "not_signed" && row.joinedOn ? [`joined ${fmtDate(row.joinedOn)}, after it was introduced`] : []);
    return words.join("; ");
  };
  const list = (items: typeof rows) => <ul>{items.map(({ issue, standing }) => <li key={issue.id}><details><summary>{issue.name}{when(standing) && <small> {when(standing)}</small>}</summary><p>{issue.summary}{issue.scopeNote ? ` ${issue.scopeNote}` : ""}</p></details></li>)}</ul>;
  return (
    <>
      <div className="member-record">
        <article><h3>Signed on ({signed.length})</h3>{signed.length > 0 ? list(signed) : <p>None of the listed bills.</p>}</article>
        <article><h3>Not signed ({open.length})</h3>{open.length > 0 ? list(open) : <p>None: the member is on every listed bill that was open to them.</p>}</article>
      </div>
      <p className="seat-note">{MEMBER_RECORD_ISSUES.length} bills and resolutions from the 118th and 119th Congresses, chosen by Left Field and read from the official bill records on {fmtDate(MEMBER_RECORDS_AS_OF)}. A member who has not signed a bill has not necessarily opposed it.</p>
    </>
  );
}

export function SeatIntelligence({ seat, bioguideId }: { seat: SeatFacts; bioguideId?: string }) {
  const answers = answersForSeat(seat), profile = profileForSeat(seat), near = similarSeats(seat, seatFacts()), record = bioguideId ? memberRecordFor(bioguideId) : undefined, peers = record ? standingAmongPeers(seat) : null, paid = moneyForSeat(seat), endorsed = endorsedRaceFor(seat), close = closePrimaryFor(seat.id), voted = votesForSeat(seat);
  const statewide = seat.chamber === "senate" || seat.chamber === "governor", place = statewide ? "state" : "district", president = seat.president, seatQuery = `seat=${encodeURIComponent(seat.id)}`;
  return (
    <>
      <NewLines seat={seat} />

      <section className="record-section seat-votes" aria-labelledby="votes-title">
        <p className="eyebrow">VOTES</p>
        <h2 id="votes-title">What it took to win</h2>
        <EntryLine seat={seat} />
        <div className="seat-contests">
          <Contest title="Last primary" contest={seat.primary} reason={seat.primaryReason} extra={seat.primary?.page && <p className="seat-note">Count from <a href={seat.primary.page}>Wikipedia’s page on the election</a>, because Left Field could not get the state’s file. The state’s own list of winners agrees with it.</p>} />
          <Contest title="Last general election" contest={seat.general} reason={seat.generalReason} extra={seat.general ? <>{seat.general.contested && <p className="seat-say">Between the parties: {generalWords(seat.general)}.</p>}{seat.general.winner && !seat.general.winner.holds && <p className="seat-say">Won by {seat.general.winner.name}{seat.general.winner.party === "Other" ? "" : `, ${seat.general.winner.party}`}{seat.general.winner.share === null ? "" : `, with ${percent(seat.general.winner.share)}`}.</p>}{seat.general.note && <p className="seat-gap">{seat.general.note}</p>}{seat.general.page && <p className="seat-note">Count from <a href={seat.general.page}>Wikipedia’s state page</a>, until the House Clerk or the state publishes its own.</p>}</> : undefined} />
          <article>
            <h3>President, 2024</h3>
            {president ? (
              <>
                <p className="seat-figure">{presidentWords(president)}</p>
                {president.harrisVotes !== null && president.trumpVotes !== null && <dl><div><dt>Harris</dt><dd>{fmtCount(president.harrisVotes)}</dd></div><div><dt>Trump</dt><dd>{fmtCount(president.trumpVotes)}</dd></div></dl>}
                <p className="seat-note">{president.quality === "official" ? "The state’s own count by district." : president.quality === "published" ? (statewide ? "The official statewide count." : "The district’s published total.") : president.quality === "measured" ? "Added up from precinct returns." : `An estimate: ${estimateWords(seat)}.`}</p>
              </>
            ) : <p className="seat-gap">{seat.presidentReason}</p>}
          </article>
        </div>
      </section>

      {close?.checked && (
        <section className="record-section" aria-labelledby="close-title">
          <p className="eyebrow">THE LAST PRIMARY</p>
          <h2 id="close-title">{close.next.name} came within {votesApart(close)}</h2>
          <div className="district-money close-notes"><p><b>{seat.holder}.</b> {cameIn(close.checked)}</p><RaceNotes one={close} /><p><Link prefetch={false} href="/close-primaries">Safe seats that were this close</Link></p></div>
        </section>
      )}

      <section className="record-section" aria-labelledby="issues-title">
        <p className="eyebrow">ISSUES</p>
        <h2 id="issues-title">How the {place} voted on the issues</h2>
        <Issues seat={seat} answers={answers} />
        <Instructions seat={seat} />
        <NearbyIssues seat={seat} />
      </section>

      <section className="record-section" aria-labelledby="people-title">
        <p className="eyebrow">PEOPLE</p>
        <h2 id="people-title">Who lives here</h2>
        <People seat={seat} profile={profile} />
      </section>

      <section className="record-section" aria-labelledby="places-title">
        <p className="eyebrow">PLACES</p>
        <h2 id="places-title">Where they live</h2>
        <DistrictPlaces seat={seat} />
        {!statewide && districtCode(seat) && <><h3>Other seats these voters choose</h3><SharedSeats seat={seat} /></>}
        <p><Link prefetch={false} href={`/states/${seat.stateCode}`}>{US_STATE_NAMES[seat.stateCode]} as a whole: its offices, filing dates and voter list</Link></p>
      </section>

      {!statewide && (
        <section className="record-section" aria-labelledby="precincts-title">
          <p className="eyebrow">PRECINCTS</p>
          <h2 id="precincts-title">Where to knock first</h2>
          <DistrictPrecincts seat={seat} />
          {primariesFor(seat).contests && <><h3>Whom its Democrats chose</h3><DistrictPrimaries seat={seat} /></>}
          <p className="seat-note"><PrivateLink href={`/priorities/${encodeURIComponent(seat.id)}/goals`}>Split a vote goal over its precincts</PrivateLink></p>
        </section>
      )}

      <section className="record-section" aria-labelledby="unions-title">
        <p className="eyebrow">WORK</p>
        <h2 id="unions-title">Where workers voted on a union</h2>
        <DistrictUnions seat={seat} />
      </section>

      {record && (
        <section className="record-section" aria-labelledby="record-title">
          <p className="eyebrow">THE MEMBER’S RECORD</p>
          <h2 id="record-title">Bills they have and have not signed</h2>
          {peers && <p className="seat-say">{standingWords(peers, seat.holder)}</p>}
          <MemberRecord record={record} />
          <p><Link prefetch={false} href="/congress">Every bill and who has not signed it</Link></p>
        </section>
      )}

      {voted && (
        <section className="record-section" aria-labelledby="voted-title">
          <p className="eyebrow">THE MEMBER’S VOTES</p>
          <h2 id="voted-title">How {seat.holder} voted</h2>
          <MemberVotesDetail row={voted} />
        </section>
      )}

      {paid && (
        <section className="record-section" aria-labelledby="paid-title">
          <p className="eyebrow">THE MEMBER’S MONEY</p>
          <h2 id="paid-title">Who pays for {seat.holder}</h2>
          <MemberMoneyDetail row={paid} />
        </section>
      )}

      {hasNews(seat) && (
        <section className="record-section" aria-labelledby="news-title">
          <p className="eyebrow">IN THE NEWS</p>
          <h2 id="news-title">What papers wrote</h2>
          <SeatHeadlines seat={seat} />
        </section>
      )}

      {(seat.chamber === "state_house" || seat.chamber === "state_senate") && hasAccounts(seat) && (
        <section className="record-section" aria-labelledby="accounts-title">
          <p className="eyebrow">MONEY</p>
          <h2 id="accounts-title">What campaigns here spent</h2>
          <LegislativeAccounts seat={seat} />
          <div className="district-money"><LegislativeCostLine seat={seat} /></div>
        </section>
      )}

      {seat.chamber === "house" && (
        <section className="record-section" aria-labelledby="money-title">
          <p className="eyebrow">MONEY IN THE PRIMARY</p>
          <h2 id="money-title">What a primary here costs</h2>
          <PrimaryMoney seat={seat} memberId={bioguideId} />
        </section>
      )}

      {endorsed && (
        <section className="record-section" aria-labelledby="endorsed-title">
          <p className="eyebrow">ENDORSEMENTS</p>
          <h2 id="endorsed-title">Who backed whom in the {endorsed.year} Democratic primary</h2>
          <PrimaryEndorsements seat={seat} race={endorsed} />
        </section>
      )}

      {near.length > 0 && (
        <section className="record-section" aria-labelledby="similar-title">
          <p className="eyebrow">SEATS LIKE THIS ONE</p>
          <h2 id="similar-title">Where else to look</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Similar seats">
            <table className="browse-table finder-table">
              <thead><tr><th scope="col">Seat</th><th scope="col">Last primary</th><th scope="col">Last general</th><th scope="col">President, 2024</th><th scope="col">Renters</th></tr></thead>
              <tbody>
                {near.map((other) => (
                  <tr key={other.id}>
                    <th scope="row"><Link prefetch={false} href={`/priorities/${encodeURIComponent(other.id)}`}>{other.label}</Link><small>{other.holder} <span className={`party-letter holder-${other.party[0]}`}>{other.party === "Other" ? "Ind." : other.party[0]}</span></small></th>
                    <td><PrimaryCell seat={other} /></td><td><GeneralCell seat={other} /></td><td><PresidentCell seat={other} /></td><td>{other.people?.renters == null ? "—" : percent(other.people.renters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="seat-note">The nearest {place}s of the same office and a similar size, by {SIMILARITY_TRAITS.slice(0, -1).join(", ")} and {SIMILARITY_TRAITS.at(-1)}. <Link prefetch={false} href={compareHref([seat, ...near].slice(0, COMPARE_LIMIT).map(({ id }) => id))}>Compare the first {near.slice(0, COMPARE_LIMIT - 1).length} with this seat</Link>.</p>
        </section>
      )}

      <nav className="seat-next" aria-label="Work with this seat">
        <PrivateLink className="button" href={`/priorities/${encodeURIComponent(seat.id)}/brief`}>Make a brief</PrivateLink>
        <PrivateLink className="button" href={`/tools/campaign-math?${seatQuery}`}>Plan the votes needed</PrivateLink>
        <PrivateLink className="button" href={`/tools/polling?${seatQuery}`}>Plan a poll here</PrivateLink>
        <Link prefetch={false} className="button" href={`/find${seatQuerySearch({ state: seat.stateCode, chamber: seat.chamber })}`}>All {seat.stateCode} seats of this office</Link>
      </nav>
    </>
  );
}
