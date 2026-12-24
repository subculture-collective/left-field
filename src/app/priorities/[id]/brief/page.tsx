import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { BriefHours, BriefNames, BriefNote, BriefWorkbook } from "@/components/brief-notes";
import { DistrictPlaces, SharedSeats } from "@/components/district-places";
import { BallotDetail } from "@/components/ballot-access";
import { SeatFilingLine } from "@/components/filing-line";
import { DeclaredLine } from "@/components/declared-line";
import { EntryLine } from "@/components/entry-line";
import { RegisteredLine } from "@/components/registered-line";
import { LeftCongress, OutcomeLine } from "@/components/outcome-line";
import { fmtCount, fmtDate, fmtDollars, fmtMoney, Shell } from "@/components/presentational";
import { hasNews, SeatHeadlines } from "@/components/headlines";
import { MemberVotesDetail } from "@/components/key-votes";
import { MemberMoneyDetail, memberMoneyFindings } from "@/components/money-mix";
import { cameIn, RaceNotes } from "@/components/close-primary";
import { hasAccounts, LegislativeAccounts, LegislativeCostLine } from "@/components/legislative-money";
import { endorsedRaceFor, PrimaryEndorsements } from "@/components/primary-endorsements";
import { moneyFindings, PrimaryMoney } from "@/components/primary-money";
import { PrivateLink, PrivatePage } from "@/components/private-page";
import { BriefCase, comesOpen, settled } from "@/components/seat-case";
import { Gap } from "@/components/seat-cells";
import { DistrictPrimaries } from "@/components/primary-precincts";
import { DistrictPrecincts } from "@/components/seat-precincts";
import { DistrictUnions } from "@/components/union-elections";
import { Instructions, Issues, MemberRecord, NearbyIssues, People } from "@/components/seat-intelligence";
import { sharedWords } from "@/lib/campaign-math";
import { districtCode } from "@/lib/district-areas";
import { houseDemocratFor, mayOpenWords } from "@/lib/house-departures";
import { votesForSeat } from "@/lib/key-votes";
import { primariesFor, primarySources } from "@/lib/primary-precincts";
import { moneyForSeat } from "@/lib/member-money";
import { outcomeFor } from "@/lib/outcome-ledger-view";
import { planSeat } from "@/lib/planning-norms";
import { precinctSource } from "@/lib/seat-precincts";
import { votePriceFor } from "@/lib/race-cost";
import { ballotRuleFor, ballotWords } from "@/lib/ballot-access";
import { filingEntryFor } from "@/lib/filing-calendar";
import { getDefaultPriorityRepository } from "@/lib/priority-index-store";
import { serviceSentence } from "@/lib/priority-index-view";
import { dsaFor, dsaWords } from "@/lib/dsa-officeholders";
import { nextHolder } from "@/lib/next-holder";
import { seatAhead } from "@/lib/seat-ahead";
import { closePrimaryFor } from "@/lib/close-primaries";
import { estimateWords, takesOffice } from "@/lib/seat-words";
import { BRIEF_NOTE_IDS, BRIEF_NOTES, briefBallots, briefFindings, sourceLink, votesToWin, type Ballot, type BriefNoteId } from "@/lib/seat-brief";
import { seatCase } from "@/lib/area-shortlist";
import { answersForSeat, CHAMBER_NAMES, profileForSeat, seatFacts, seatFactsFor } from "@/lib/seat-facts";
import { pageMetadata, publicOrigin } from "@/lib/seo";
import { electionWords } from "@/lib/special-elections";
import { costOf } from "@/lib/vote-price";
import { recordsFor, type RecordLink } from "@/lib/where-to-look";
import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { filingFor } from "@/rapid-acquisition/filing-deadlines";
import { memberRecordFor } from "@/rapid-acquisition/member-records";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const seat = seatFactsFor((await params).id);
  // One page per seat that repeats the seat's own page, so search engines are pointed at that one.
  return seat ? { ...pageMetadata(`/priorities/${encodeURIComponent(seat.id)}`, `Seat brief: ${seat.label}`), robots: { index: false, follow: true } } : { title: "Brief not found", robots: { index: false, follow: false } };
}

const Look = ({ links }: { links: readonly RecordLink[] }) => links.length > 0 ? <div className="brief-look"><p>Where to look:</p><ul>{links.map(({ label, url }) => <li key={url}><a href={url}>{label}</a></li>)}</ul></div> : null;
const note = (id: BriefNoteId, look?: ReactNode) => <BriefNote id={id} {...BRIEF_NOTES[id]} look={look} />;

function BallotTable({ ballot }: { ballot: Ballot }) {
  const parties = new Set(ballot.lines.map((line) => line.party)), showParty = parties.size > 1;
  return (
    <div className="brief-ballot">
      <table>
        <caption>{ballot.title}<small> {fmtDate(ballot.date)}{ballot.totalVotes === null ? "" : `, ${fmtCount(ballot.totalVotes)} votes`}</small></caption>
        <thead><tr><th scope="col">Candidate</th>{showParty && <th scope="col">Party</th>}<th scope="col">Votes</th><th scope="col">Share</th></tr></thead>
        <tbody>
          {ballot.lines.map((line, index) => (
            <tr key={`${line.name}-${index}`}>
              <th scope="row">{line.name}{line.holder && <small> holds the seat</small>}</th>
              {showParty && <td>{line.party ?? <Gap reason="The returns print no party for this candidate." />}</td>}
              <td>{line.votes === null ? <Gap reason="The state printed no count." /> : fmtCount(line.votes)}</td>
              <td>{line.share === null ? <Gap reason="No share without a count." /> : `${line.share.toFixed(1)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {ballot.notes.length > 0 && <p className="seat-note">{ballot.notes.join(" ")}</p>}
    </div>
  );
}

export default async function SeatBriefPage({ params }: Props) {
  const id = (await params).id, seat = seatFactsFor(id);
  if (!seat) notFound();
  const repo = getDefaultPriorityRepository(), row = repo.getBrief(id), planned = planSeat(seat), races = votesToWin(seat, planned), ballots = briefBallots(seat), ahead = seatAhead(seat), back = houseDemocratFor(seat.id), may = back && mayOpenWords(back), dsa = dsaFor(seat.id), findings = briefFindings(seat, races, ballots, planned.shared), endorsed = endorsedRaceFor(seat), close = closePrimaryFor(seat.id), paid = moneyForSeat(seat), voted = votesForSeat(seat), price = votePriceFor(seat), first = races[0]?.race === "primary" ? races[0].rows[0] : undefined;
  const federal = seat.chamber === "house" || seat.chamber === "senate", record = federal && row ? memberRecordFor(row.bioguideId) : undefined, answers = answersForSeat(seat), records = recordsFor(seat, row?.bioguideId ?? null), place = federal && seat.chamber === "senate" || seat.chamber === "governor" ? "state" : "district";
  const inPrimaries = primariesFor(seat).contests !== null, lock = readSourceLock(), counted = ballots.map((ballot) => ({ ballot, links: [...(ballot.page ? [{ url: ballot.page, host: "Wikipedia" }] : []), ...new Map(ballot.sourceIds.flatMap((source) => { const link = sourceLink(source, lock); return link ? [[link.host, link] as const] : []; })).values()] }));
  const sorted = seatCase(seat), said = new Set((settled(sorted.group) ? [sorted.why] : [sorted.why, ...sorted.openings, ...sorted.helps, ...sorted.against]).map(({ text }) => text)), named = [...said].some((text) => text.includes("Democratic Socialists of America") || / DSA\b/.test(text));
  const leaves = takesOffice(seat), next = nextHolder(seat), ballot = ballotRuleFor(seat), filed = filingEntryFor(seat) !== null || (seat.nextElection !== null && filingFor(seat.stateCode, seat.chamber, seat.nextElection) !== null);
  const printed = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "America/New_York" }).format(new Date()), scored = seatFacts().filter((other) => other.rank !== null).length;
  return (
    <Shell>
      <PrivatePage />
      <main id="content" className="page brief-page">
        <PrivateLink className="back-link" href={`/priorities/${encodeURIComponent(seat.id)}`}>← {seat.label}</PrivateLink>
        <BriefWorkbook seatId={seat.id} seat={seat.label} fileName={`seat-brief-${seat.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
          <header className="brief-head">
            <p className="eyebrow">SEAT BRIEF · LEFT FIELD</p>
            <h1>{seat.label}</h1>
            <p className="lede">{CHAMBER_NAMES[seat.chamber]}. {ahead?.kind === "special" ? "Last won by" : "Held by"} {seat.holder}{seat.party === "Other" ? "" : `, ${seat.party}`}{leaves ? `, who leaves office ${leaves}` : ""}. {!leaves && next.isNew && !next.appointed && `${next.name ?? "Somebody new"} won it in 2026 and takes over. `}{electionWords(seat)}</p>
            <BriefNames />
            <p className="brief-date">{printed}</p>
          </header>

          <section aria-labelledby="b-answer">
            <h2 id="b-answer"><span>1</span> The answer</h2>
            {note("answer")}
            <BriefCase row={sorted} />
            <div className="brief-findings">
              <h3>What else the record shows</h3>
              <ul>
                {ahead && !comesOpen(sorted) && <li>{ahead.label}: {ahead.text}</li>}
                {dsa && !named && <li>{dsaWords(dsa, next.isNew).replace("DSA", "the Democratic Socialists of America")}</li>}
                {[...findings, ...(leaves ? [] : memberMoneyFindings(paid)), ...moneyFindings(seat, row?.bioguideId), ...(may ? [may] : [])].filter((finding) => !said.has(finding)).map((finding) => <li key={finding}>{finding}</li>)}
                {seat.score !== null && seat.rank !== null && <li>Left Field scores it {seat.score.toFixed(1)}, number {fmtCount(seat.rank)} of {fmtCount(scored)} scored seats. The score ranks where to look first. It is not a forecast.</li>}
              </ul>
            </div>
          </section>

          <section aria-labelledby="b-votes">
            <h2 id="b-votes"><span>2</span> Votes to win</h2>
            {planned.shared.map((shared) => <p key={shared.race} className="seat-say">{sharedWords(shared)}</p>)}
            {races.length > 0 && (
              <table className="brief-votes">
                <thead><tr><th scope="col">If this many people vote</th><th scope="col">Votes cast</th><th scope="col">Votes to win</th></tr></thead>
                {races.map((race) => (
                  <tbody key={race.race}>
                    <tr><th scope="rowgroup" colSpan={3}>{planned.october ? "October election" : race.race === "general" ? "General election" : planned.advance > 1 ? "All-party primary" : "Democratic primary"}<small> {planned.october ? "to win without a November runoff" : race.aim.value === 50 ? "against one opponent" : race.aim.source}</small></th></tr>
                    {race.rows.map(({ evidence, votesToWin: needed }) => <tr key={evidence.label}><th scope="row">{evidence.label}{evidence.source !== `${fmtCount(evidence.value)} votes.` && <small>{evidence.source}</small>}</th><td>{fmtCount(evidence.value)}</td><td><strong>{fmtCount(needed)}</strong></td></tr>)}
                  </tbody>
                ))}
              </table>
            )}
            {races.length === 0 && planned.shared.length === 0 && <p className="seat-gap">Left Field has no vote count or presidential figure for this seat, so there is no number to work from.</p>}
            {races.map((race) => race.crowded.length > 0 && <p key={race.race} className="seat-note">With more opponents a lower share can win. In nine of ten 2026 Democratic primaries, {race.crowded.map(({ candidates, share }) => `${share}% beat every rival in a field of ${["three", "four", "five", "six"][candidates - 3]}`).join(", and ")}.</p>)}
            {races[0] && <p className="brief-scale">As a check on scale: starting with {races[0].values.base}% support, winning at the first figure means about {fmtCount(races[0].plan.conversations)} conversations, or {fmtCount(races[0].plan.shiftsPerWeek)} volunteer shifts a week for {races[0].values.weeks} weeks. The contact rates behind that are starting guesses. <PrivateLink href={`/tools/campaign-math?seat=${encodeURIComponent(seat.id)}`}>Change them</PrivateLink>.</p>}
            {price && first && <p className="brief-scale">In money: the middle half of {price.who} paid {fmtMoney(price.low)} to {fmtMoney(price.high)} for each vote they got. At that price {fmtCount(first.votesToWin)} votes cost {costOf(first.votesToWin, price).map((dollars) => fmtDollars(dollars)).join(" to ")}, before anything outside groups spend.</p>}
          </section>

          <section aria-labelledby="b-ran">
            <h2 id="b-ran"><span>3</span> Who has run here</h2>
            {ballots.length > 0 ? <div className="brief-ballots">{ballots.map((ballot) => <BallotTable key={ballot.id} ballot={ballot} />)}</div> : <p className="seat-gap">Left Field has no earlier contest for this seat.</p>}
            {close?.checked && <div className="close-notes"><p><b>{seat.holder}.</b> {cameIn(close.checked)}</p><RaceNotes one={close} /></div>}
            <EntryLine seat={seat} />
            {!seat.primary && seat.primaryReason && <p className="seat-gap">Primary: {seat.primaryReason}</p>}
            {!seat.general && seat.generalReason && <p className="seat-gap">General election: {seat.generalReason}</p>}
            {row && <OutcomeLine row={outcomeFor(seat.id)} currentHolderId={row.bioguideId} seat={seat} />}
            <RegisteredLine seat={seat} />
            <DeclaredLine seat={seat} />
            {note("candidates")}
          </section>

          <section aria-labelledby="b-holder">
            <h2 id="b-holder"><span>4</span> The holder</h2>
            {row && serviceSentence(row) && <p>{serviceSentence(row)}</p>}
            <LeftCongress seat={seat} />
            {record && <><h3>Bills</h3><MemberRecord record={record} /></>}
            {voted && <><h3>Votes</h3><MemberVotesDetail row={voted} links={false} /></>}
            {hasNews(seat) && <><h3>In the news</h3><SeatHeadlines seat={seat} most={4} links={false} /></>}
            {!federal && <p className="seat-gap">Left Field follows votes and bills only in Congress, so a record in {seat.chamber === "governor" ? "the governor’s office" : "the legislature"} has to be looked up.</p>}
            {note("holder", <Look links={records.holder} />)}
          </section>

          <section aria-labelledby="b-money">
            <h2 id="b-money"><span>5</span> Money</h2>
            {paid?.raised ? <p className="seat-say">{seat.holder} had <strong>{fmtMoney(paid.raised.cash)}</strong> on hand on {fmtDate(paid.raised.through)}. Federal Election Commission.</p>
              : row && federal && row.incumbentCashOnHand !== null
              ? <p className="seat-say">{seat.holder} reported <strong>{fmtMoney(row.incumbentCashOnHand)}</strong> on hand{row.incumbentReceipts === null ? "" : `, ${fmtMoney(row.incumbentReceipts)} raised`}{row.incumbentDisbursements === null ? "" : ` and ${fmtMoney(row.incumbentDisbursements)} spent`}{row.financeCoverageThrough ? `, through ${fmtDate(row.financeCoverageThrough)}` : ""}. Federal Election Commission.</p>
              : hasAccounts(seat) ? <LegislativeAccounts seat={seat} most={4} /> : <p className="seat-gap">{federal ? "Left Field has no finance report for the holder." : "Left Field has campaign totals only for legislative seats in Massachusetts. Your state’s campaign finance office will have the reports."}</p>}
            {(seat.chamber === "state_house" || seat.chamber === "state_senate") && <LegislativeCostLine seat={seat} />}
            {paid && <><h3>Who pays for {seat.holder}</h3><MemberMoneyDetail row={paid} most={6} links={false} /></>}
            {seat.chamber === "house" && <><h3>What a primary here costs</h3><PrimaryMoney seat={seat} memberId={row?.bioguideId} most={5} links={false} /></>}
            {endorsed && <><h3>Who backed whom in the {endorsed.year} Democratic primary</h3><PrimaryEndorsements seat={seat} race={endorsed} most={5} links={false} /></>}
            {note("money", <Look links={records.money} />)}
          </section>

          <section aria-labelledby="b-filing">
            <h2 id="b-filing"><span>6</span> Getting on the ballot</h2>
            {seat.nextElection === null ? <p className="seat-gap">The seat’s next election is not recorded, so no filing date is given.</p> : filed ? <SeatFilingLine seat={seat} /> : <p className="seat-gap">The filing calendar does not reach {seat.nextElection} yet. The state’s election law or its elections office will have the rule.</p>}
            {ballot && <><h3>What to hand in</h3><p className="seat-say">{ballotWords(ballot)}</p><BallotDetail rule={ballot} /></>}
          </section>

          <section aria-labelledby="b-district">
            <h2 id="b-district"><span>7</span> The {place}</h2>
            <h3>How it voted on the issues</h3>
            <Issues seat={seat} answers={answers} />
            <Instructions seat={seat} />
            <NearbyIssues seat={seat} />
            <h3>Who lives here</h3>
            <People seat={seat} profile={profileForSeat(seat)} />
            <h3>Where they live</h3>
            <DistrictPlaces seat={seat} limit={5} links={false} />
            {place === "district" && <><h3>Where to knock first</h3><DistrictPrecincts seat={seat} most={10} links={false} />{inPrimaries && <><h3>Whom its Democrats chose</h3><DistrictPrimaries seat={seat} links={false} /></>}</>}
            {districtCode(seat) && <><h3>Other seats these voters choose</h3><SharedSeats seat={seat} limit={5} links={false} /></>}
          </section>

          <section aria-labelledby="b-organizers">
            <h2 id="b-organizers"><span>8</span> Who organizes here</h2>
            <DistrictUnions seat={seat} most={5} links={false} />
            {note("organizers")}
          </section>

          <section aria-labelledby="b-sources">
            <h2 id="b-sources"><span>9</span> Where this comes from</h2>
            <BriefHours rows={BRIEF_NOTE_IDS.map((noteId) => ({ id: noteId, title: BRIEF_NOTES[noteId].title }))} />
            <h3>From Left Field’s records</h3>
            <ul className="brief-sources">
              {counted.map(({ ballot, links }) => <li key={ballot.id}>{ballot.title}: {links.length === 0 ? "Left Field’s copy of the returns" : links.map((link, index) => <span key={link.url}>{index > 0 ? ", " : ""}<a href={link.url}>{link.host}</a></span>)}.</li>)}
              <li>2024 presidential vote: {seat.president ? seat.president.quality === "official" ? "the state’s own count by district" : seat.president.quality === "published" ? "the published total" : seat.president.quality === "measured" ? "added up from precinct returns" : `an estimate from precinct returns, because ${estimateWords(seat)}` : "none for this seat"}.</li>
              {place === "district" && <li>Votes by precinct: {precinctSource(seat.stateCode).replace(/^E/, "e")}</li>}
              {place === "district" && inPrimaries && <li>Votes in Democratic primaries: {primarySources(seat.stateCode).map(({ label }) => label).join("; ")}.</li>}
              <li>People: Census Bureau, American Community Survey, 2020 to 2024.</li>
              <li>Counties, cities and shared voters: Census Bureau, 2020 census blocks and its block lists for the 2026 district lines.</li>
              {answers.length > 0 && <li>Ballot questions: the precincts’ own counts.</li>}
              <li>Union elections: National Labor Relations Board election reports.</li>
              {seat.chamber === "house" && <li>Money in primaries: the reports outside groups and campaigns file with the Federal Election Commission. Vote shares: the Commission for 2018 to 2022, Wikipedia’s state pages for 2024 and NH-01 in 2026 (CC BY-SA 4.0), and the states for the rest of 2026.</li>}
              {record && <li>Bills: the official bill records on congress.gov.</li>}
              {voted && <li>Votes in Congress: roll calls of the House Clerk and the Senate, collected by Voteview.</li>}
              <li>Every file, its publisher and its hash: <Link href="/sources">{new URL("/sources", publicOrigin).host}/sources</Link>. How each figure is worked out: <Link href="/methodology">{new URL("/methodology", publicOrigin).host}/methodology</Link>.</li>
            </ul>
            <p className="seat-note">This brief describes past results and public records. It does not predict who will win, and it is not legal advice on filing or campaign finance.</p>
          </section>
        </BriefWorkbook>
      </main>
    </Shell>
  );
}
